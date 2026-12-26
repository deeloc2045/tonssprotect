import { useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  ShieldCheck,
  ShieldAlert,
  FolderSearch,
  FileSearch,
  Lock,
  Settings,
  LayoutDashboard,
  Loader2,
  Search,
  RotateCcw,
  Trash2,
  Cloud,
  FileWarning,
  Clock,
  CheckCircle2,
  Sparkles,
  Radar,
  Square,
  PackageX,
  RefreshCw,
  Bug,
  EyeOff,
  Trash,
  Telescope,
  Flame,
} from 'lucide-react';

interface ScannedFile {
  path: string;
  name: string;
  size_bytes: number;
  sha256: string;
  local_suspicious: boolean;
  local_reason: string | null;
}

interface ThreatFinding extends ScannedFile {
  threat_name: string;
  risk: 'critique' | 'élevé' | 'moyen';
}

interface QuarantineRecord {
  original_path: string;
  quarantine_path: string;
  file_name: string;
  quarantined_at: string;
  risk: 'critique' | 'élevé' | 'moyen';
  threat_name: string;
}

interface InstalledApp {
  name: string;
  path: string;
  size_mb: number;
}

interface PrivacyItem {
  label: string;
  path: string;
  size_mb: number;
}

interface TrashInfo {
  item_count: number;
  size_mb: number;
}

interface TelescopeReport {
  launch_agents: string[];
  active_connections: string[];
  top_processes: string[];
}

type Tab =
  | 'dashboard'
  | 'scan'
  | 'malicious'
  | 'quarantine'
  | 'uninstall'
  | 'privacy'
  | 'trash'
  | 'telescope'
  | 'shredder'
  | 'updates'
  | 'settings';

const EICAR_TEST_HASH =
  '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';

