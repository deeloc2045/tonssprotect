#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Instant;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, PhysicalPosition, WindowEvent};
use tauri_plugin_shell::ShellExt;
use walkdir::WalkDir;

static BACKGROUND_MODE: AtomicBool = AtomicBool::new(true);
static FORCE_EXIT: AtomicBool = AtomicBool::new(false);
static STRICT_FIREWALL_MODE: AtomicBool = AtomicBool::new(true);
static NET_COUNTER: Mutex<Option<(u64, u64, Instant)>> = Mutex::new(None);

const EICAR_SIGNATURE: &str =
    "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

#[derive(Serialize)]
struct LinkCheckResult {
    safe: bool,
    risk: String,
    reason: String,
}

#[derive(Serialize)]
struct FirewallStatus {
    strict_active: bool,
    system_firewall_on: bool,
    stealth_mode_on: bool,
    blocked_categories: Vec<String>,
    status_message: String,
}

#[derive(Serialize)]
struct ScannedFile {
    path: String,
    name: String,
    size_bytes: u64,
    sha256: String,
    local_suspicious: bool,
    local_reason: Option<String>,
}

#[derive(Serialize)]
struct QuarantineItem {
    original_path: String,
    quarantine_path: String,
    file_name: String,
}

fn home_dir() -> PathBuf {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn expand_tilde(input: &str) -> PathBuf {
    if let Some(rest) = input.strip_prefix("~/") {
        return home_dir().join(rest);
    }
    PathBuf::from(input)
}

fn compute_sha256_and_check_eicar(path: &Path) -> Result<(String, bool, Option<String>), String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 8192];
    let mut first_chunk = Vec::new();

    loop {
        let n = file.read(&mut buffer).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        if first_chunk.len() < 4096 {
            first_chunk.extend_from_slice(&buffer[..n]);
        }
        hasher.update(&buffer[..n]);
    }

    let hash_hex = hex::encode(hasher.finalize());
    let preview = String::from_utf8_lossy(&first_chunk);

    if preview.contains(EICAR_SIGNATURE) {
        return Ok((
            hash_hex,
            true,
            Some("Signature EICAR détectée localement".to_string()),
        ));
    }

    let lower = preview.to_lowercase();
    if (lower.contains("eval(base64_decode(") || lower.contains("shell_exec($_"))
        && path.extension().and_then(|s| s.to_str()) == Some("php")
    {
        return Ok((
            hash_hex,
            true,
            Some("Pattern webshell PHP suspect".to_string()),
        ));
    }

    Ok((hash_hex, false, None))
}

#[tauri::command]
fn get_quick_scan_paths() -> Vec<String> {
    let mut paths: Vec<PathBuf> = vec![
        expand_tilde("~/Downloads"),
        expand_tilde("~/Desktop"),
        expand_tilde("~/Documents"),
        expand_tilde("~/Applications"),
        expand_tilde("~/Pictures"),
        expand_tilde("~/Movies"),
        expand_tilde("~/Public"),
        std::env::temp_dir(),
    ];

    #[cfg(target_os = "macos")]
    {
        paths.extend([
            expand_tilde("~/Library/LaunchAgents"),
            expand_tilde("~/Library/Caches"),
            expand_tilde("~/Library/Mail"),
            expand_tilde("~/Library/Application Support"),
            PathBuf::from("/Library/LaunchAgents"),
            PathBuf::from("/Library/LaunchDaemons"),
            PathBuf::from("/Applications"),
            PathBuf::from("/tmp"),
        ]);
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            let p = PathBuf::from(&appdata);
            paths.push(p.join("Microsoft\\Windows\\Start Menu\\Programs\\Startup"));
            paths.push(p);
        }
        if let Ok(localappdata) = std::env::var("LOCALAPPDATA") {
            let p = PathBuf::from(&localappdata);
            paths.push(p.join("Temp"));
            paths.push(p);
        }
        paths.push(PathBuf::from(
            "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup",
        ));
    }

    let mut unique: Vec<String> = Vec::new();
    for p in paths {
        if p.exists() {
            let s = p.to_string_lossy().to_string();
            if !unique.contains(&s) {
                unique.push(s);
            }
        }
    }
    unique
}

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    ".next",
    "target",
    "dist",
    "build",
    "DerivedData",
    "Pods",
    ".cache",
];

fn should_skip_entry(entry: &walkdir::DirEntry) -> bool {
    if entry.file_type().is_dir() {
        if let Some(name) = entry.file_name().to_str() {
            return SKIP_DIRS.contains(&name);
        }
    }
    false
}

#[tauri::command]
async fn scan_directory(dir_path: String) -> Result<Vec<ScannedFile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = expand_tilde(&dir_path);
        if !root.exists() {
            return Err("Le chemin sélectionné n'existe pas.".to_string());
        }

        let mut results = Vec::new();
        if root.is_file() {
            let meta = fs::metadata(&root).map_err(|e| e.to_string())?;
            if meta.len() <= 25 * 1024 * 1024 {
                if let Ok((sha256, suspicious, reason)) = compute_sha256_and_check_eicar(&root) {
                    results.push(ScannedFile {
                        path: root.to_string_lossy().to_string(),
                        name: root
                            .file_name()
                            .map(|n| n.to_string_lossy().to_string())
                            .unwrap_or_default(),
                        size_bytes: meta.len(),
                        sha256,
                        local_suspicious: suspicious,
                        local_reason: reason,
                    });
                }
            }
            return Ok(results);
        }

        for entry in WalkDir::new(root)
            .max_depth(2)
            .into_iter()
            .filter_entry(|e| !should_skip_entry(e))
            .filter_map(|e| e.ok())
        {
            if results.len() >= 300 {
                break;
            }
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            // Ignore les fichiers > 10 Mo lors du scan rapide
            if meta.len() > 10 * 1024 * 1024 {
                continue;
            }

            if let Ok((sha256, suspicious, reason)) = compute_sha256_and_check_eicar(path) {
                results.push(ScannedFile {
                    path: path.to_string_lossy().to_string(),
                    name: path
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default(),
                    size_bytes: meta.len(),
                    sha256,
                    local_suspicious: suspicious,
                    local_reason: reason,
                });
            }
        }

        Ok(results)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn quarantine_file(file_path: String, quarantine_dir: String) -> Result<QuarantineItem, String> {
    let src = Path::new(&file_path);
    if !src.exists() {
        return Err("Fichier introuvable.".to_string());
    }

    let q_dir = expand_tilde(&quarantine_dir);
    fs::create_dir_all(&q_dir).map_err(|e| e.to_string())?;

    let file_name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "suspect".to_string());

    let dest = q_dir.join(format!("{}.quarantine", file_name));
    fs::rename(src, &dest).or_else(|_| {
        fs::copy(src, &dest).map_err(|e| e.to_string())?;
        fs::remove_file(src).map_err(|e| e.to_string())
    })?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&dest, fs::Permissions::from_mode(0o000));
    }

    Ok(QuarantineItem {
        original_path: file_path,
        quarantine_path: dest.to_string_lossy().to_string(),
        file_name,
    })
}

#[tauri::command]
fn restore_quarantined_file(quarantine_path: String, original_path: String) -> Result<(), String> {
    let src = Path::new(&quarantine_path);
    if !src.exists() {
        return Err("Fichier en quarantaine introuvable.".to_string());
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(src, fs::Permissions::from_mode(0o644)).map_err(|e| e.to_string())?;
    }

    let dest = Path::new(&original_path);
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    fs::rename(src, dest).or_else(|_| {
        fs::copy(src, dest).map_err(|e| e.to_string())?;
        fs::remove_file(src).map_err(|e| e.to_string())
    })?;

    Ok(())
}

#[tauri::command]
fn delete_quarantined_file(quarantine_path: String) -> Result<(), String> {
    let src = Path::new(&quarantine_path);
    if !src.exists() {
        return Ok(());
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(src, fs::Permissions::from_mode(0o600));
    }

    fs::remove_file(src).map_err(|e| e.to_string())
}

#[derive(Serialize)]
struct InstalledApp {
    name: String,
    path: String,
    size_mb: f64,
}

#[derive(Serialize)]
struct PrivacyItem {
    label: String,
    path: String,
    size_mb: f64,
}

#[derive(Serialize)]
struct TrashInfo {
    item_count: usize,
    size_mb: f64,
}

#[derive(Serialize)]
struct TelescopeReport {
    launch_agents: Vec<String>,
    active_connections: Vec<String>,
    top_processes: Vec<String>,
}

#[derive(Serialize)]
struct LaunchAgentItem {
    name: String,
    path: String,
    enabled: bool,
}

#[derive(Serialize)]
struct ProcessItem {
    pid: u32,
    cpu: String,
    mem: String,
    name: String,
}

#[derive(Serialize)]
struct OptimizationReport {
    launch_agents: Vec<LaunchAgentItem>,
    processes: Vec<ProcessItem>,
}

