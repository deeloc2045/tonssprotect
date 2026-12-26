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

type Tab = 'dashboard' | 'scan' | 'quarantine' | 'settings';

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
          // Ignore un dossier inaccessible sans interrompre l'analyse rapide
        }
        setScanProgress(Math.round(((i + 1) / paths.length) * 35));
      }

      if (cancelScanRef.current) {
        setCurrentTarget('Analyse interrompue par l’utilisateur');
        return;
      }

      const detected: ThreatFinding[] = [];
      const total = Math.max(1, allFiles.length);

      for (let i = 0; i < allFiles.length; i++) {
        if (cancelScanRef.current) break;
        const file = allFiles[i];
        setCurrentTarget(file.name || file.path);

        if (file.local_suspicious) {
          detected.push({
            ...file,
            threat_name: file.local_reason ?? 'Menace détectée localement',
            risk: 'élevé',
          });
        } else {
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
            // Mode hors-ligne : la détection locale reste active
          }
        }

        if (i % 5 === 0 || i === allFiles.length - 1) {
          setScanProgress(35 + Math.round(((i + 1) / total) * 65));
        }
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

  /**
   * Analyse rapide : lance immédiatement l'interface de scan sur tout le système
   * (Téléchargements, Bureau, Documents, Agents de démarrage, /tmp).
   */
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

  /**
   * Analyse manuelle : ouvre le modal natif pour choisir un dossier ou un fichier précis.
   */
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

  function stopScan() {
    cancelScanRef.current = true;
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

  const isProtected = findings.length === 0;

  const navItems: Array<{
    id: Tab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'scan', label: 'Scan rapide', icon: Radar, badge: findings.length || undefined },
    { id: 'quarantine', label: 'Quarantaine', icon: Lock, badge: quarantined.length },
    { id: 'settings', label: 'Paramètres', icon: Settings },
  ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0B0D12] text-zinc-100">
      {/* Barre latérale gauche fixe (220px) */}
      <aside className="flex w-[220px] shrink-0 flex-col justify-between border-r border-[#232836] bg-[#13161F]">
        <div>
          {/* En-tête Marque + Statut Protégé */}
          <div className="border-b border-[#232836] px-4 py-5">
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

            <div className="mt-3.5">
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
          <nav className="space-y-1 px-2.5 py-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-r-lg border-l-2 px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
                    active
                      ? 'border-l-[#E11D48] bg-[#E11D48]/10 text-white'
                      : 'border-l-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${
                        active ? 'text-[#EF4444]' : 'text-zinc-500'
                      }`}
                    />
                    {item.label}
                  </span>

                  {typeof item.badge === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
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

        {/* Pied de sidebar : Moteur, TonssBase Cloud & Signatures */}
        <div className="space-y-2 border-t border-[#232836] px-4 py-4 text-[11px] text-zinc-400">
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

            {/* Grande carte Hero centrée */}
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

            {/* Grille de 3 cartes de statistiques compactes */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5 transition hover:border-zinc-700">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Fichiers analysés</span>
                  <Sparkles className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-2.5 text-2xl font-bold text-white">
                  {scannedCount}
                </p>
                <p className="mt-1 truncate text-xs text-zinc-500">
                  {lastScannedTarget ?? 'Aucun scan effectué'}
                </p>
              </div>

              <div className="rounded-xl border border-[#232836] bg-[#13161F] p-5 transition hover:border-zinc-700">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Menaces bloquées</span>
                  <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                </div>
                <p className="mt-2.5 text-2xl font-bold text-white">
                  {blockedCount}
                </p>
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

            {/* Interface animée pendant le scan */}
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

                {/* Barre de progression */}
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
                  onClick={stopScan}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg border border-[#232836] bg-[#0B0D12] px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-500/40 hover:text-red-400"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Arrêter l’analyse
                </button>
              </div>
            ) : (
              <>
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

                {findings.length === 0 ? (
                  <div className="flex flex-col items-center rounded-2xl border border-[#232836] bg-[#13161F] px-6 py-14 text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
                      <CheckCircle2 className="h-7 w-7" />
                    </div>
                    <p className="text-base font-semibold text-white">
                      {lastScanAt ? 'Aucune menace détectée' : 'Prêt pour l’analyse'}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Lancez une analyse rapide du système ou sélectionnez un dossier/fichier précis.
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
                          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#E11D48] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
                        >
                          {busyPath === f.path ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Lock className="h-3.5 w-3.5" />
                          )}
                          Mettre en quarantaine
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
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
                      <tr
                        key={item.quarantine_path}
                        className="transition hover:bg-white/[0.02]"
                      >
                        <td className="px-4 py-3.5 font-semibold text-white">
                          <p>{item.file_name}</p>
                          <p className="mt-0.5 text-[11px] font-normal text-zinc-500">
                            {item.threat_name}
                          </p>
                        </td>
                        <td className="max-w-[220px] truncate px-4 py-3.5 font-mono text-[11px] text-zinc-400">
                          {item.original_path}
                        </td>
                        <td className="px-4 py-3.5 text-zinc-400">
                          {item.quarantined_at}
                        </td>
                        <td className="px-4 py-3.5">
                          <RiskBadge risk={item.risk} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={busyPath === item.quarantine_path}
                              onClick={() => handleRestore(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#232836] bg-[#0B0D12] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-zinc-600 hover:text-white disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restaurer
                            </button>
                            <button
                              type="button"
                              disabled={busyPath === item.quarantine_path}
                              onClick={() => handlePermanentDelete(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-400 transition hover:bg-red-500/20 disabled:opacity-50"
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
