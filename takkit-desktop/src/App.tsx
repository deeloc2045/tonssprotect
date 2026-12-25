import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  ShieldCheck,
  ShieldAlert,
  FolderSearch,
  Lock,
  Settings,
  LayoutDashboard,
  Loader2,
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
}

interface QuarantineRecord {
  original_path: string;
  quarantine_path: string;
  file_name: string;
}

type Tab = 'dashboard' | 'scan' | 'quarantine' | 'settings';

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [apiUrl, setApiUrl] = useState('https://tonssprotect.tonssproduction.com');
  const [quarantineDir, setQuarantineDir] = useState('~/.takkit-quarantine');
  const [scanning, setScanning] = useState(false);
  const [scannedCount, setScannedCount] = useState(0);
  const [findings, setFindings] = useState<ThreatFinding[]>([]);
  const [quarantined, setQuarantined] = useState<QuarantineRecord[]>([]);

  async function runQuickScan() {
    const selected = await open({ directory: true, multiple: false });
    if (!selected || typeof selected !== 'string') return;

    setScanning(true);
    setFindings([]);
    setTab('scan');

    try {
      const files = await invoke<ScannedFile[]>('scan_directory', {
        dirPath: selected,
      });
      setScannedCount(files.length);

      const detected: ThreatFinding[] = [];
      for (const file of files) {
        if (file.local_suspicious) {
          detected.push({
            ...file,
            threat_name: file.local_reason ?? 'Menace locale détectée',
          });
          continue;
        }

        // Vérification en ligne via l'API TonssProtect
        try {
          const res = await fetch(`${apiUrl}/api/takkit/check-hash`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sha256: file.sha256 }),
          });
          const data = await res.json();
          if (data.status === 'malicious') {
            detected.push({
              ...file,
              threat_name: data.threat_name ?? 'Malware connu (TonssProtect)',
            });
          }
        } catch {
          // Mode hors-ligne : les détections locales restent actives
        }
      }

      setFindings(detected);
    } finally {
      setScanning(false);
    }
  }

  async function handleQuarantine(item: ThreatFinding) {
    const record = await invoke<QuarantineRecord>('quarantine_file', {
      filePath: item.path,
      quarantineDir,
    });
    setQuarantined((prev) => [record, ...prev]);
    setFindings((prev) => prev.filter((f) => f.path !== item.path));
  }

  return (
    <div className="flex h-screen bg-[#07080a] text-zinc-100">
      {/* Sidebar */}
      <aside className="w-56 border-r border-[#232834] bg-[#0b0d12] p-4">
        <div className="mb-6 flex items-center gap-2.5">
          <ShieldAlert className="h-6 w-6 text-red-500" />
          <div>
            <p className="text-sm font-bold text-white uppercase">Takkit</p>
            <p className="text-[10px] text-amber-400">TonssProtect Engine</p>
          </div>
        </div>

        <nav className="space-y-1.5 text-sm">
          {[
            { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
            { id: 'scan', label: 'Scan rapide', icon: FolderSearch },
            { id: 'quarantine', label: 'Quarantaine', icon: Lock },
            { id: 'settings', label: 'Paramètres', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition ${
                  tab === item.id
                    ? 'bg-red-500/15 text-white border border-red-500/30'
                    : 'text-zinc-400 hover:bg-[#161a24]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Contenu */}
      <main className="flex-1 overflow-y-auto p-7">
        {tab === 'dashboard' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-bold text-white">Tableau de bord Takkit</h1>
            <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-8 w-8 text-emerald-400" />
                  <div>
                    <p className="text-base font-bold text-white">Protection active</p>
                    <p className="text-xs text-zinc-400">
                      Connecté à {apiUrl}
                    </p>
                  </div>
                </div>
                <button
                  onClick={runQuickScan}
                  className="rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Scanner un dossier
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'scan' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold text-white">Scan rapide</h1>
              <button
                onClick={runQuickScan}
                disabled={scanning}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {scanning && <Loader2 className="h-4 w-4 animate-spin" />}
                {scanning ? 'Analyse en cours...' : 'Choisir un dossier à scanner'}
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Fichiers analysés : {scannedCount} · Menaces détectées : {findings.length}
            </p>

            <div className="space-y-3">
              {findings.map((f) => (
                <div
                  key={f.path}
                  className="flex items-center justify-between rounded-xl border border-red-500/40 bg-[#141720] p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-red-400">{f.threat_name}</p>
                    <p className="text-xs text-zinc-300">{f.path}</p>
                    <p className="font-mono text-[10px] text-zinc-500">SHA-256: {f.sha256}</p>
                  </div>
                  <button
                    onClick={() => handleQuarantine(f)}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
                  >
                    Mettre en quarantaine
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'quarantine' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-white">Quarantaine locale</h1>
            {quarantined.length === 0 ? (
              <p className="text-xs text-zinc-500">Aucun fichier en quarantaine.</p>
            ) : (
              quarantined.map((q) => (
                <div
                  key={q.quarantine_path}
                  className="rounded-lg border border-[#232834] bg-[#0f1116] p-4 text-xs"
                >
                  <p className="font-bold text-white">{q.file_name}</p>
                  <p className="text-zinc-500">Origine : {q.original_path}</p>
                  <p className="font-mono text-amber-400">Isolé : {q.quarantine_path}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="max-w-lg space-y-4">
            <h1 className="text-2xl font-bold text-white">Paramètres</h1>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">URL API TonssProtect</label>
              <input
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                className="w-full rounded-lg border border-[#232834] bg-[#0f1116] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Dossier de quarantaine</label>
              <input
                value={quarantineDir}
                onChange={(e) => setQuarantineDir(e.target.value)}
                className="w-full rounded-lg border border-[#232834] bg-[#0f1116] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