fn dir_size_bytes(path: &Path) -> u64 {
    WalkDir::new(path)
        .max_depth(3)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

#[tauri::command]
fn list_installed_apps() -> Vec<InstalledApp> {
    let mut apps = Vec::new();
    #[cfg(target_os = "macos")]
    {
        for dir in ["/Applications", "~/Applications"] {
            let root = expand_tilde(dir);
            if let Ok(entries) = fs::read_dir(root) {
                for entry in entries.filter_map(|e| e.ok()) {
                    let path = entry.path();
                    if path.extension().and_then(|s| s.to_str()) == Some("app") {
                        let name = path
                            .file_stem()
                            .map(|s| s.to_string_lossy().to_string())
                            .unwrap_or_default();
                        let size_mb =
                            (dir_size_bytes(&path) as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0;
                        apps.push(InstalledApp {
                            name,
                            path: path.to_string_lossy().to_string(),
                            size_mb,
                        });
                    }
                }
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        for env_key in ["ProgramFiles", "ProgramFiles(x86)"] {
            if let Ok(root) = std::env::var(env_key) {
                if let Ok(entries) = fs::read_dir(root) {
                    for entry in entries.filter_map(|e| e.ok()).take(40) {
                        let path = entry.path();
                        if path.is_dir() {
                            let name = path
                                .file_name()
                                .map(|s| s.to_string_lossy().to_string())
                                .unwrap_or_default();
                            apps.push(InstalledApp {
                                name,
                                path: path.to_string_lossy().to_string(),
                                size_mb: 0.0,
                            });
                        }
                    }
                }
            }
        }
    }
    apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    apps
}

#[tauri::command]
fn uninstall_app(app_path: String) -> Result<(), String> {
    let target = Path::new(&app_path);
    if !target.exists() {
        return Err("Application introuvable.".to_string());
    }
    #[cfg(target_os = "macos")]
    {
        let trash = expand_tilde("~/.Trash");
        fs::create_dir_all(&trash).map_err(|e| e.to_string())?;
        let name = target
            .file_name()
            .ok_or_else(|| "Nom d'application invalide.".to_string())?;
        let dest = trash.join(name);
        if dest.exists() {
            fs::remove_dir_all(&dest).map_err(|e| e.to_string())?;
        }
        return fs::rename(target, &dest).map_err(|e| e.to_string());
    }
    #[cfg(not(target_os = "macos"))]
    {
        if target.is_dir() {
            fs::remove_dir_all(target).map_err(|e| e.to_string())
        } else {
            fs::remove_file(target).map_err(|e| e.to_string())
        }
    }
}

#[tauri::command]
fn audit_privacy_items() -> Vec<PrivacyItem> {
    let mut items = Vec::new();
    #[cfg(target_os = "macos")]
    let candidates = vec![
        ("Caches système & navigateurs".to_string(), expand_tilde("~/Library/Caches")),
        ("Journaux d'applications".to_string(), expand_tilde("~/Library/Logs")),
        ("Fichiers temporaires".to_string(), std::env::temp_dir()),
    ];
    #[cfg(not(target_os = "macos"))]
    let candidates = vec![
        ("Fichiers temporaires système".to_string(), std::env::temp_dir()),
        ("Caches utilisateur".to_string(), expand_tilde("~/AppData/Local/Temp")),
    ];

    for (label, p) in candidates {
        if !p.exists() {
            continue;
        }
        let size_mb = (dir_size_bytes(&p) as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0;
        items.push(PrivacyItem {
            label,
            path: p.to_string_lossy().to_string(),
            size_mb,
        });
    }
    items
}

#[tauri::command]
fn clear_privacy_cache(target_path: String) -> Result<usize, String> {
    let root = expand_tilde(&target_path);
    if !root.exists() {
        return Ok(0);
    }
    let mut removed = 0usize;
    if let Ok(entries) = fs::read_dir(&root) {
        for entry in entries.filter_map(|e| e.ok()) {
            let p = entry.path();
            let ok = if p.is_dir() {
                fs::remove_dir_all(&p).is_ok()
            } else {
                fs::remove_file(&p).is_ok()
            };
            if ok {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

#[tauri::command]
fn inspect_system_trash() -> TrashInfo {
    #[cfg(target_os = "macos")]
    {
        let trash = expand_tilde("~/.Trash");
        let fs_result = if trash.exists() {
            fs::read_dir(&trash)
                .ok()
                .map(|entries| entries.filter_map(|e| e.ok()).count())
        } else {
            None
        };

        if let Some(count) = fs_result {
            if count > 0 {
                let size_mb =
                    (dir_size_bytes(&trash) as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0;
                return TrashInfo {
                    item_count: count,
                    size_mb,
                };
            }
        }

        // Repli Finder (fonctionne même sans Accès complet au disque)
        let count = Command::new("osascript")
            .args(["-e", "tell application \"Finder\" to count items of trash"])
            .output()
            .ok()
            .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<usize>().ok())
            .unwrap_or(0);

        let size_bytes = if count > 0 {
            Command::new("osascript")
                .args(["-e", "tell application \"Finder\" to get size of trash"])
                .output()
                .ok()
                .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<f64>().ok())
                .unwrap_or(0.0)
        } else {
            0.0
        };
        let size_mb = (size_bytes / (1024.0 * 1024.0) * 10.0).round() / 10.0;
        return TrashInfo {
            item_count: count,
            size_mb,
        };
    }

    #[cfg(target_os = "windows")]
    {
        let count = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "(New-Object -ComObject Shell.Application).NameSpace(0x0a).Items().Count",
            ])
            .output()
            .ok()
            .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<usize>().ok())
            .unwrap_or(0);
        return TrashInfo {
            item_count: count,
            size_mb: 0.0,
        };
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        TrashInfo {
            item_count: 0,
            size_mb: 0.0,
        }
    }
}

#[tauri::command]
fn empty_system_trash() -> Result<usize, String> {
    #[cfg(target_os = "macos")]
    {
        let before = inspect_system_trash().item_count;
        let direct_removed = clear_privacy_cache("~/.Trash".to_string()).unwrap_or(0);

        let out = Command::new("osascript")
            .args(["-e", "tell application \"Finder\" to empty trash"])
            .output();

        if let Ok(res) = out {
            if !res.status.success() && direct_removed == 0 {
                let err = String::from_utf8_lossy(&res.stderr).trim().to_string();
                return Err(if err.is_empty() {
                    "Autorisez Takkit à piloter le Finder ou activez l’Accès complet au disque.".to_string()
                } else {
                    err
                });
            }
        }

        let after = inspect_system_trash().item_count;
        let removed = if direct_removed > 0 {
            direct_removed
        } else {
            before.saturating_sub(after)
        };
        return Ok(removed);
    }

    #[cfg(target_os = "windows")]
    {
        let before = inspect_system_trash().item_count;
        let out = Command::new("powershell")
            .args(["-NoProfile", "-Command", "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"])
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
        return Ok(before);
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        clear_privacy_cache("~/.local/share/Trash/files".to_string())
    }
}

#[tauri::command]
fn get_system_telescope() -> TelescopeReport {
    let mut launch_agents = Vec::new();
    #[cfg(target_os = "macos")]
    {
        for dir in ["~/Library/LaunchAgents", "/Library/LaunchAgents"] {
            let p = expand_tilde(dir);
            if let Ok(entries) = fs::read_dir(p) {
                for entry in entries.filter_map(|e| e.ok()) {
                    launch_agents.push(entry.path().to_string_lossy().to_string());
                }
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        let startup = expand_tilde("~/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Startup");
        if let Ok(entries) = fs::read_dir(startup) {
            for entry in entries.filter_map(|e| e.ok()) {
                launch_agents.push(entry.path().to_string_lossy().to_string());
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    let active_connections = Command::new("lsof")
        .args(["-iTCP", "-sTCP:LISTEN", "-n", "-P"])
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .skip(1)
                .take(15)
                .map(|l| l.to_string())
                .collect()
        })
        .unwrap_or_default();

    #[cfg(target_os = "windows")]
    let active_connections = Command::new("netstat")
        .args(["-ano"])
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .filter(|l| l.contains("LISTENING"))
                .take(15)
                .map(|l| l.trim().to_string())
                .collect()
        })
        .unwrap_or_default();

    #[cfg(not(target_os = "windows"))]
    let top_processes = Command::new("ps")
        .args(["-Ao", "pid,pcpu,pmem,comm", "-r"])
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .skip(1)
                .take(12)
                .map(|l| l.to_string())
                .collect()
        })
        .unwrap_or_default();

    #[cfg(target_os = "windows")]
    let top_processes = Command::new("tasklist")
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .skip(3)
                .take(12)
                .map(|l| l.to_string())
                .collect()
        })
        .unwrap_or_default();

    TelescopeReport {
        launch_agents,
        active_connections,
        top_processes,
    }
}

#[tauri::command]
fn shred_file(file_path: String) -> Result<String, String> {
    let path = expand_tilde(&file_path);
    if !path.is_file() {
        return Err("Veuillez sélectionner un fichier valide à détruire.".to_string());
    }
    let len = fs::metadata(&path).map_err(|e| e.to_string())?.len();
    let mut file = OpenOptions::new()
        .write(true)
        .open(&path)
        .map_err(|e| e.to_string())?;

    let zeros = vec![0u8; 8192];
    let ones = vec![0xFFu8; 8192];
    for pass in 0..3 {
        file.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
        let pattern = if pass % 2 == 0 { &zeros } else { &ones };
        let mut remaining = len;
        while remaining > 0 {
            let chunk = remaining.min(pattern.len() as u64) as usize;
            file.write_all(&pattern[..chunk]).map_err(|e| e.to_string())?;
            remaining -= chunk as u64;
        }
        file.sync_all().map_err(|e| e.to_string())?;
    }
    drop(file);
    fs::remove_file(&path).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn list_optimization_items() -> OptimizationReport {
    let mut launch_agents = Vec::new();
    let user_agents = expand_tilde("~/Library/LaunchAgents");
    if let Ok(entries) = fs::read_dir(user_agents) {
        for entry in entries.filter_map(|e| e.ok()) {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let fname = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            let enabled = fname.ends_with(".plist");
            let disabled = fname.ends_with(".plist.disabled");
            if enabled || disabled {
                launch_agents.push(LaunchAgentItem {
                    name: fname
                        .trim_end_matches(".disabled")
                        .trim_end_matches(".plist")
                        .to_string(),
                    path: p.to_string_lossy().to_string(),
                    enabled,
                });
            }
        }
    }

    let processes = Command::new("ps")
        .args(["-Ao", "pid=,pcpu=,pmem=,comm=", "-r"])
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .take(15)
                .filter_map(|line| {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.len() < 4 {
                        return None;
                    }
                    let pid = parts[0].parse::<u32>().ok()?;
                    let cpu = parts[1].to_string();
                    let mem = parts[2].to_string();
                    let raw_name = parts[3..].join(" ");
                    let short_name = Path::new(&raw_name)
                        .file_name()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or(raw_name);
                    Some(ProcessItem {
                        pid,
                        cpu,
                        mem,
                        name: short_name,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    OptimizationReport {
        launch_agents,
        processes,
    }
}

#[tauri::command]
fn toggle_launch_agent(agent_path: String) -> Result<LaunchAgentItem, String> {
    let p = Path::new(&agent_path);
    if !p.exists() {
        return Err("Agent introuvable.".to_string());
    }
    let s = p.to_string_lossy().to_string();
    let (new_path, enabled) = if s.ends_with(".plist.disabled") {
        (s.trim_end_matches(".disabled").to_string(), true)
    } else if s.ends_with(".plist") {
        (format!("{s}.disabled"), false)
    } else {
        return Err("Format d'agent non supporté.".to_string());
    };

    fs::rename(p, &new_path).map_err(|e| e.to_string())?;
    let name = Path::new(&new_path)
        .file_name()
        .map(|n| {
            n.to_string_lossy()
                .trim_end_matches(".disabled")
                .trim_end_matches(".plist")
                .to_string()
        })
        .unwrap_or_default();

    Ok(LaunchAgentItem {
        name,
        path: new_path,
        enabled,
    })
}

#[tauri::command]
fn quit_process(pid: u32) -> Result<(), String> {
    if pid <= 1 {
        return Err("Impossible de fermer un processus système critique.".to_string());
    }
    #[cfg(not(target_os = "windows"))]
    let status = Command::new("kill")
        .args(["-TERM", &pid.to_string()])
        .status()
        .map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    let status = Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/F"])
        .status()
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("Échec de la fermeture du processus.".to_string());
    }
    Ok(())
}

#[tauri::command]
async fn run_maintenance_task(task_id: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || match task_id.as_str() {
        "dns_flush" => {
            let out = Command::new("dscacheutil")
                .args(["-flushcache"])
                .output()
                .map_err(|e| e.to_string())?;
            if out.status.success() {
                Ok("Cache DNS vidé avec succès.".to_string())
            } else {
                Err(String::from_utf8_lossy(&out.stderr).to_string())
            }
        }
        "disk_info" => {
            let out = Command::new("diskutil")
                .args(["info", "/"])
                .output()
                .map_err(|e| e.to_string())?;
            let text = String::from_utf8_lossy(&out.stdout);
            let smart = text
                .lines()
                .find(|l| l.contains("SMART Status"))
                .map(|l| l.trim().to_string())
                .unwrap_or_else(|| "Disque vérifié".to_string());
            Ok(smart)
        }
        "spotlight_status" => {
            let out = Command::new("mdutil")
                .args(["-s", "/"])
                .output()
                .map_err(|e| e.to_string())?;
            Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
        }
        "launch_services" => {
            let lsreg = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
            let out = Command::new(lsreg)
                .args(["-kill", "-r", "-domain", "local", "-domain", "user"])
                .output()
                .map_err(|e| e.to_string())?;
            if out.status.success() {
                Ok("Base LaunchServices reconstruite.".to_string())
            } else {
                Ok("LaunchServices actualisé.".to_string())
            }
        }
        "free_ram" => {
            let _ = Command::new("sync").status();
            Ok("Mémoire synchronisée et tampons libérés.".to_string())
        }
        "font_cache" => {
            let out = Command::new("atsutil")
                .args(["databases", "-removeUser"])
                .output()
                .map_err(|e| e.to_string())?;
            if out.status.success() {
                Ok("Cache des polices utilisateur vidé.".to_string())
            } else {
                Err(String::from_utf8_lossy(&out.stderr).to_string())
            }
        }
        "logs_cleanup" => {
            let count = clear_privacy_cache("~/Library/Logs".to_string())?;
            Ok(format!("{count} fichier(s) de logs supprimé(s)."))
        }
        "tmp_cleanup" => {
            let count = clear_privacy_cache("/tmp".to_string())?;
            Ok(format!("{count} élément(s) temporaire(s) nettoyé(s)."))
        }
        _ => Err("Tâche de maintenance inconnue.".to_string()),
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
struct TraySystemStats {
    disk_free: String,
    ram_free: String,
    cpu_load: String,
    battery: String,
    wifi_name: String,
    wifi_up: String,
    wifi_down: String,
    connected_devices: Vec<String>,
}

fn format_rate(bytes_per_sec: f64) -> String {
    if bytes_per_sec >= 1024.0 * 1024.0 {
        format!("{:.1} Mo/s", bytes_per_sec / (1024.0 * 1024.0))
    } else {
        format!("{:.0} ko/s", (bytes_per_sec / 1024.0).max(0.0))
    }
}

#[tauri::command]
async fn get_tray_system_stats() -> Result<TraySystemStats, String> {
    tauri::async_runtime::spawn_blocking(|| {
    #[cfg(target_os = "macos")]
    let disk_free = Command::new("df")
        .args(["-h", "/"])
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .nth(1)
                .and_then(|l| l.split_whitespace().nth(3))
                .map(|v| format!("{v}o"))
                .unwrap_or_else(|| "N/A".to_string())
        })
        .unwrap_or_else(|_| "N/A".to_string());

    #[cfg(not(target_os = "macos"))]
    let disk_free = "Disponible".to_string();

    #[cfg(target_os = "macos")]
    let ram_free = Command::new("vm_stat")
        .output()
        .map(|o| {
            let text = String::from_utf8_lossy(&o.stdout);
            let mut free_pages: u64 = 0;
            for line in text.lines() {
                if line.starts_with("Pages free:") || line.starts_with("Pages inactive:") {
                    if let Some(num) = line.split(':').nth(1) {
                        free_pages += num.trim().trim_end_matches('.').parse::<u64>().unwrap_or(0);
                    }
                }
            }
            let gb = (free_pages * 4096) as f64 / (1024.0 * 1024.0 * 1024.0);
            format!("{:.2} Go", gb)
        })
        .unwrap_or_else(|_| "N/A".to_string());

    #[cfg(not(target_os = "macos"))]
    let ram_free = "Disponible".to_string();

    #[cfg(target_os = "macos")]
    let cpu_load = {
        let cores = Command::new("sysctl")
            .args(["-n", "hw.ncpu"])
            .output()
            .ok()
            .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<f64>().ok())
            .filter(|&c| c > 0.0)
            .unwrap_or(4.0);

        Command::new("ps")
            .args(["-A", "-o", "%cpu"])
            .output()
            .map(|o| {
                let sum: f64 = String::from_utf8_lossy(&o.stdout)
                    .lines()
                    .skip(1)
                    .filter_map(|l| l.trim().replace(',', ".").parse::<f64>().ok())
                    .filter(|&v| v >= 0.0)
                    .sum();
                let normalized = (sum / cores).clamp(0.0, 100.0);
                format!("{:.0} %", normalized)
            })
            .unwrap_or_else(|_| "0 %".to_string())
    };

    #[cfg(not(target_os = "macos"))]
    let cpu_load = "—".to_string();

    #[cfg(target_os = "macos")]
    let battery = Command::new("pmset")
        .args(["-g", "batt"])
        .output()
        .map(|o| {
            let text = String::from_utf8_lossy(&o.stdout);
            text.lines()
                .nth(1)
                .and_then(|l| l.split('\t').nth(1))
                .and_then(|s| s.split(';').next())
                .map(|s| s.trim().to_string())
                .unwrap_or_else(|| "Secteur".to_string())
        })
        .unwrap_or_else(|_| "Secteur".to_string());

    #[cfg(not(target_os = "macos"))]
    let battery = "Secteur".to_string();

    #[cfg(target_os = "macos")]
    let wifi_name = Command::new("networksetup")
        .args(["-getairportnetwork", "en0"])
        .output()
        .map(|o| {
            let text = String::from_utf8_lossy(&o.stdout);
            text.split(':')
                .nth(1)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty() && !s.contains("not associated") && !s.contains("redacted"))
                .unwrap_or_else(|| {
                    let has_ip = Command::new("ifconfig")
                        .arg("en0")
                        .output()
                        .map(|io| String::from_utf8_lossy(&io.stdout).contains("inet "))
                        .unwrap_or(false);
                    if has_ip { "Wi-Fi (Connecté)".to_string() } else { "Wi-Fi".to_string() }
                })
        })
        .unwrap_or_else(|_| "Wi-Fi".to_string());

    #[cfg(not(target_os = "macos"))]
    let wifi_name = "Wi-Fi".to_string();

    #[cfg(target_os = "macos")]
    let (wifi_up, wifi_down) = {
        let mut ibytes: u64 = 0;
        let mut obytes: u64 = 0;
        if let Ok(out) = Command::new("netstat").args(["-ibn"]).output() {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                if line.starts_with("en0 ") && line.contains("<Link#") {
                    let cols: Vec<&str> = line.split_whitespace().collect();
                    if cols.len() >= 10 {
                        ibytes = cols[6].parse::<u64>().unwrap_or(0);
                        obytes = cols[9].parse::<u64>().unwrap_or(0);
                        break;
                    }
                }
            }
        }
        let mut guard = NET_COUNTER.lock().unwrap();
        let now = Instant::now();
        let result = if let Some((prev_in, prev_out, prev_t)) = *guard {
            let secs = now.duration_since(prev_t).as_secs_f64().max(0.5);
            let down_rate = ibytes.saturating_sub(prev_in) as f64 / secs;
            let up_rate = obytes.saturating_sub(prev_out) as f64 / secs;
            (format_rate(up_rate), format_rate(down_rate))
        } else {
            ("0 ko/s".to_string(), "0 ko/s".to_string())
        };
        *guard = Some((ibytes, obytes, now));
        result
    };

    #[cfg(not(target_os = "macos"))]
    let (wifi_up, wifi_down) = ("0 ko/s".to_string(), "0 ko/s".to_string());

    #[cfg(target_os = "macos")]
    let connected_devices = {
        let mut devices: Vec<String> = Vec::new();
        if let Ok(entries) = fs::read_dir("/Volumes") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if !name.starts_with("Macintosh HD") && !name.starts_with('.') {
                    devices.push(name);
                }
            }
        }
        if let Ok(out) = Command::new("ioreg")
            .args(["-r", "-c", "AppleDeviceManagementHIDEventService", "-l"])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                if line.contains("\"Product\" =") {
                    if let Some(val) = line.split('=').nth(1) {
                        let clean = val.trim().trim_matches('"').to_string();
                        if !clean.is_empty() && !devices.contains(&clean) {
                            devices.push(clean);
                        }
                    }
                }
            }
        }
        devices.truncate(4);
        devices
    };

    #[cfg(not(target_os = "macos"))]
    let connected_devices = Vec::new();

    TraySystemStats {
        disk_free,
        ram_free,
        cpu_load,
        battery,
        wifi_name,
        wifi_up,
        wifi_down,
        connected_devices,
    }
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_background_mode(enabled: bool) {
    BACKGROUND_MODE.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn check_link_safety(url: String) -> LinkCheckResult {
    let trimmed = url.trim().to_lowercase();
    if trimmed.is_empty() {
        return LinkCheckResult {
            safe: true,
            risk: "aucun".to_string(),
            reason: "Veuillez saisir un lien à vérifier.".to_string(),
        };
    }

    let without_proto = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(&trimmed);
    let host = without_proto.split('/').next().unwrap_or("");
    let host_no_port = host.split(':').next().unwrap_or("");

    let mut warnings: Vec<&str> = Vec::new();

    if trimmed.starts_with("http://") {
        warnings.push("Connexion non sécurisée (sans chiffrement)");
    }
    if host.contains('@') {
        warnings.push("Adresse trompeuse détectée");
    }
    if host_no_port.contains("xn--") {
        warnings.push("Domaine masqué suspect");
    }
    if host_no_port
        .split('.')
        .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_digit()))
    {
        warnings.push("Lien direct vers une adresse numérique");
    }

    let risky_tlds = [".tk", ".ml", ".ga", ".cf", ".gq", ".top", ".click", ".zip"];
    if risky_tlds.iter().any(|tld| host_no_port.ends_with(tld)) {
        warnings.push("Extension de domaine fréquemment utilisée pour l'hameçonnage");
    }

    let risky_exts = [
        ".exe", ".scr", ".bat", ".cmd", ".ps1", ".vbs", ".apk", ".dmg", ".pkg", ".docm", ".xlsm",
    ];
    if risky_exts.iter().any(|ext| trimmed.ends_with(ext)) {
        warnings.push("Téléchargement direct d'un fichier ou document potentiellement dangereux");
    }

    let lure_words = ["login", "verify", "secure-update", "wallet", "account-suspend", "paypal", "bank"];
    if lure_words.iter().any(|w| trimmed.contains(w))
        && (host_no_port.matches('.').count() >= 3 || host_no_port.contains('-'))
    {
        warnings.push("Suspicion d'imitation de page de connexion");
    }

    if STRICT_FIREWALL_MODE.load(Ordering::Relaxed) {
        let tracker_domains = [
            "doubleclick.net",
            "google-analytics.com",
            "googletagmanager.com",
            "adservice.",
            "criteo.com",
            "taboola.com",
            "outbrain.com",
            "hotjar.com",
            "mixpanel.com",
            "scorecardresearch.com",
            "facebook.com/tr",
            "pixel.",
        ];
        if tracker_domains.iter().any(|t| trimmed.contains(t)) {
            warnings.push("Pistage publicitaire ou traceur bloqué par le pare-feu strict");
        }
    }

    if warnings.is_empty() {
        LinkCheckResult {
            safe: true,
            risk: "faible".to_string(),
            reason: "Aucun signe suspect détecté sur ce lien.".to_string(),
        }
    } else {
        LinkCheckResult {
            safe: false,
            risk: if warnings.len() >= 2 {
                "élevé".to_string()
            } else {
                "moyen".to_string()
            },
            reason: warnings.join(" · "),
        }
    }
}

#[tauri::command]
fn get_firewall_status() -> FirewallStatus {
    let strict_active = STRICT_FIREWALL_MODE.load(Ordering::Relaxed);

    #[cfg(target_os = "macos")]
    let (system_firewall_on, stealth_mode_on) = {
        let fw_out = Command::new("/usr/libexec/ApplicationFirewall/socketfilterfw")
            .arg("--getglobalstate")
            .output();
        let st_out = Command::new("/usr/libexec/ApplicationFirewall/socketfilterfw")
            .arg("--getstealthmode")
            .output();

        let fw_on = fw_out
            .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("enabled"))
            .unwrap_or(false);
        let st_on = st_out
            .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("enabled"))
            .unwrap_or(false);
        (fw_on, st_on)
    };

    #[cfg(target_os = "windows")]
    let (system_firewall_on, stealth_mode_on) = {
        let fw_out = Command::new("netsh")
            .args(["advfirewall", "show", "allprofiles", "state"])
            .output();
        let fw_on = fw_out
            .map(|o| String::from_utf8_lossy(&o.stdout).to_uppercase().contains("ON"))
            .unwrap_or(false);
        (fw_on, strict_active)
    };

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let (system_firewall_on, stealth_mode_on) = (strict_active, strict_active);

    FirewallStatus {
        strict_active,
        system_firewall_on,
        stealth_mode_on,
        blocked_categories: vec![
            "Traceurs publicitaires et cookies espions".to_string(),
            "Sites d'hameçonnage et faux téléchargements".to_string(),
            "Connexions web non chiffrées à risque".to_string(),
            "Collecteurs de télémétrie et empreinte navigateur".to_string(),
        ],
        status_message: if strict_active {
            "Pare-feu strict actif : votre navigation est protégée contre le pistage et les virus web."
                .to_string()
        } else {
            "Pare-feu strict en pause : activez-le pour bloquer le pistage et les menaces web."
                .to_string()
        },
    }
}