function RiskBadge({ risk }: { risk: 'critique' | 'élevé' | 'moyen' }) {
  const styles =
    risk === 'critique'
      ? 'border-red-500/40 bg-red-500/15 text-red-400'
      : risk === 'élevé'
        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
        : 'border-yellow-500/30 bg-yellow-500/10 text-yellow-300';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${styles}`}
    >
      {risk}
    </span>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [apiUrl, setApiUrl] = useState('https://tonssprotect.tonssproduction.com');
  const [quarantineDir, setQuarantineDir] = useState('~/.takkit-quarantine');

  const [scanning, setScanning] = useState(false);
  const [scanMode, setScanMode] = useState<'rapide' | 'manuelle'>('rapide');
  const [scanProgress, setScanProgress] = useState(0);
  const [currentTarget, setCurrentTarget] = useState<string>('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedCount, setScannedCount] = useState(0);
  const [blockedCount, setBlockedCount] = useState(0);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);
  const [lastScannedTarget, setLastScannedTarget] = useState<string | null>(null);

  const [findings, setFindings] = useState<ThreatFinding[]>([]);
  const [quarantined, setQuarantined] = useState<QuarantineRecord[]>([]);
  const [quarantineQuery, setQuarantineQuery] = useState('');
  const [cloudStatus, setCloudStatus] = useState<'connected' | 'checking' | 'offline'>('checking');
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const cancelScanRef = useRef(false);

  // États des nouveaux modules
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [appQuery, setAppQuery] = useState('');
  const [loadingApps, setLoadingApps] = useState(false);

  const [privacyItems, setPrivacyItems] = useState<PrivacyItem[]>([]);
  const [privacyMessage, setPrivacyMessage] = useState<string | null>(null);

  const [trashInfo, setTrashInfo] = useState<TrashInfo>({ item_count: 0, size_mb: 0 });
  const [trashMessage, setTrashMessage] = useState<string | null>(null);

  const [telescope, setTelescope] = useState<TelescopeReport | null>(null);
  const [loadingTelescope, setLoadingTelescope] = useState(false);

  const [shredTarget, setShredTarget] = useState<string | null>(null);
  const [shredStatus, setShredStatus] = useState<string | null>(null);
  const [shredding, setShredding] = useState(false);

  const [lastUpdateCheck, setLastUpdateCheck] = useState<string>('Jamais vérifié');
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  async function checkCloudConnection(targetUrl = apiUrl) {
    setCloudStatus('checking');
    try {
      const res = await fetch(
        `${targetUrl.replace(/\/$/, '')}/api/takkit/check-hash?sha256=${EICAR_TEST_HASH}`,
        { method: 'GET' }
      );
      setCloudStatus(res.ok ? 'connected' : 'offline');
    } catch {
      setCloudStatus('offline');
    }
  }

  useEffect(() => {
    checkCloudConnection();
  }, []);

  // Chargement à la demande selon l'onglet actif
  useEffect(() => {
    if (tab === 'uninstall') loadApps();
    if (tab === 'privacy') loadPrivacy();
    if (tab === 'trash') loadTrash();
    if (tab === 'telescope') loadTelescope();
  }, [tab]);

  async function loadApps() {
    setLoadingApps(true);
    try {
      const list = await invoke<InstalledApp[]>('list_installed_apps');
      setApps(list);
    } finally {
      setLoadingApps(false);
    }
  }

  async function handleUninstallApp(app: InstalledApp) {
    if (!window.confirm(`Déplacer "${app.name}" vers la corbeille ?`)) return;
    setBusyPath(app.path);
    try {
      await invoke('uninstall_app', { appPath: app.path });
      setApps((prev) => prev.filter((a) => a.path !== app.path));
    } finally {
      setBusyPath(null);
    }
  }

  async function loadPrivacy() {
    setPrivacyMessage(null);
    const items = await invoke<PrivacyItem[]>('audit_privacy_items');
    setPrivacyItems(items);
  }

  async function handleClearPrivacy(item: PrivacyItem) {
    setBusyPath(item.path);
    try {
      const count = await invoke<number>('clear_privacy_cache', { targetPath: item.path });
      setPrivacyMessage(`${count} élément(s) nettoyé(s) dans ${item.label}.`);
      await loadPrivacy();
    } finally {
      setBusyPath(null);
    }
  }

  async function loadTrash() {
    setTrashMessage(null);
    const info = await invoke<TrashInfo>('inspect_system_trash');
    setTrashInfo(info);
  }

  async function handleEmptyTrash() {
    if (!window.confirm('Vider définitivement la corbeille système ?')) return;
    setBusyPath('trash');
    try {
      const count = await invoke<number>('empty_system_trash');
      setTrashMessage(`Corbeille vidée (${count} élément(s) supprimé(s)).`);
      await loadTrash();
    } finally {
      setBusyPath(null);
    }
  }

  async function loadTelescope() {
    setLoadingTelescope(true);
    try {
      const report = await invoke<TelescopeReport>('get_system_telescope');
      setTelescope(report);
    } finally {
      setLoadingTelescope(false);
    }
  }

  async function pickFileToShred() {
    setShredStatus(null);
    try {
      const selected = await open({ directory: false, multiple: false });
      if (typeof selected === 'string') {
        setShredTarget(selected);
      }
    } catch {
      setShredStatus('Impossible d’ouvrir le sélecteur de fichier.');
    }
  }

  async function handleShredFile() {
    if (!shredTarget) return;
    if (
      !window.confirm(
        `ATTENTION : "${shredTarget}" sera écrasé en 3 passes et détruit définitivement. Continuer ?`
      )
    ) {
      return;
    }
    setShredding(true);
    setShredStatus(null);
    try {
      const destroyed = await invoke<string>('shred_file', { filePath: shredTarget });
      setShredStatus(`Fichier détruit de façon irréversible : ${destroyed}`);
      setShredTarget(null);
    } catch (err) {
      setShredStatus(typeof err === 'string' ? err : 'Échec de la destruction.');
    } finally {
      setShredding(false);
    }
  }

  async function handleCheckUpdates() {
    setCheckingUpdates(true);
    await checkCloudConnection();
    setLastUpdateCheck(
      new Date().toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
    setCheckingUpdates(false);
  }

  async function analyzeFiles(paths: string[], mode: 'rapide' | 'manuelle', label: string) {
    cancelScanRef.current = false;
    setScanError(null);
    setScanMode(mode);
    setScanning(true);
    setScanProgress(5);
    setScannedCount(0);
    setFindings([]);
    setLastScannedTarget(label);
    setTab('scan');

    try {
      const allFiles: ScannedFile[] = [];
      for (let i = 0; i < paths.length; i++) {
        if (cancelScanRef.current) break;
        const zonePath = paths[i];
        setCurrentTarget(`Exploration : ${zonePath}`);
        try {
          const zoneFiles = await invoke<ScannedFile[]>('scan_directory', {
            dirPath: zonePath,
          });
          allFiles.push(...zoneFiles);
          setScannedCount(allFiles.length);
        } catch {
          // Ignore un dossier inaccessible
        }
        setScanProgress(Math.round(((i + 1) / paths.length) * 35));
      }

      if (cancelScanRef.current) {
        setCurrentTarget('Analyse interrompue par l’utilisateur');
        return;
      }

      const detected: ThreatFinding[] = [];
      const cloudCandidates: ScannedFile[] = [];
      const RISKY_EXT = new Set([
        'exe', 'dmg', 'pkg', 'sh', 'command', 'apk', 'jar', 'py', 'php', 'js', 'ts', 'zip', 'rar', 'pdf', 'docm', 'xlsm', 'txt',
      ]);

      for (const file of allFiles) {
        if (file.local_suspicious) {
          detected.push({
            ...file,
            threat_name: file.local_reason ?? 'Menace détectée localement',
            risk: 'élevé',
          });
        } else {
          const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
          if (RISKY_EXT.has(ext) || !file.name.includes('.')) {
            cloudCandidates.push(file);
          }
        }
      }

      const BATCH_SIZE = 15;
      const total = Math.max(1, cloudCandidates.length);
      for (let i = 0; i < cloudCandidates.length; i += BATCH_SIZE) {
        if (cancelScanRef.current) break;
        const batch = cloudCandidates.slice(i, i + BATCH_SIZE);
        setCurrentTarget(batch[0]?.name || 'Vérification cloud...');

        await Promise.all(
          batch.map(async (file) => {
            try {
              const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/takkit/check-hash`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sha256: file.sha256 }),
              });
              if (res.ok) {
                const data = await res.json();
                if (data.status === 'malicious') {
                  detected.push({
                    ...file,
                    threat_name: data.threat_name ?? 'Malware connu (TonssBase)',
                    risk: data.severity === 'critical' ? 'critique' : 'élevé',
                  });
                }
              }
            } catch {
              // Mode hors-ligne
            }
          })
        );

        const done = Math.min(i + BATCH_SIZE, total);
        setScanProgress(35 + Math.round((done / total) * 65));
      }

      setFindings(detected);
      setScanProgress(100);
      setCurrentTarget('Analyse terminée');
      setLastScanAt(
        new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    } catch (err) {
      setScanError(
        typeof err === 'string' ? err : 'Impossible d’analyser la cible sélectionnée.'
      );
    } finally {
      setScanning(false);
    }
  }

  async function runQuickSystemScan() {
    try {
      const paths = await invoke<string[]>('get_quick_scan_paths');
      if (paths.length === 0) {
        setScanError('Aucun dossier système accessible pour l’analyse rapide.');
        setTab('scan');
        return;
      }
      await analyzeFiles(paths, 'rapide', 'Système complet (zones critiques)');
    } catch (err) {
      setScanError(
        typeof err === 'string' ? err : 'Impossible de démarrer l’analyse rapide.'
      );
      setTab('scan');
    }
  }

  async function runManualScan(pickDirectory: boolean) {
    setScanError(null);
    let selected: string | string[] | null = null;
    try {
      selected = await open({
        directory: pickDirectory,
        multiple: false,
      });
    } catch (err) {
      setScanError(
        `Impossible d’ouvrir le sélecteur : ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      setTab('scan');
      return;
    }
    if (!selected || typeof selected !== 'string') return;
    await analyzeFiles([selected], 'manuelle', selected);
  }

  async function handleQuarantine(item: ThreatFinding) {
    setBusyPath(item.path);
    try {
      const result = await invoke<{
        original_path: string;
        quarantine_path: string;
        file_name: string;
      }>('quarantine_file', {
        filePath: item.path,
        quarantineDir,
      });

      const record: QuarantineRecord = {
        ...result,
        quarantined_at: new Date().toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        risk: item.risk,
        threat_name: item.threat_name,
      };

      setQuarantined((prev) => [record, ...prev]);
      setBlockedCount((c) => c + 1);
      setFindings((prev) => prev.filter((f) => f.path !== item.path));
    } finally {
      setBusyPath(null);
    }
  }

  async function handleRestore(record: QuarantineRecord) {
    setBusyPath(record.quarantine_path);
    try {
      await invoke('restore_quarantined_file', {
        quarantinePath: record.quarantine_path,
        originalPath: record.original_path,
      });
      setQuarantined((prev) =>
        prev.filter((q) => q.quarantine_path !== record.quarantine_path)
      );
    } finally {
      setBusyPath(null);
    }
  }

  async function handlePermanentDelete(record: QuarantineRecord) {
    setBusyPath(record.quarantine_path);
    try {
      await invoke('delete_quarantined_file', {
        quarantinePath: record.quarantine_path,
      });
      setQuarantined((prev) =>
        prev.filter((q) => q.quarantine_path !== record.quarantine_path)
      );
    } finally {
      setBusyPath(null);
    }
  }

  const filteredQuarantine = useMemo(() => {
    const q = quarantineQuery.trim().toLowerCase();
    if (!q) return quarantined;
    return quarantined.filter(
      (item) =>
        item.file_name.toLowerCase().includes(q) ||
        item.original_path.toLowerCase().includes(q) ||
        item.threat_name.toLowerCase().includes(q)
    );
  }, [quarantined, quarantineQuery]);

  const filteredApps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter((a) => a.name.toLowerCase().includes(q));
  }, [apps, appQuery]);

  const isProtected = findings.length === 0;

  const navItems: Array<{
    id: Tab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'scan', label: 'Scan rapide', icon: Radar },
    { id: 'malicious', label: 'Fichiers malveillants', icon: Bug, badge: findings.length },
    { id: 'quarantine', label: 'Quarantaine', icon: Lock, badge: quarantined.length },
    { id: 'uninstall', label: 'Désinstaller', icon: PackageX },
    { id: 'privacy', label: 'Confidentialité', icon: EyeOff },
    { id: 'trash', label: 'Corbeilles système', icon: Trash },
    { id: 'telescope', label: 'Télescope', icon: Telescope },
    { id: 'shredder', label: 'Destructeur', icon: Flame },
    { id: 'updates', label: 'Mises à jour', icon: RefreshCw },
    { id: 'settings', label: 'Paramètres', icon: Settings },
  ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0B0D12] text-zinc-100">
      {/* Barre latérale gauche fixe (220px) */}
      <aside className="flex w-[220px] shrink-0 flex-col justify-between border-r border-[#232836] bg-[#13161F]">
        <div className="flex min-h-0 flex-1 flex-col">
          {/* En-tête Marque + Statut Protégé */}
          <div className="border-b border-[#232836] px-4 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/15 text-[#EF4444]">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-wide text-white">Takkit</p>
                <p className="text-[11px] font-medium text-zinc-400">
                  TonssProtect Engine
                </p>
              </div>
            </div>

            <div className="mt-3">
              {isProtected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981] shadow-[0_0_12px_rgba(16,185,129,0.2)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  Protégé
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                  {findings.length} alerte(s)
                </span>
              )}
            </div>
          </div>

          {/* Navigation verticale */}
          <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-r-lg border-l-2 px-3 py-2 text-[12.5px] font-medium transition-all duration-150 ${
                    active
                      ? 'border-l-[#E11D48] bg-[#E11D48]/10 text-white'
                      : 'border-l-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#EF4444]' : 'text-zinc-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {typeof item.badge === 'number' && (
                    <span
                      className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.badge > 0
                          ? 'bg-[#E11D48]/20 text-[#EF4444]'
                          : 'bg-[#232836] text-zinc-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Pied de sidebar */}
        <div className="space-y-1.5 border-t border-[#232836] px-4 py-3 text-[11px] text-zinc-400">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Moteur</span>
            <span className="font-mono text-zinc-300">v1.0.0</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-zinc-500">
              <Cloud className="h-3 w-3" />
              TonssBase
            </span>
            <span
              className={`font-medium ${
                cloudStatus === 'connected'
                  ? 'text-[#10B981]'
                  : cloudStatus === 'checking'
                    ? 'text-amber-400'
                    : 'text-zinc-500'
              }`}
            >
              {cloudStatus === 'connected'
                ? 'Connecté'
                : cloudStatus === 'checking'
                  ? 'Synchro...'
                  : 'Hors ligne'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Signatures</span>
            <span className="text-zinc-300">À jour</span>
          </div>
        </div>
      </aside>

      {/* Zone principale droite */}
      <main className="flex-1 overflow-y-auto bg-[#0B0D12] p-8">
        {/* VUE : TABLEAU DE BORD */}
        {tab === 'dashboard' && (
          <div key="dashboard" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Tableau de bord
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Surveillance en temps réel et protection anti-malware macOS
              </p>
            </div>

            <div className="flex flex-col items-center rounded-2xl border border-[#232836] bg-[#13161F] px-8 py-12 text-center shadow-xl">
              <div
                className={`mb-6 flex h-24 w-24 items-center justify-center rounded-full border ${
                  isProtected
                    ? 'shield-glow-safe border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                    : 'shield-glow-alert border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]'
                }`}
              >
                {isProtected ? (
                  <ShieldCheck className="h-12 w-12" />
                ) : (
                  <ShieldAlert className="h-12 w-12" />
                )}
              </div>

              <h2 className="text-2xl font-bold text-white">
                {isProtected
                  ? 'Votre Mac est protégé'
                  : `${findings.length} menace(s) détectée(s)`}
              </h2>
              <p className="mt-2 max-w-md text-sm text-zinc-400">
                {isProtected
                  ? 'Aucune menace active détectée. Les signatures TonssProtect Cloud et le moteur heuristique local sont opérationnels.'
                  : 'Des fichiers suspects ont été identifiés lors du dernier scan. Mettez-les en quarantaine immédiatement.'}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={runQuickSystemScan}
                  disabled={scanning}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#E11D48] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(225,29,72,0.35)] transition-all duration-150 hover:bg-[#EF4444] hover:shadow-[0_0_32px_rgba(239,68,68,0.5)] active:scale-[0.99] disabled:opacity-60"
                >
                  {scanning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Radar className="h-4 w-4" />
                  )}
                  Lancer une analyse rapide
                </button>

                <button
                  type="button"
                  onClick={() => runManualScan(true)}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#0B0D12] px-5 py-3.5 text-sm font-semibold text-zinc-200 transition hover:border-zinc-600 hover:text-white disabled:opacity-60"
                >
                  <FolderSearch className="h-4 w-4 text-zinc-400" />
                  Analyse manuelle
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5 transition hover:border-zinc-700">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Fichiers analysés</span>
                  <Sparkles className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-2.5 text-2xl font-bold text-white">{scannedCount}</p>
                <p className="mt-1 truncate text-xs text-zinc-500">
                  {lastScannedTarget ?? 'Aucun scan effectué'}
                </p>
              </div>

              <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5 transition hover:border-zinc-700">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Menaces bloquées</span>
                  <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                </div>
                <p className="mt-2.5 text-2xl font-bold text-white">{blockedCount}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {quarantined.length} actuellement isolée(s)
                </p>
              </div>

              <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5 transition hover:border-zinc-700">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Dernier scan</span>
                  <Clock className="h-4 w-4 text-[#10B981]" />
                </div>
                <p className="mt-2.5 text-2xl font-bold text-white">
                  {lastScanAt ?? '—'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {lastScanAt ? 'Analyse terminée' : 'En attente de premier scan'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* VUE : SCAN RAPIDE & MANUEL */}
        {tab === 'scan' && (
          <div key="scan" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Centre d’analyse
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Analyse rapide du système ou analyse manuelle d’un dossier / fichier spécifique
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={runQuickSystemScan}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
                >
                  <Radar className="h-4 w-4" />
                  Analyse rapide
                </button>
                <button
                  type="button"
                  onClick={() => runManualScan(true)}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#13161F] px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-600 hover:text-white disabled:opacity-50"
                >
                  <FolderSearch className="h-4 w-4 text-zinc-400" />
                  Dossier
                </button>
                <button
                  type="button"
                  onClick={() => runManualScan(false)}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#13161F] px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-600 hover:text-white disabled:opacity-50"
                >
                  <FileSearch className="h-4 w-4 text-zinc-400" />
                  Fichier
                </button>
              </div>
            </div>

            {scanError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300">
                {scanError}
              </div>
            )}

            {scanning ? (
              <div className="flex flex-col items-center rounded-2xl border border-[#E11D48]/35 bg-[#13161F] px-8 py-12 text-center">
                <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                  <div className="absolute inset-0 animate-spin rounded-full border-2 border-[#232836] border-t-[#EF4444]" />
                  <Radar className="h-10 w-10 text-[#EF4444]" />
                </div>

                <h2 className="text-lg font-bold text-white">
                  {scanMode === 'rapide'
                    ? 'Analyse rapide du système en cours...'
                    : 'Analyse manuelle en cours...'}
                </h2>
                <p className="mt-1 max-w-md truncate font-mono text-xs text-zinc-400">
                  {currentTarget || 'Préparation du moteur...'}
                </p>

                <div className="mt-6 w-full max-w-md">
                  <div className="mb-2 flex justify-between font-mono text-xs text-zinc-400">
                    <span>{scannedCount} fichier(s) scanné(s)</span>
                    <span className="text-white">{scanProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B0D12]">
                    <div
                      style={{ width: `${scanProgress}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-[#EF4444] transition-all duration-200"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    cancelScanRef.current = true;
                  }}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg border border-[#232836] bg-[#0B0D12] px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-500/40 hover:text-red-400"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Arrêter l’analyse
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
                  <span>
                    Dernière cible :{' '}
                    <strong className="font-mono text-zinc-200">
                      {lastScannedTarget ?? 'Aucune'}
                    </strong>
                  </span>
                  <span>
                    <strong className="text-white">{scannedCount}</strong> fichier(s) analysé(s) ·{' '}
                    <strong className={findings.length > 0 ? 'text-[#EF4444]' : 'text-[#10B981]'}>
                      {findings.length} menace(s)
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {!scanning && findings.length === 0 && (
              <div className="flex flex-col items-center rounded-2xl border border-[#232836] bg-[#13161F] px-6 py-14 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <p className="text-base font-semibold text-white">
                  {lastScanAt ? 'Aucune menace détectée' : 'Prêt pour l’analyse'}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Lancez une analyse rapide ou sélectionnez un dossier / fichier précis.
                </p>
              </div>
            )}
          </div>
        )}

        {/* VUE : FICHIERS MALVEILLANTS */}
        {tab === 'malicious' && (
          <div key="malicious" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Fichiers malveillants
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Menaces actives identifiées par signatures SHA-256 et heuristique
                </p>
              </div>
              {findings.length > 0 && (
                <button
                  type="button"
                  onClick={() => findings.forEach((f) => handleQuarantine(f))}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444]"
                >
                  <Lock className="h-4 w-4" />
                  Tout mettre en quarantaine
                </button>
              )}
            </div>

            {findings.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-[#232836] bg-[#13161F] px-6 py-16 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]">
                  <ShieldCheck className="h-8 w-8" />
                </div>
                <p className="text-base font-semibold text-white">
                  Aucun fichier malveillant actif
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Votre système est sain. Les menaces détectées lors d’un scan apparaîtront ici.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {findings.map((f) => (
                  <div
                    key={f.path}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[#EF4444]/40 bg-[#13161F] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <FileWarning className="h-4 w-4 shrink-0 text-[#EF4444]" />
                        <p className="truncate text-sm font-bold text-white">
                          {f.threat_name}
                        </p>
                        <RiskBadge risk={f.risk} />
                      </div>
                      <p className="truncate text-xs text-zinc-400">{f.path}</p>
                      <p className="truncate font-mono text-[11px] text-zinc-500">
                        SHA-256 : {f.sha256}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyPath === f.path}
                      onClick={() => handleQuarantine(f)}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#E11D48] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#EF4444]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Mettre en quarantaine
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VUE : QUARANTAINE LOCALE */}
        {tab === 'quarantine' && (
          <div key="quarantine" className="tab-enter mx-auto max-w-5xl space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Quarantaine locale
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Espace isolé contenant les fichiers neutralisés sans droits d’exécution
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={quarantineQuery}
                  onChange={(e) => setQuarantineQuery(e.target.value)}
                  placeholder="Filtrer un fichier..."
                  className="w-full rounded-xl border border-[#232836] bg-[#13161F] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none transition focus:border-[#E11D48]/60"
                />
              </div>
            </div>

            {filteredQuarantine.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#232836] bg-[#13161F] px-6 py-16 text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981] shadow-[0_0_24px_rgba(16,185,129,0.2)]">
                  <Lock className="h-7 w-7" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  Aucun fichier en quarantaine
                </h2>
                <p className="mt-1.5 max-w-sm text-xs text-zinc-400">
                  Les fichiers suspects isolés par Takkit apparaîtront ici
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#232836] bg-[#13161F]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#232836] bg-[#0B0D12]/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="px-4 py-3.5">Fichier</th>
                      <th className="px-4 py-3.5">Chemin d’origine</th>
                      <th className="px-4 py-3.5">Date d’isolement</th>
                      <th className="px-4 py-3.5">Risque</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232836]">
                    {filteredQuarantine.map((item) => (
                      <tr key={item.quarantine_path} className="transition hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5 font-semibold text-white">
                          <p>{item.file_name}</p>
                          <p className="mt-0.5 text-[11px] font-normal text-zinc-500">
                            {item.threat_name}
                          </p>
                        </td>
                        <td className="max-w-[220px] truncate px-4 py-3.5 font-mono text-[11px] text-zinc-400">
                          {item.original_path}
                        </td>
                        <td className="px-4 py-3.5 text-zinc-400">{item.quarantined_at}</td>
                        <td className="px-4 py-3.5">
                          <RiskBadge risk={item.risk} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={busyPath === item.quarantine_path}
                              onClick={() => handleRestore(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#232836] bg-[#0B0D12] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-zinc-600 hover:text-white"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restaurer
                            </button>
                            <button
                              type="button"
                              disabled={busyPath === item.quarantine_path}
                              onClick={() => handlePermanentDelete(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-400 transition hover:bg-red-500/20"
                            >
                              <Trash2 className="h-3 w-3" />
                              Supprimer définitivement
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* VUE : DÉSINSTALLER */}
        {tab === 'uninstall' && (
          <div key="uninstall" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Désinstaller des applications
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Supprimez proprement les applications macOS inutiles ou suspectes
                </p>
              </div>
              <input
                type="text"
                value={appQuery}
                onChange={(e) => setAppQuery(e.target.value)}
                placeholder="Rechercher une app..."
                className="w-60 rounded-xl border border-[#232836] bg-[#13161F] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#E11D48]/60"
              />
            </div>

            {loadingApps ? (
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Chargement des applications...
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredApps.map((app) => (
                  <div
                    key={app.path}
                    className="flex items-center justify-between rounded-xl border border-[#232836] bg-[#13161F] p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{app.name}</p>
                      <p className="font-mono text-[11px] text-zinc-500">{app.size_mb} Mo</p>
                    </div>
                    <button
                      type="button"
                      disabled={busyPath === app.path}
                      onClick={() => handleUninstallApp(app)}
                      className="ml-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition hover:bg-red-500/20"
                    >
                      Désinstaller
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VUE : CONFIDENTIALITÉ */}
        {tab === 'privacy' && (
          <div key="privacy" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Confidentialité
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Nettoyez les caches, journaux et traces temporaires sur votre Mac
              </p>
            </div>

            {privacyMessage && (
              <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-3.5 text-xs text-[#10B981]">
                {privacyMessage}
              </div>
            )}

            <div className="space-y-3">
              {privacyItems.map((item) => (
                <div
                  key={item.path}
                  className="flex items-center justify-between rounded-xl border border-[#232836] bg-[#13161F] p-5"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{item.label}</p>
                    <p className="font-mono text-xs text-zinc-500">
                      {item.path} · {item.size_mb} Mo
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyPath === item.path}
                    onClick={() => handleClearPrivacy(item)}
                    className="rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#EF4444]"
                  >
                    Nettoyer
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VUE : CORBEILLES SYSTÈME */}
        {tab === 'trash' && (
          <div key="trash" className="tab-enter mx-auto max-w-3xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Corbeilles système
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Libérez de l’espace disque et supprimez définitivement les fichiers jetés
              </p>
            </div>

            {trashMessage && (
              <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-3.5 text-xs text-[#10B981]">
                {trashMessage}
              </div>
            )}

            <div className="flex flex-col items-center rounded-2xl border border-[#232836] bg-[#13161F] p-10 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#232836] bg-[#0B0D12] text-zinc-300">
                <Trash className="h-7 w-7" />
              </div>
              <p className="text-xl font-bold text-white">
                {trashInfo.item_count} élément(s) · {trashInfo.size_mb} Mo
              </p>
              <p className="mt-1 text-xs text-zinc-400">Contenu actuel dans ~/.Trash</p>
              <button
                type="button"
                disabled={busyPath === 'trash' || trashInfo.item_count === 0}
                onClick={handleEmptyTrash}
                className="mt-6 rounded-xl bg-[#E11D48] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
              >
                Vider la corbeille système
              </button>
            </div>
          </div>
        )}

        {/* VUE : TÉLESCOPE */}
        {tab === 'telescope' && (
          <div key="telescope" className="tab-enter mx-auto max-w-5xl space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Télescope Système
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Inspection en direct des ports réseau ouverts, LaunchAgents et processus actifs
                </p>
              </div>
              <button
                type="button"
                onClick={loadTelescope}
                disabled={loadingTelescope}
                className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#13161F] px-4 py-2 text-xs font-semibold text-white hover:border-zinc-600"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingTelescope ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>

            {telescope && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5">
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Ports TCP en écoute ({telescope.active_connections.length})
                  </h2>
                  <pre className="max-h-44 overflow-auto font-mono text-[11px] text-zinc-300">
                    {telescope.active_connections.join('\n') || 'Aucun port en écoute détecté.'}
                  </pre>
                </div>

                <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5">
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#10B981]">
                    Agents de démarrage (LaunchAgents : {telescope.launch_agents.length})
                  </h2>
                  <pre className="max-h-40 overflow-auto font-mono text-[11px] text-zinc-300">
                    {telescope.launch_agents.join('\n') || 'Aucun LaunchAgent tiers détecté.'}
                  </pre>
                </div>

                <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5">
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Top Processus (CPU / RAM)
                  </h2>
                  <pre className="max-h-44 overflow-auto font-mono text-[11px] text-zinc-300">
                    {telescope.top_processes.join('\n')}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VUE : DESTRUCTEUR */}
        {tab === 'shredder' && (
          <div key="shredder" className="tab-enter mx-auto max-w-3xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Destructeur de fichiers
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Effacement irréversible en 3 passes (données impossibles à récupérer)
              </p>
            </div>

            <div className="rounded-2xl border border-[#232836] bg-[#13161F] p-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]">
                <Flame className="h-8 w-8" />
              </div>
              <p className="text-sm font-medium text-zinc-200">
                {shredTarget ? `Cible : ${shredTarget}` : 'Aucun fichier sélectionné'}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={pickFileToShred}
                  className="rounded-xl border border-[#232836] bg-[#0B0D12] px-5 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600"
                >
                  Choisir un fichier
                </button>
                <button
                  type="button"
                  disabled={!shredTarget || shredding}
                  onClick={handleShredFile}
                  className="rounded-xl bg-[#E11D48] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
                >
                  {shredding ? 'Destruction...' : 'Détruire définitivement'}
                </button>
              </div>

              {shredStatus && (
                <p className="mt-5 font-mono text-xs text-amber-300">{shredStatus}</p>
              )}
            </div>
          </div>
        )}

        {/* VUE : MISES À JOUR */}
        {tab === 'updates' && (
          <div key="updates" className="tab-enter mx-auto max-w-2xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Mises à jour
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Moteur Takkit et base de signatures TonssBase Cloud
              </p>
            </div>

            <div className="space-y-4 rounded-2xl border border-[#232836] bg-[#13161F] p-6">
              <div className="flex items-center justify-between border-b border-[#232836] pb-4 text-sm">
                <span className="text-zinc-400">Version du moteur</span>
                <span className="font-mono font-semibold text-white">Takkit v1.0.0</span>
              </div>
              <div className="flex items-center justify-between border-b border-[#232836] pb-4 text-sm">
                <span className="text-zinc-400">Base TonssProtect Cloud</span>
                <span
                  className={
                    cloudStatus === 'connected' ? 'text-[#10B981]' : 'text-zinc-400'
                  }
                >
                  {cloudStatus === 'connected' ? 'Synchronisée' : 'Hors ligne'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-zinc-400">Dernière vérification</span>
                <span className="font-mono text-zinc-200">{lastUpdateCheck}</span>
              </div>

              <button
                type="button"
                onClick={handleCheckUpdates}
                disabled={checkingUpdates}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#E11D48] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${checkingUpdates ? 'animate-spin' : ''}`}
                />
                Vérifier les mises à jour
              </button>
            </div>
          </div>
        )}

        {/* VUE : PARAMÈTRES */}
        {tab === 'settings' && (
          <div key="settings" className="tab-enter mx-auto max-w-2xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Paramètres
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Configuration du moteur Takkit et connexion à TonssProtect Cloud
              </p>
            </div>

            <div className="space-y-5 rounded-2xl border border-[#232836] bg-[#13161F] p-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  URL API TonssProtect
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    className="flex-1 rounded-xl border border-[#232836] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#E11D48]/60"
                  />
                  <button
                    type="button"
                    onClick={() => checkCloudConnection(apiUrl)}
                    className="rounded-xl border border-[#232836] bg-[#0B0D12] px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-600 hover:text-white"
                  >
                    Tester
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  Dossier de quarantaine local
                </label>
                <input
                  type="text"
                  value={quarantineDir}
                  onChange={(e) => setQuarantineDir(e.target.value)}
                  className="w-full rounded-xl border border-[#232836] bg-[#0B0D12] px-3.5 py-2.5 font-mono text-sm text-white outline-none transition focus:border-[#E11D48]/60"
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
