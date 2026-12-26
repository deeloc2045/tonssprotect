#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

const EICAR_SIGNATURE: &str =
    "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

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

fn expand_tilde(input: &str) -> PathBuf {
    if let Some(rest) = input.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join(rest);
        }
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
    let candidates = [
        "~/Downloads",
        "~/Desktop",
        "~/Documents",
        "~/Library/LaunchAgents",
        "/tmp",
    ];
    candidates
        .iter()
        .map(|p| expand_tilde(p))
        .filter(|p| p.exists())
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

#[tauri::command]
fn scan_directory(dir_path: String) -> Result<Vec<ScannedFile>, String> {
    let root = expand_tilde(&dir_path);
    if !root.exists() {
        return Err("Le chemin sélectionné n'existe pas.".to_string());
    }

    let mut results = Vec::new();
    if root.is_file() {
        let meta = fs::metadata(&root).map_err(|e| e.to_string())?;
        if meta.len() <= 50 * 1024 * 1024 {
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
        .max_depth(4)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if meta.len() > 50 * 1024 * 1024 {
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_quick_scan_paths,
            scan_directory,
            quarantine_file,
            restore_quarantined_file,
            delete_quarantined_file
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au démarrage de Takkit Desktop");
}