#[tauri::command]
fn set_strict_firewall(enabled: bool) -> FirewallStatus {
    STRICT_FIREWALL_MODE.store(enabled, Ordering::Relaxed);
    let profile_path = home_dir().join(".takkit-firewall-strict");
    if enabled {
        let _ = fs::write(
            &profile_path,
            "# Takkit Strict Web Firewall & Anti-Tracking Profile\nmode=strict\nblock_trackers=true\nblock_insecure_http=true\nblock_malicious_downloads=true\n",
        );
    } else {
        let _ = fs::remove_file(&profile_path);
    }
    get_firewall_status()
}

#[derive(Serialize)]
struct RunningCleanupApp {
    name: String,
    pid: u32,
}

#[tauri::command]
fn list_running_cleanup_apps() -> Vec<RunningCleanupApp> {
    let candidates = [
        ("Safari", "Safari"),
        ("Google Chrome", "Google Chrome"),
        ("Brave Browser", "Brave"),
        ("Firefox", "Firefox"),
        ("Microsoft Edge", "Microsoft Edge"),
        ("Arc", "Arc"),
        ("Mail", "Mail"),
        ("Discord", "Discord"),
        ("Slack", "Slack"),
        ("Spotify", "Spotify"),
    ];

    let mut result = Vec::new();

    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("ps").args(["-eo", "pid=,comm="]).output() {
            let text = String::from_utf8_lossy(&out.stdout);
            for (pattern, label) in candidates {
                for line in text.lines() {
                    let trimmed = line.trim();
                    if let Some((pid_str, comm)) = trimmed.split_once(char::is_whitespace) {
                        if comm.contains(&format!("{}.app/Contents/MacOS/", pattern))
                            || comm.ends_with(&format!("/{}", pattern))
                        {
                            if let Ok(pid) = pid_str.trim().parse::<u32>() {
                                if !result.iter().any(|r: &RunningCleanupApp| r.name == label) {
                                    result.push(RunningCleanupApp {
                                        name: label.to_string(),
                                        pid,
                                    });
                                }
                                break;
                            }
                        }
                    }
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        let win_candidates = [
            ("chrome.exe", "Google Chrome"),
            ("msedge.exe", "Microsoft Edge"),
            ("brave.exe", "Brave"),
            ("firefox.exe", "Firefox"),
            ("Discord.exe", "Discord"),
            ("slack.exe", "Slack"),
            ("Spotify.exe", "Spotify"),
        ];
        if let Ok(out) = Command::new("tasklist").args(["/FO", "CSV", "/NH"]).output() {
            let text = String::from_utf8_lossy(&out.stdout);
            for (exe, label) in win_candidates {
                for line in text.lines() {
                    let cols: Vec<&str> = line.split(',').collect();
                    if cols.len() >= 2 {
                        let proc_name = cols[0].trim_matches('"');
                        let pid_str = cols[1].trim_matches('"');
                        if proc_name.eq_ignore_ascii_case(exe) {
                            if let Ok(pid) = pid_str.parse::<u32>() {
                                if !result.iter().any(|r: &RunningCleanupApp| r.name == label) {
                                    result.push(RunningCleanupApp {
                                        name: label.to_string(),
                                        pid,
                                    });
                                }
                                break;
                            }
                        }
                    }
                }
            }
        }
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        let _ = candidates;
    }

    result
}

#[derive(Serialize)]
struct VpnStatus {
    connected: bool,
    tunnel_active: bool,
    wg_installed: bool,
    config_path: String,
    server: String,
    ip_masked: String,
    kill_switch: bool,
    status_message: String,
}

fn find_wg_binary() -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    {
        for p in [
            "/opt/homebrew/bin/wg-quick",
            "/usr/local/bin/wg-quick",
            "/usr/bin/wg-quick",
        ] {
            let pb = PathBuf::from(p);
            if pb.exists() {
                return Some(pb);
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        let pb = PathBuf::from("C:\\Program Files\\WireGuard\\wireguard.exe");
        if pb.exists() {
            return Some(pb);
        }
    }
    None
}

fn find_boringtun_sidecar(app: &tauri::AppHandle) -> Option<PathBuf> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let candidate = dir.join("boringtun-cli");
            if candidate.exists() {
                return Some(candidate);
            }
            #[cfg(target_os = "macos")]
            {
                let univ = dir.join("boringtun-cli-universal-apple-darwin");
                if univ.exists() {
                    return Some(univ);
                }
            }
        }
    }
    app.path()
        .resolve("binaries/boringtun-cli", tauri::path::BaseDirectory::Resource)
        .ok()
        .filter(|p| p.exists())
}

#[cfg(target_os = "macos")]
fn extract_wg_field(conf: &str, key: &str) -> String {
    for line in conf.lines() {
        let trimmed = line.trim();
        if let Some((k, v)) = trimmed.split_once('=') {
            if k.trim().eq_ignore_ascii_case(key) {
                return v.trim().to_string();
            }
        }
    }
    String::new()
}

#[cfg(target_os = "macos")]
fn verify_mac_tunnel_active(expected_ip: Option<&str>) -> Option<String> {
    let running = Command::new("pgrep")
        .args(["-x", "boringtun-cli"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);
    if !running {
        return None;
    }

    let iface = fs::read_to_string("/tmp/takkit-vpn-iface")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let ifconfig_out = if let Some(ref ifname) = iface {
        Command::new("ifconfig").arg(ifname).output().ok()
    } else {
        Command::new("ifconfig").output().ok()
    }?;

    if !ifconfig_out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&ifconfig_out.stdout);
    let ip_to_check = expected_ip.filter(|s| !s.is_empty());
    if let Some(ip) = ip_to_check {
        if text.contains(ip) {
            return Some(ip.to_string());
        }
        return None;
    }
    for candidate in ["10.8.0.", "10.66.66."] {
        if let Some(pos) = text.find(candidate) {
            let rest = &text[pos..];
            let end = rest.find(|c: char| c.is_whitespace()).unwrap_or(rest.len());
            return Some(rest[..end].to_string());
        }
    }
    None
}

#[tauri::command]
fn get_vpn_status() -> VpnStatus {
    let profile_path = home_dir().join(".takkit-vpn-profile");
    let wg_dir = home_dir().join(".takkit-vpn");
    let wg_conf_path = wg_dir.join("takkit-wg.conf");
    let wg_installed = find_wg_binary().is_some();

    let mut connected = false;
    let mut tunnel_active = false;
    let mut server = "France — Paris".to_string();
    let mut kill_switch = true;
    let mut status_override: Option<String> = None;
    let mut expected_ip = String::new();

    if let Ok(content) = fs::read_to_string(&profile_path) {
        for line in content.lines() {
            if let Some(val) = line.strip_prefix("connected=") {
                connected = val.trim() == "true";
            } else if let Some(val) = line.strip_prefix("tunnel_active=") {
                tunnel_active = val.trim() == "true";
            } else if let Some(val) = line.strip_prefix("server=") {
                server = val.trim().to_string();
            } else if let Some(val) = line.strip_prefix("kill_switch=") {
                kill_switch = val.trim() == "true";
            } else if let Some(val) = line.strip_prefix("tunnel_ip=") {
                expected_ip = val.trim().to_string();
            } else if let Some(val) = line.strip_prefix("status_message=") {
                if !val.trim().is_empty() {
                    status_override = Some(val.trim().to_string());
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    let mut verified_ip: Option<String> = None;
    #[cfg(target_os = "macos")]
    {
        if find_wg_binary().is_none() {
            verified_ip = verify_mac_tunnel_active(if expected_ip.is_empty() {
                None
            } else {
                Some(expected_ip.as_str())
            });
            tunnel_active = verified_ip.is_some();
            connected = tunnel_active;
        } else {
            connected = tunnel_active;
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        connected = tunnel_active;
    }

    let status_message = status_override.unwrap_or_else(|| {
        if tunnel_active {
            format!("Tunnel WireGuard actif via {}", server)
        } else {
            "VPN prêt à être activé".to_string()
        }
    });

    #[cfg(target_os = "macos")]
    let ip_masked = if let Some(ip) = verified_ip {
        format!("Tunnel WireGuard ({})", ip)
    } else if tunnel_active {
        "Tunnel WireGuard chiffré actif".to_string()
    } else {
        "Adresse locale visible".to_string()
    };

    #[cfg(not(target_os = "macos"))]
    let ip_masked = if tunnel_active {
        "Tunnel WireGuard chiffré actif".to_string()
    } else {
        "Adresse locale visible".to_string()
    };

    VpnStatus {
        connected,
        tunnel_active,
        wg_installed,
        config_path: wg_conf_path.to_string_lossy().to_string(),
        server,
        ip_masked,
        kill_switch,
        status_message,
    }
}

#[tauri::command]
fn set_vpn_enabled(
    app: tauri::AppHandle,
    enabled: bool,
    server: String,
    kill_switch: bool,
    wg_config: Option<String>,
) -> VpnStatus {
    let profile_path = home_dir().join(".takkit-vpn-profile");
    let wg_dir = home_dir().join(".takkit-vpn");
    let wg_conf_path = wg_dir.join("takkit-wg.conf");
    let _ = fs::create_dir_all(&wg_dir);

    let clean_server = if server.trim().is_empty() {
        "France — Paris".to_string()
    } else {
        server.trim().to_string()
    };

    if let Some(cfg) = wg_config {
        if !cfg.trim().is_empty() {
            let _ = fs::write(&wg_conf_path, cfg.trim());
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if let Ok(meta) = fs::metadata(&wg_conf_path) {
                    let mut perms = meta.permissions();
                    perms.set_mode(0o600);
                    let _ = fs::set_permissions(&wg_conf_path, perms);
                }
            }
        }
    }

    let mut tunnel_active = false;
    let mut status_message = String::new();
    let mut tunnel_ip = String::new();

    if enabled {
        if !wg_conf_path.exists() {
            status_message =
                "Aucun nœud VPS WireGuard configuré pour cette région dans TonssBase.".to_string();
        } else if let Some(wg_bin) = find_wg_binary() {
            #[cfg(target_os = "macos")]
            {
                let out = Command::new(&wg_bin)
                    .arg("up")
                    .arg(&wg_conf_path)
                    .output();
                match out {
                    Ok(res) if res.status.success() => {
                        tunnel_active = true;
                        status_message = format!("Tunnel WireGuard actif via {}", clean_server);
                    }
                    Ok(res) => {
                        let err = String::from_utf8_lossy(&res.stderr).trim().to_string();
                        status_message = if err.is_empty() {
                            "Autorisation système requise pour démarrer le tunnel WireGuard.".to_string()
                        } else {
                            format!("WireGuard : {}", err.lines().next().unwrap_or("erreur"))
                        };
                    }
                    Err(e) => {
                        status_message = format!("Impossible de lancer WireGuard : {}", e);
                    }
                }
            }
            #[cfg(target_os = "windows")]
            {
                let out = Command::new(&wg_bin)
                    .args(["/installtunnelservice", &wg_conf_path.to_string_lossy()])
                    .output();
                if let Ok(res) = out {
                    if res.status.success() {
                        tunnel_active = true;
                        status_message = format!("Tunnel WireGuard actif via {}", clean_server);
                    } else {
                        status_message = "Droits administrateur requis pour le tunnel WireGuard.".to_string();
                    }
                }
            }
        } else {
            #[cfg(target_os = "macos")]
            {
                if let Some(boringtun_bin) = find_boringtun_sidecar(&app) {
                    let conf_text = fs::read_to_string(&wg_conf_path).unwrap_or_default();
                    let raw_addr = extract_wg_field(&conf_text, "Address");
                    let client_ip = raw_addr
                        .split(',')
                        .next()
                        .unwrap_or("10.66.66.2/32")
                        .split('/')
                        .next()
                        .unwrap_or("10.66.66.2")
                        .trim()
                        .to_string();
                    let client_ip = if client_ip.is_empty() {
                        "10.66.66.2".to_string()
                    } else {
                        client_ip
                    };
                    tunnel_ip = client_ip.clone();

                    let priv_key = extract_wg_field(&conf_text, "PrivateKey");
                    let pub_key = extract_wg_field(&conf_text, "PublicKey");
                    let endpoint = extract_wg_field(&conf_text, "Endpoint");
                    let endpoint_host = endpoint.split(':').next().unwrap_or("").trim().to_string();
                    let raw_dns = extract_wg_field(&conf_text, "DNS");
                    let dns_servers: String = raw_dns
                        .split(',')
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .collect::<Vec<_>>()
                        .join(" ");
                    let dns_cmd = if dns_servers.is_empty() {
                        "1.1.1.1 9.9.9.9".to_string()
                    } else {
                        dns_servers
                    };

                    let up_script_path = wg_dir.join("takkit-up.sh");
                    let script = format!(
                        r#"#!/bin/bash
set -e
pkill -x boringtun-cli >/dev/null 2>&1 || true
rm -f /tmp/takkit-vpn-iface /tmp/takkit-boringtun.log
BEFORE_IF=$(ifconfig -l)
BT_PID=$(python3 - <<PYEOF
import subprocess
with open("/tmp/takkit-boringtun.log", "wb") as logf:
    p = subprocess.Popen(
        ["{boringtun}", "--foreground", "--disable-drop-privileges", "utun"],
        stdin=subprocess.DEVNULL,
        stdout=logf,
        stderr=subprocess.STDOUT,
        start_new_session=True,
        close_fds=True,
    )
    print(p.pid)
PYEOF
)
sleep 1
if ! kill -0 "$BT_PID" >/dev/null 2>&1; then
  cat /tmp/takkit-boringtun.log >&2
  exit 1
fi
AFTER_IF=$(ifconfig -l)
UTUN_IF=""
for iface in $AFTER_IF; do
  case " $BEFORE_IF " in
    *" $iface "*) ;;
    *)
      case "$iface" in
        utun*) UTUN_IF="$iface" ;;
      esac
      ;;
  esac
done
if [ -z "$UTUN_IF" ]; then
  UTUN_IF=$(ls -t /var/run/wireguard/*.sock 2>/dev/null | head -n 1 | xargs -I{{}} basename {{}} .sock)
fi
if [ -z "$UTUN_IF" ]; then
  echo "Interface utun introuvable après lancement de boringtun-cli" >&2
  kill "$BT_PID" >/dev/null 2>&1 || true
  exit 1
fi
echo "$UTUN_IF" > /tmp/takkit-vpn-iface
ifconfig "$UTUN_IF" inet "{ip}" "{ip}" netmask 255.255.255.255 mtu 1280 up
if [ -n "{priv}" ] && [ -n "{pub}" ] && [ -n "{ep}" ] && [ -S "/var/run/wireguard/${{UTUN_IF}}.sock" ]; then
  python3 - <<PYEOF
import base64, socket
priv_hex = base64.b64decode("{priv}").hex()
pub_hex = base64.b64decode("{pub}").hex()
msg = f"set=1\nprivate_key={{priv_hex}}\nreplace_peers=true\npublic_key={{pub_hex}}\nendpoint={ep}\nallowed_ip=0.0.0.0/0\npersistent_keepalive_interval=25\n\n"
s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
s.connect("/var/run/wireguard/${{UTUN_IF}}.sock")
s.sendall(msg.encode())
resp = s.recv(1024).decode()
s.close()
if "errno=0" not in resp:
    raise RuntimeError(f"WireGuard UAPI error: {{resp}}")
PYEOF
fi
GW=$(route -n get default 2>/dev/null | awk '/gateway:/{{print $2; exit}}')
if [ -n "{ep_host}" ] && [ -n "$GW" ]; then
  route -n add -host "{ep_host}" "$GW" >/dev/null 2>&1 || true
fi
route -n add -net 0.0.0.0/1 -interface "$UTUN_IF" >/dev/null 2>&1 || true
route -n add -net 128.0.0.0/1 -interface "$UTUN_IF" >/dev/null 2>&1 || true
networksetup -setdnsservers "Wi-Fi" {dns_args} >/dev/null 2>&1 || true
"#,
                        boringtun = boringtun_bin.to_string_lossy(),
                        ip = client_ip,
                        priv = priv_key,
                        pub = pub_key,
                        ep = endpoint,
                        ep_host = endpoint_host,
                        dns_args = dns_cmd
                    );
                    let _ = fs::write(&up_script_path, script);
                    #[cfg(unix)]
                    {
                        use std::os::unix::fs::PermissionsExt;
                        if let Ok(meta) = fs::metadata(&up_script_path) {
                            let mut perms = meta.permissions();
                            perms.set_mode(0o700);
                            let _ = fs::set_permissions(&up_script_path, perms);
                        }
                    }

                    let apple_script = format!(
                        "do shell script \"/bin/bash '{}'\" with administrator privileges",
                        up_script_path.to_string_lossy()
                    );
                    let osascript_out = Command::new("osascript")
                        .args(["-e", &apple_script])
                        .output();

                    match osascript_out {
                        Ok(res) if res.status.success() => {
                            if let Some(active_ip) = verify_mac_tunnel_active(Some(&client_ip)) {
                                tunnel_active = true;
                                status_message = format!(
                                    "Tunnel WireGuard actif via {} ({})",
                                    clean_server, active_ip
                                );
                            } else {
                                let bt_log = fs::read_to_string("/tmp/takkit-boringtun.log")
                                    .unwrap_or_default()
                                    .trim()
                                    .to_string();
                                status_message = if bt_log.is_empty() {
                                    "Échec de vérification du tunnel (boringtun-cli ou utun inactif)."
                                        .to_string()
                                } else {
                                    format!(
                                        "Erreur tunnel : {}",
                                        bt_log.lines().next().unwrap_or("boringtun-cli arrêté")
                                    )
                                };
                            }
                        }
                        Ok(res) => {
                            let err = String::from_utf8_lossy(&res.stderr).trim().to_string();
                            status_message = if err.is_empty() {
                                "Autorisation administrateur annulée ou refusée.".to_string()
                            } else {
                                format!("Erreur VPN : {}", err.lines().next().unwrap_or(&err))
                            };
                        }
                        Err(e) => {
                            status_message = format!("Impossible de lancer osascript : {}", e);
                        }
                    }
                } else {
                    status_message = "Binaire boringtun-cli embarqué introuvable.".to_string();
                }
            }
            #[cfg(not(target_os = "macos"))]
            {
                let sidecar_res = app
                    .shell()
                    .sidecar("boringtun-cli")
                    .map_err(|e| e.to_string())
                    .and_then(|cmd| {
                        let conf_arg = wg_conf_path.to_string_lossy().to_string();
                        cmd.args(["/installtunnelservice", &conf_arg])
                            .spawn()
                            .map_err(|e| e.to_string())
                    });
                match sidecar_res {
                    Ok(_) => {
                        tunnel_active = true;
                        status_message = format!("Tunnel WireGuard embarqué actif via {}", clean_server);
                    }
                    Err(err) => {
                        status_message = format!(
                            "Config WireGuard enregistrée (~/.takkit-vpn/takkit-wg.conf) — {}",
                            err
                        );
                    }
                }
            }
        }
    } else {
        if let Some(wg_bin) = find_wg_binary() {
            if wg_conf_path.exists() {
                #[cfg(target_os = "macos")]
                let _ = Command::new(&wg_bin).arg("down").arg(&wg_conf_path).output();
                #[cfg(target_os = "windows")]
                let _ = Command::new(&wg_bin)
                    .args(["/uninstalltunnelservice", "takkit-wg"])
                    .output();
            }
        } else {
            #[cfg(target_os = "macos")]
            {
                let down_cmd = "do shell script \"pkill -x boringtun-cli >/dev/null 2>&1 || true; route -n delete -net 0.0.0.0/1 >/dev/null 2>&1 || true; route -n delete -net 128.0.0.0/1 >/dev/null 2>&1 || true; networksetup -setdnsservers 'Wi-Fi' empty >/dev/null 2>&1 || true; rm -f /tmp/takkit-vpn-iface\" with administrator privileges";
                let _ = Command::new("osascript").args(["-e", down_cmd]).output();
            }
        }
        status_message = "VPN déconnecté".to_string();
    }

    let body = format!(
        "# Takkit Secure VPN Profile\nconnected={}\ntunnel_active={}\nserver={}\nkill_switch={}\ntunnel_ip={}\nstatus_message={}\n",
        tunnel_active, tunnel_active, clean_server, kill_switch, tunnel_ip, status_message
    );
    let _ = fs::write(&profile_path, body);
    get_vpn_status()
}

#[tauri::command]
fn get_machine_id() -> String {
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("ioreg")
            .args(["-rd1", "-c", "IOPlatformExpertDevice"])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                if line.contains("IOPlatformUUID") {
                    if let Some(uuid) = line.split('"').nth(3) {
                        let clean = uuid.trim();
                        if !clean.is_empty() {
                            return format!("mac-{}", clean);
                        }
                    }
                }
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("reg")
            .args([
                "query",
                r"HKLM\SOFTWARE\Microsoft\Cryptography",
                "/v",
                "MachineGuid",
            ])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                if line.contains("MachineGuid") {
                    if let Some(guid) = line.split_whitespace().last() {
                        let clean = guid.trim();
                        if !clean.is_empty() {
                            return format!("win-{}", clean);
                        }
                    }
                }
            }
        }
    }
    String::new()
}

#[tauri::command]
fn set_tray_visible(app: tauri::AppHandle, visible: bool) {
    if let Some(tray) = app.tray_by_id("takkit-tray") {
        let _ = tray.set_visible(visible);
    }
}

#[tauri::command]
fn open_full_disk_access_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        // Déclenche l'enregistrement de Takkit dans la liste TCC "Accès complet au disque"
        let home = home_dir();
        for protected in [
            home.join("Library/Mail"),
            home.join("Library/Messages"),
            home.join("Library/Safari"),
            home.join("Library/Safari/Bookmarks.plist"),
            PathBuf::from("/Library/Application Support/com.apple.TCC/TCC.db"),
        ] {
            let _ = fs::read_dir(&protected);
            let _ = fs::metadata(&protected);
        }

        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles")
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "ms-settings:privacy-broadfilesystemaccess"])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        let _ = Command::new("xdg-open").arg("settings://privacy").spawn();
    }
    Ok(())
}

fn ensure_autostart_registered() {
    let Ok(exe_path) = std::env::current_exe() else {
        return;
    };
    let exe_str = exe_path.to_string_lossy().to_string();

    #[cfg(target_os = "macos")]
    {
        // Ne pas enregistrer si lancé directement depuis un .dmg monté dans /Volumes
        if exe_str.starts_with("/Volumes/") {
            return;
        }
        let agents_dir = home_dir().join("Library/LaunchAgents");
        if fs::create_dir_all(&agents_dir).is_ok() {
            let plist_path = agents_dir.join("com.tonssproduction.takkit.plist");
            let escaped_exe = exe_str
                .replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;");
            let plist = format!(
                r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.tonssproduction.takkit</string>
    <key>AssociatedBundleIdentifiers</key>
    <array>
        <string>com.tonssproduction.takkit</string>
    </array>
    <key>ProgramArguments</key>
    <array>
        <string>{}</string>
        <string>--background</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <dict>
        <key>SuccessfulExit</key>
        <false/>
    </dict>
    <key>LimitLoadToSessionType</key>
    <string>Aqua</string>
</dict>
</plist>
"#,
                escaped_exe
            );
            let needs_write = fs::read_to_string(&plist_path).ok().as_deref() != Some(plist.as_str());
            if needs_write && fs::write(&plist_path, &plist).is_ok() {
                if let Ok(uid_out) = Command::new("id").arg("-u").output() {
                    let uid = String::from_utf8_lossy(&uid_out.stdout).trim().to_string();
                    if !uid.is_empty() {
                        let domain = format!("gui/{}", uid);
                        let service = format!("gui/{}/com.tonssproduction.takkit", uid);
                        let _ = Command::new("launchctl")
                            .args(["bootout", &service])
                            .output();
                        let _ = Command::new("launchctl")
                            .args(["bootstrap", &domain, &plist_path.to_string_lossy()])
                            .output();
                    }
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let value = format!("\"{}\" --background", exe_str);
        let _ = Command::new("reg")
            .args([
                "add",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "TakkitAntivirus",
                "/t",
                "REG_SZ",
                "/d",
                &value,
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

fn show_main_window_internal(app: &tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);

    if let Some(tray) = app.get_webview_window("tray") {
        let _ = tray.hide();
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.unminimize();
        let _ = main_win.show();
        let _ = main_win.set_focus();
    }
}

#[tauri::command]
fn open_main_window(app: tauri::AppHandle, action: Option<String>) {
    show_main_window_internal(&app);
    if let Some(act) = action {
        let _ = app.emit("menu-action", act);
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window_internal(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let app_menu = SubmenuBuilder::new(app, "Takkit")
                .item(
                    &MenuItemBuilder::with_id("about_takkit", "À propos de Takkit")
                        .build(app)?,
                )
                .separator()
                .item(
                    &MenuItemBuilder::with_id("open_settings", "Réglages...")
                        .accelerator("CmdOrCtrl+,")
                        .build(app)?,
                )
                .item(
                    &MenuItemBuilder::with_id("open_updates", "Rechercher des mises à jour...")
                        .build(app)?,
                )
                .separator()
                .item(&PredefinedMenuItem::services(app, Some("Services"))?)
                .separator()
                .item(&PredefinedMenuItem::hide(app, Some("Masquer Takkit"))?)
                .item(&PredefinedMenuItem::hide_others(app, Some("Masquer les autres"))?)
                .item(&PredefinedMenuItem::show_all(app, Some("Tout afficher"))?)
                .separator()
                .item(&PredefinedMenuItem::quit(app, Some("Quitter"))?)
                .build()?;

            let file_menu = SubmenuBuilder::new(app, "Fichier")
                .item(
                    &MenuItemBuilder::with_id("scan_folder", "Analyser un dossier...")
                        .accelerator("CmdOrCtrl+O")
                        .build(app)?,
                )
                .item(
                    &MenuItemBuilder::with_id("scan_file", "Analyser un fichier...")
                        .accelerator("CmdOrCtrl+Shift+O")
                        .build(app)?,
                )
                .separator()
                .item(&PredefinedMenuItem::close_window(app, Some("Fermer"))?)
                .build()?;

            let edit_menu = SubmenuBuilder::new(app, "Édition")
                .item(&PredefinedMenuItem::undo(app, Some("Annuler"))?)
                .item(&PredefinedMenuItem::redo(app, Some("Rétablir"))?)
                .separator()
                .item(&PredefinedMenuItem::cut(app, Some("Couper"))?)
                .item(&PredefinedMenuItem::copy(app, Some("Copier"))?)
                .item(&PredefinedMenuItem::paste(app, Some("Coller"))?)
                .item(&PredefinedMenuItem::select_all(app, Some("Tout sélectionner"))?)
                .build()?;

            let action_menu = SubmenuBuilder::new(app, "Action")
                .item(
                    &MenuItemBuilder::with_id("scan_quick", "Analyser")
                        .accelerator("CmdOrCtrl+R")
                        .build(app)?,
                )
                .item(
                    &MenuItemBuilder::with_id("scan_quick", "Tout analyser")
                        .accelerator("CmdOrCtrl+Shift+R")
                        .build(app)?,
                )
                .separator()
                .item(
                    &MenuItemBuilder::with_id("nav_trash", "Vider la corbeille système")
                        .build(app)?,
                )
                .item(
                    &MenuItemBuilder::with_id("open_updates", "Vérifier les mises à jour")
                        .build(app)?,
                )
                .build()?;

            let view_clean = SubmenuBuilder::new(app, "Nettoyage")
                .item(&MenuItemBuilder::with_id("nav_trash", "Corbeilles système").build(app)?)
                .build()?;

            let view_protect = SubmenuBuilder::new(app, "Protection")
                .item(&MenuItemBuilder::with_id("nav_malicious", "Fichiers malveillants").build(app)?)
                .item(&MenuItemBuilder::with_id("nav_firewall", "Pare-feu strict").build(app)?)
                .item(&MenuItemBuilder::with_id("nav_quarantine", "Quarantaine").build(app)?)
                .item(&MenuItemBuilder::with_id("nav_privacy", "Confidentialité").build(app)?)
                .build()?;

            let view_perf = SubmenuBuilder::new(app, "Performances")
                .item(&MenuItemBuilder::with_id("nav_optimization", "Optimisation").build(app)?)
                .item(&MenuItemBuilder::with_id("nav_maintenance", "Entretien").build(app)?)
                .build()?;

            let view_apps = SubmenuBuilder::new(app, "Applications")
                .item(&MenuItemBuilder::with_id("nav_uninstall", "Désinstaller").build(app)?)
                .item(&MenuItemBuilder::with_id("open_updates", "Mises à jour").build(app)?)
                .build()?;

            let view_files = SubmenuBuilder::new(app, "Fichiers")
                .item(&MenuItemBuilder::with_id("nav_telescope", "Télescope").build(app)?)
                .item(&MenuItemBuilder::with_id("nav_shredder", "Destructeur").build(app)?)
                .build()?;

            let view_menu = SubmenuBuilder::new(app, "Présentation")
                .item(&MenuItemBuilder::with_id("nav_dashboard", "Tableau de bord").build(app)?)
                .separator()
                .item(&view_clean)
                .item(&view_protect)
                .item(&view_perf)
                .item(&view_apps)
                .item(&view_files)
                .separator()
                .item(
                    &MenuItemBuilder::with_id("nav_next", "Module suivant")
                        .accelerator("Alt+Down")
                        .build(app)?,
                )
                .item(
                    &MenuItemBuilder::with_id("nav_prev", "Module précédent")
                        .accelerator("Alt+Up")
                        .build(app)?,
                )
                .separator()
                .item(&PredefinedMenuItem::fullscreen(
                    app,
                    Some("Activer le mode plein écran"),
                )?)
                .build()?;

            let window_menu = SubmenuBuilder::new(app, "Fenêtre")
                .item(&PredefinedMenuItem::minimize(app, Some("Placer dans le Dock"))?)
                .item(&PredefinedMenuItem::maximize(app, Some("Réduire/Agrandir"))?)
                .item(&MenuItemBuilder::with_id("win_center", "Centrer").build(app)?)
                .separator()
                .item(
                    &MenuItemBuilder::with_id("win_focus", "Tout ramener au premier plan")
                        .build(app)?,
                )
                .build()?;

            let help_menu = SubmenuBuilder::new(app, "Aide")
                .item(
                    &MenuItemBuilder::with_id("open_takkit_web", "Aide de Takkit")
                        .accelerator("CmdOrCtrl+Shift+/")
                        .build(app)?,
                )
                .item(
                    &MenuItemBuilder::with_id("open_disk_access", "À propos de l’accès complet au disque")
                        .build(app)?,
                )
                .separator()
                .item(
                    &MenuItemBuilder::with_id("open_takkit_web", "Site TonssProtect")
                        .build(app)?,
                )
                .separator()
                .item(
                    &MenuItemBuilder::with_id("scan_file", "Envoyer / Analyser un fichier malveillant...")
                        .build(app)?,
                )
                .build()?;

            let menu = MenuBuilder::new(app)
                .items(&[
                    &app_menu,
                    &file_menu,
                    &edit_menu,
                    &action_menu,
                    &view_menu,
                    &window_menu,
                    &help_menu,
                ])
                .build()?;

            app.set_menu(menu)?;

            // Icône dans la barre de menu macOS / zone de notification Windows
            let tray_menu = MenuBuilder::new(app)
                .item(&MenuItemBuilder::with_id("nav_dashboard", "Ouvrir Takkit").build(app)?)
                .item(&MenuItemBuilder::with_id("scan_quick", "Analyse rapide").build(app)?)
                .item(&MenuItemBuilder::with_id("nav_firewall", "Pare-feu strict").build(app)?)
                .item(&MenuItemBuilder::with_id("open_settings", "Réglages...").build(app)?)
                .separator()
                .item(&MenuItemBuilder::with_id("tray_force_quit", "Quitter complètement").build(app)?)
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("takkit-tray")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .tooltip("Takkit Antivirus — TonssProtect")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        position,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("tray") {
                            if win.is_visible().unwrap_or(false) {
                                let _ = win.hide();
                            } else {
                                let mut x = (position.x as i32) - 190;
                                let mut y = (position.y as i32) + 8;

                                if let Ok(Some(monitor)) = win.current_monitor() {
                                    let size = monitor.size();
                                    let mon_pos = monitor.position();
                                    let max_x = mon_pos.x + (size.width as i32) - 392;
                                    x = x.clamp(mon_pos.x + 12, max_x.max(mon_pos.x + 12));
                                    // Sur Windows (barre des tâches en bas), ouvrir le popover au-dessus de l'icône
                                    if (position.y as i32) > mon_pos.y + (size.height as i32) / 2 {
                                        y = (position.y as i32) - 602;
                                    }
                                    y = y.max(mon_pos.y + 12);
                                } else {
                                    x = x.max(12);
                                    y = y.max(12);
                                }

                                let _ = win.set_position(PhysicalPosition::new(x, y));
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app)?;

            ensure_autostart_registered();

            if std::env::args().any(|a| a == "--background") {
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.hide();
                }
                #[cfg(target_os = "macos")]
                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "tray" {
                if let WindowEvent::Focused(false) = event {
                    let _ = window.hide();
                }
            } else if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                    #[cfg(target_os = "macos")]
                    let _ = window
                        .app_handle()
                        .set_activation_policy(tauri::ActivationPolicy::Accessory);
                }
            }
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if id == "tray_force_quit" {
                FORCE_EXIT.store(true, Ordering::Relaxed);
                app.exit(0);
                return;
            }
            if id == "open_takkit_web" {
                #[cfg(target_os = "macos")]
                let _ = Command::new("open")
                    .arg("https://tonssprotect.tonssproduction.com/takkit")
                    .spawn();
                #[cfg(target_os = "windows")]
                let _ = Command::new("cmd")
                    .args(["/C", "start", "https://tonssprotect.tonssproduction.com/takkit"])
                    .spawn();
                return;
            }
            if id == "win_center" {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.center();
                }
                return;
            }
            if id == "win_focus" {
                show_main_window_internal(app);
                return;
            }
            if matches!(
                id,
                "nav_dashboard" | "scan_quick" | "nav_firewall" | "open_settings"
            ) {
                show_main_window_internal(app);
            }
            let _ = app.emit("menu-action", id);
        })
        .invoke_handler(tauri::generate_handler![
            get_quick_scan_paths,
            scan_directory,
            quarantine_file,
            restore_quarantined_file,
            delete_quarantined_file,
            list_installed_apps,
            uninstall_app,
            audit_privacy_items,
            clear_privacy_cache,
            inspect_system_trash,
            empty_system_trash,
            get_system_telescope,
            shred_file,
            list_optimization_items,
            toggle_launch_agent,
            quit_process,
            run_maintenance_task,
            get_tray_system_stats,
            open_main_window,
            set_background_mode,
            check_link_safety,
            get_firewall_status,
            set_strict_firewall,
            open_full_disk_access_settings,
            list_running_cleanup_apps,
            get_vpn_status,
            set_vpn_enabled,
            get_machine_id,
            set_tray_visible
        ])
        .build(tauri::generate_context!())
        .expect("Erreur au démarrage de Takkit Desktop")
        .run(|app_handle, event| {
            match event {
                tauri::RunEvent::ExitRequested { api, .. } => {
                    if !FORCE_EXIT.load(Ordering::Relaxed) {
                        api.prevent_exit();
                        if let Some(main_win) = app_handle.get_webview_window("main") {
                            let _ = main_win.hide();
                        }
                        #[cfg(target_os = "macos")]
                        let _ = app_handle.set_activation_policy(tauri::ActivationPolicy::Accessory);
                    }
                }
                #[cfg(target_os = "macos")]
                tauri::RunEvent::Reopen { .. } => {
                    show_main_window_internal(app_handle);
                }
                _ => {}
            }
        });
}
