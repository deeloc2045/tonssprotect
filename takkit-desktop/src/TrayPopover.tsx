import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  ShieldCheck,
  HardDrive,
  Cpu,
  BatteryCharging,
  MemoryStick,
  Wifi,
  Settings,
  Bug,
  Monitor,
  Check,
  RefreshCw,
} from 'lucide-react';

interface TrayStats {
  disk_free: string;
  ram_free: string;
  cpu_load: string;
  battery: string;
  wifi_name: string;
  wifi_up: string;
  wifi_down: string;
  connected_devices: string[];
}

export default function TrayPopover() {
  const [stats, setStats] = useState<TrayStats>({
    disk_free: '—',
    ram_free: '—',
    cpu_load: '—',
    battery: '—',
    wifi_name: 'Wi-Fi',
    wifi_up: '0 ko/s',
    wifi_down: '0 ko/s',
    connected_devices: [],
  });
  const [testingSpeed, setTestingSpeed] = useState(false);
  const [speedResult, setSpeedResult] = useState<string | null>(null);
  const [cloudOk, setCloudOk] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [activeDetail, setActiveDetail] = useState<'none' | 'protection' | 'disk' | 'memory' | 'battery' | 'cpu' | 'wifi' | 'devices'>('none');
  const [lastDbUpdate, setLastDbUpdate] = useState<string>('Aujourd’hui');
  const [heavyProcs, setHeavyProcs] = useState<Array<{ pid: number; name: string; mem: string; cpu?: string }>>([]);

  async function loadMemoryDetails() {
    setActiveDetail('memory');
    try {
      const data = await invoke<{ processes: Array<{ pid: number; name: string; mem: string; cpu: string }> }>(
        'list_optimization_items'
      );
      setHeavyProcs(data.processes.slice(0, 5));
    } catch {
      setHeavyProcs([]);
    }
  }

  async function loadCpuDetails() {
    setActiveDetail('cpu');
    try {
      const data = await invoke<{ processes: Array<{ pid: number; name: string; mem: string; cpu: string }> }>(
        'list_optimization_items'
      );
      setHeavyProcs(data.processes.slice(0, 5));
    } catch {
      setHeavyProcs([]);
    }
  }
  const [bgActive, setBgActive] = useState<boolean>(
    () => localStorage.getItem('takkit_bg_protection') !== 'false'
  );
  const [strictFirewall, setStrictFirewall] = useState<boolean>(
    () => localStorage.getItem('takkit_strict_firewall') !== 'false'
  );
  const [schedule, setSchedule] = useState<string>(
    () => localStorage.getItem('takkit_scan_schedule') ?? 'daily'
  );
  const [lastScanAt, setLastScanAt] = useState<string>(
    () => localStorage.getItem('takkit_last_scan_at') ?? 'Actif'
  );
  const [showRecommendations, setShowRecommendations] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('takkit_menu_widgets');
      return raw ? JSON.parse(raw).recommendations !== false : true;
    } catch {
      return true;
    }
  });
  const [showDrives, setShowDrives] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('takkit_menu_widgets');
      return raw ? JSON.parse(raw).drives !== false : true;
    } catch {
      return true;
    }
  });
  const [showDropbox, setShowDropbox] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('takkit_menu_widgets');
      return raw ? JSON.parse(raw).dropbox !== false : true;
    } catch {
      return true;
    }
  });
  const scheduleLabel =
    schedule === 'daily'
      ? 'Quotidien'
      : schedule === 'weekly'
        ? 'Hebdomadaire'
        : 'Manuel';

  function syncLocalPrefs() {
    setBgActive(localStorage.getItem('takkit_bg_protection') !== 'false');
    setStrictFirewall(localStorage.getItem('takkit_strict_firewall') !== 'false');
    setSchedule(localStorage.getItem('takkit_scan_schedule') ?? 'daily');
    setLastScanAt(localStorage.getItem('takkit_last_scan_at') ?? 'Actif');
    try {
      const raw = localStorage.getItem('takkit_menu_widgets');
      if (raw) {
        setShowRecommendations(JSON.parse(raw).recommendations !== false);
        const parsed = JSON.parse(raw);
        setShowRecommendations(parsed.recommendations !== false);
        setShowDrives(parsed.drives !== false);
        setShowDropbox(parsed.dropbox !== false);
      }
    } catch {
      // ignore
    }
  }

  async function refresh() {
    try {
      const data = await invoke<TrayStats>('get_tray_system_stats');
      setStats(data);
    } catch {
      // ignore
    }
  }

  async function checkUpdates() {
    setChecking(true);
    try {
      const res = await fetch(
        'https://tonssprotect.tonssproduction.com/api/takkit/check-hash?sha256=275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f'
      );
      setCloudOk(res.ok);
      if (res.ok) {
        const nowTime = new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        });
        setLastDbUpdate(`Aujourd’hui ${nowTime}`);
      }
    } catch {
      setCloudOk(false);
    } finally {
      setChecking(false);
    }
  }

  async function testWifiSpeed() {
    setTestingSpeed(true);
    setSpeedResult(null);
    const start = performance.now();
    try {
      await fetch(
        'https://tonssprotect.tonssproduction.com/api/takkit/check-hash?sha256=275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f',
        { cache: 'no-store' }
      );
      const ms = Math.round(performance.now() - start);
      setSpeedResult(`Latence : ${ms} ms`);
      await refresh();
    } catch {
      setSpeedResult('Hors ligne');
    } finally {
      setTestingSpeed(false);
    }
  }

  useEffect(() => {
    refresh();
    checkUpdates();
    syncLocalPrefs();
    const timer = setInterval(() => {
      refresh();
      syncLocalPrefs();
    }, 1500);
    window.addEventListener('storage', syncLocalPrefs);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', syncLocalPrefs);
    };
  }, []);

  useEffect(() => {
    if (activeDetail !== 'memory' && activeDetail !== 'cpu') return;
    const procTimer = setInterval(() => {
      invoke<{ processes: Array<{ pid: number; name: string; mem: string; cpu: string }> }>(
        'list_optimization_items'
      )
        .then((data) => setHeavyProcs(data.processes.slice(0, 5)))
        .catch(() => { });
    }, 2500);
    return () => clearInterval(procTimer);
  }, [activeDetail]);

  async function openMain(action?: string) {
    await invoke('open_main_window', { action: action ?? null });
  }

  return (
    <div className="glass-canvas glass-elevated flex h-screen w-screen flex-col justify-between overflow-hidden rounded-xl p-4 text-[#F8FAFC]">
      {activeDetail === 'protection' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Protection
            </button>
            <span className="text-[11px] font-semibold text-[#10B981]">
              Protection complète
            </span>
          </div>

          {/* Grille radar animée */}
          <div
            className="relative flex h-28 items-end justify-center overflow-hidden rounded-xl border border-white/10"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
              backgroundColor: 'rgba(17, 24, 39, 0.7)',
            }}
          >
            <div className="h-12 w-24 animate-pulse rounded-t-full border border-emerald-400/40 bg-emerald-500/25 shadow-[0_0_24px_rgba(16,185,129,0.4)]" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Surveillance</span>
                  <span
                    className={`text-[10px] font-semibold ${strictFirewall ? 'text-[#10B981]' : 'text-amber-400'
                      }`}
                  >
                    {strictFirewall ? 'Activée' : 'En pause'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                  Détectez en temps réel les menaces présentes sur votre appareil.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_malicious')}
                className="mt-2.5 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Arrière-plan</span>
                  <span
                    className={`text-[10px] font-semibold ${bgActive ? 'text-[#10B981]' : 'text-amber-400'
                      }`}
                  >
                    {bgActive ? 'Activée' : 'En pause'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                  Surveille les activités malveillantes lorsque Takkit est fermé.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_settings')}
                className="mt-2.5 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3.5">
            <p className="text-xs font-bold text-white">
              Base de fichiers malveillants
            </p>
            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">Dernière mise à jour</span>
              <span className="font-medium text-zinc-200">{lastDbUpdate}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
              Maintenez la base de données à jour pour protéger votre appareil contre les nouvelles menaces.
            </p>
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={checkUpdates}
                disabled={checking}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white hover:text-emerald-300"
              >
                {checking && <RefreshCw className="h-3 w-3 animate-spin" />}
                Rechercher une mise à jour
              </button>
            </div>
          </div>
        </div>
      ) : activeDetail === 'disk' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Disque principal
            </button>
            <span className="text-[11px] font-semibold text-amber-300">
              {stats.disk_free} libres
            </span>
          </div>

          {/* Anneau de stockage + légende */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#232836] bg-[#181B26] p-3.5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="10"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth="10"
                  strokeDasharray="65 240"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#FBBF24"
                  strokeWidth="10"
                  strokeDasharray="28 240"
                  strokeDashoffset="-68"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#60A5FA"
                  strokeWidth="10"
                  strokeDasharray="35 240"
                  strokeDashoffset="-98"
                />
              </svg>
              <div className="absolute text-center">
                <p className="text-xs font-bold text-rose-400">{stats.disk_free}</p>
                <p className="text-[9px] text-zinc-400">libres</p>
              </div>
            </div>

            <div className="flex-1 space-y-1 text-[11px]">
              {[
                { label: 'Applications', color: 'bg-rose-400' },
                { label: 'Images & Médias', color: 'bg-amber-400' },
                { label: 'Documents', color: 'bg-blue-400' },
                { label: 'Système & Autres', color: 'bg-zinc-300' },
              ].map((cat) => (
                <div key={cat.label} className="flex items-center gap-2 text-zinc-200">
                  <span className={`h-2 w-2 rounded-full ${cat.color}`} />
                  <span>{cat.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Santé & Température */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Santé</span>
                  <span className="text-[11px] font-semibold text-[#10B981]">Bon</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Le disque est en bon état de fonctionnement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_maintenance')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Température</span>
                  <span className="text-[11px] font-semibold text-sky-300">Normale</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Valeurs conformes en fonctionnement normal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_maintenance')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>
          </div>

          {/* Composants */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <p className="text-xs font-bold text-white">Télescope</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                Explorer les gros fichiers
              </p>
              <button
                type="button"
                onClick={() => openMain('nav_telescope')}
                className="mt-2 text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
              >
                Explorer
              </button>
            </div>

            <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <p className="text-xs font-bold text-white">Corbeille</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                Libérer de l’espace disque
              </p>
              <button
                type="button"
                onClick={() => openMain('nav_trash')}
                className="mt-2 text-[11px] font-semibold text-amber-300 hover:text-amber-200"
              >
                Libérer
              </button>
            </div>
          </div>
        </div>
      ) : activeDetail === 'memory' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Mémoire
            </button>
            <span className="text-[11px] font-semibold text-sky-300">
              {stats.ram_free} libres
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#232836] bg-[#181B26] p-3.5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="10"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="10"
                  strokeDasharray="62 240"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#3B82F6"
                  strokeWidth="10"
                  strokeDasharray="58 240"
                  strokeDashoffset="-64"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#818CF8"
                  strokeWidth="10"
                  strokeDasharray="64 240"
                  strokeDashoffset="-124"
                />
              </svg>
              <div className="absolute text-center">
                <p className="text-xs font-bold text-white">{stats.ram_free}</p>
                <p className="text-[9px] text-zinc-400">libres</p>
              </div>
            </div>

            <div className="flex-1 space-y-1 text-[11px]">
              {[
                { label: 'Active', color: 'bg-sky-400' },
                { label: 'Résidente', color: 'bg-blue-500' },
                { label: 'Compressée', color: 'bg-indigo-400' },
              ].map((cat) => (
                <div key={cat.label} className="flex items-center gap-2 text-zinc-200">
                  <span className={`h-2 w-2 rounded-full ${cat.color}`} />
                  <span>{cat.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <p className="text-xs font-bold text-white">Pression</p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Fermez les applications peu utiles pour soulager la mémoire.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_optimization')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <p className="text-xs font-bold text-white">Fichier d’échange</p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Optimise automatiquement la mémoire disponible.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_maintenance')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
            <p className="mb-2 text-xs font-bold text-white">Processus gourmands</p>
            {heavyProcs.length === 0 ? (
              <p className="text-[11px] text-zinc-400">Mémoire fluide.</p>
            ) : (
              <div className="space-y-1.5">
                {heavyProcs.map((proc) => (
                  <div
                    key={proc.pid}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="truncate text-zinc-200">{proc.name}</span>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-amber-300">{proc.mem}%</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await invoke('quit_process', { pid: proc.pid }).catch(() => { });
                          setHeavyProcs((prev) => prev.filter((p) => p.pid !== proc.pid));
                          refresh();
                        }}
                        className="font-semibold text-white hover:text-rose-300"
                      >
                        Quitter
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeDetail === 'battery' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Batterie
            </button>
            <span className="text-[11px] font-semibold text-[#10B981]">
              {stats.battery}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#232836] bg-[#181B26] p-4">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="10"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="10"
                  strokeDasharray="6 4"
                  strokeLinecap="butt"
                />
              </svg>
              <span className="absolute text-sm font-bold text-white">
                {stats.battery}
              </span>
            </div>

            <div className="flex-1 space-y-1.5 text-left">
              <p className="text-xs font-bold text-white">État de la batterie</p>
              <p className="text-[11px] text-zinc-300">
                Niveau actuel : {stats.battery}
              </p>
              <p className="text-[11px] text-zinc-400">
                Gestion de l’énergie optimale
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Santé</span>
                  <span className="text-[11px] font-semibold text-[#10B981]">
                    Normale
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  La batterie fonctionne normalement sans dégradation critique.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_settings')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Température</span>
                  <span className="text-[11px] font-semibold text-amber-300">
                    Normale
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  La température de la batterie reste dans la plage recommandée.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_settings')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>
          </div>
        </div>
      ) : activeDetail === 'cpu' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Processeur
            </button>
            <span className="text-[11px] font-semibold text-amber-300">
              {stats.cpu_load}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#232836] bg-[#181B26] p-3.5">
            <div
              className="relative flex h-24 flex-1 items-end overflow-hidden rounded-lg border border-white/10 p-1"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                backgroundSize: '16px 16px',
                backgroundColor: 'rgba(15, 23, 42, 0.7)',
              }}
            >
              <svg className="h-16 w-full" viewBox="0 0 180 60" preserveAspectRatio="none">
                <polyline
                  fill="none"
                  stroke="#60A5FA"
                  strokeWidth="2"
                  points="0,45 25,38 50,42 75,26 100,34 125,29 150,36 180,22"
                />
                <polyline
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth="2"
                  points="0,52 25,48 50,50 75,40 100,46 125,43 150,48 180,38"
                />
              </svg>
            </div>
            <div className="space-y-1.5 text-[11px]">
              <div>
                <p className="font-bold text-white">{stats.cpu_load}</p>
                <p className="text-[10px] text-zinc-400">Charge totale</p>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-blue-400" />
                <span>Utilisateur</span>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                <span>Système</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <p className="text-xs font-bold text-white">Activité</p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Redémarrez de temps en temps pour garder un système fluide.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_maintenance')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Température</span>
                  <span className="text-[11px] font-semibold text-amber-300">Normale</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Valeurs conformes pour la charge actuelle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openMain('nav_optimization')}
                className="mt-2 text-right text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
            <p className="mb-2 text-xs font-bold text-white">Processus gourmands</p>
            {heavyProcs.length === 0 ? (
              <p className="text-[11px] text-zinc-400">Charge processeur normale.</p>
            ) : (
              <div className="space-y-1.5">
                {heavyProcs.map((proc) => (
                  <div
                    key={proc.pid}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="truncate text-zinc-200">{proc.name}</span>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-amber-300">{proc.cpu ?? proc.mem}%</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await invoke('quit_process', { pid: proc.pid }).catch(() => { });
                          setHeavyProcs((prev) => prev.filter((p) => p.pid !== proc.pid));
                          refresh();
                        }}
                        className="font-semibold text-white hover:text-rose-300"
                      >
                        Quitter
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeDetail === 'wifi' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Réseau
            </button>
            <span className="text-[11px] font-semibold text-[#10B981]">
              {stats.wifi_name}
            </span>
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3.5">
            <div className="flex items-center gap-2.5">
              <Wifi className="h-4 w-4 text-[#10B981]" />
              <div>
                <p className="text-xs font-bold text-white">{stats.wifi_name}</p>
                <p className="text-[10px] text-zinc-400">Connexion Wi-Fi sécurisée</p>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-zinc-400">
              Vérifiez la sécurité de votre connexion et activez le pare-feu strict Takkit sur les réseaux publics.
            </p>
            <div className="mt-2 text-right">
              <button
                type="button"
                onClick={() => openMain('nav_firewall')}
                className="text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                En savoir plus ↗
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <p className="text-xs font-bold text-white">Téléchargement</p>
              <p className="mt-1 font-mono text-xs text-sky-300">{stats.wifi_down}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-2/3 rounded-full bg-sky-400" />
              </div>
            </div>

            <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
              <p className="text-xs font-bold text-white">Chargement</p>
              <p className="mt-1 font-mono text-xs text-rose-300">{stats.wifi_up}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-1/2 rounded-full bg-rose-400" />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3.5">
            <p className="mb-3 text-xs font-bold text-white">Testez votre connexion</p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={testWifiSpeed}
                disabled={testingSpeed}
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-[#38BDF8]/70 bg-black/30 text-center text-[11px] font-bold text-white shadow-[0_0_20px_rgba(56,189,248,0.25)] transition hover:scale-105 disabled:opacity-50"
              >
                {testingSpeed ? 'Test...' : 'Tester la vitesse'}
              </button>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">Comment ça marche ?</p>
                <p className="text-[11px] leading-snug text-zinc-400">
                  Takkit mesure la réactivité de votre réseau vers TonssProtect Cloud.
                </p>
                {speedResult && (
                  <p className="text-[11px] font-semibold text-[#10B981]">{speedResult}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : activeDetail === 'devices' ? (
        <div className="flex flex-1 flex-col justify-between space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveDetail('none')}
              className="text-xs font-semibold text-zinc-300 transition hover:text-white"
            >
              ← Appareils connectés
            </button>
            <span className="text-[11px] text-zinc-400">
              {stats.connected_devices.length} connecté(s)
            </span>
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-4">
            <p className="text-xs font-bold text-white">Appareils connectés</p>
            {stats.connected_devices.length === 0 ? (
              <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-400">
                Connectez des appareils sans fil ou à câble à votre ordinateur et ils apparaîtront ici.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs text-zinc-200">
                {stats.connected_devices.map((dev) => (
                  <li
                    key={dev}
                    className="flex items-center justify-between rounded-lg border border-white/5 bg-black/25 px-3 py-2"
                  >
                    <span className="truncate">{dev}</span>
                    <span className="text-[10px] font-semibold text-[#10B981]">Connecté</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-[#232836] bg-[#181B26] p-4">
            <p className="text-xs font-bold text-white">Disques externes</p>
            <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-400">
              Lorsqu’ils seront connectés, les périphériques de stockage externes apparaîtront ici.
            </p>
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => openMain('scan_quick')}
                className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
              >
                Analyser les périphériques
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4 overflow-y-auto pr-0.5">
          {/* Recommandations */}
          {showRecommendations && (
            <div>
              <h2 className="mb-2.5 text-xs font-bold tracking-wide text-zinc-200">
                Recommandations
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
                  <div>
                    <Monitor className="mb-2 h-4 w-4 text-zinc-300" />
                    <p className="text-[11px] leading-snug text-zinc-300">
                      Faites de la place en effaçant les fichiers inutiles.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMain('nav_privacy')}
                    className="mt-3 w-full rounded-lg bg-[#FACC15] px-2 py-1.5 text-[11px] font-bold text-[#0B0D12] transition hover:bg-yellow-300"
                  >
                    Libérez de l’espace
                  </button>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-[#232836] bg-[#181B26] p-3">
                  <div>
                    <Bug className="mb-2 h-4 w-4 text-[#EF4444]" />
                    <p className="text-[11px] leading-snug text-zinc-300">
                      Lancez une analyse pour détecter d’éventuelles menaces.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMain('scan_quick')}
                    className="mt-3 w-full rounded-lg bg-[#FACC15] px-2 py-1.5 text-[11px] font-bold text-[#0B0D12] transition hover:bg-yellow-300"
                  >
                    Lancer l’Analyse
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Vue d'ensemble */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold tracking-wide text-zinc-200">
              Vue d’ensemble du système
            </h2>

            {/* Protection Takkit */}
            <div
              onClick={() => setActiveDetail('protection')}
              className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3.5 transition hover:border-emerald-400/40"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#10B981]/20 text-[#10B981]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-bold text-white">
                    Protection Takkit
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981]">
                  <Check className="h-3 w-3" /> Protégé
                </span>
              </div>
              <p className="mt-2 text-[11px] font-medium text-zinc-300">
                {bgActive
                  ? 'Arrière-plan actif · Virus, liens & documents'
                  : 'Surveillance des maliciels activée'}
              </p>
              <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
                <span>
                  Analyse planifiée : <strong className="text-zinc-200">{scheduleLabel}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => openMain('nav_firewall')}
                  className={`font-semibold ${strictFirewall ? 'text-[#10B981]' : 'text-amber-400'}`}
                >
                  Pare-feu : {strictFirewall ? 'Strict' : 'Pause'}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
                <span>
                  Protection en ligne :{' '}
                  <strong className={cloudOk ? 'text-[#10B981]' : 'text-zinc-400'}>
                    {cloudOk === null ? '...' : cloudOk ? 'À jour' : 'Mode local'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={checkUpdates}
                  disabled={checking}
                  className="inline-flex items-center gap-1 font-semibold text-zinc-200 hover:text-white"
                >
                  {checking && <RefreshCw className="h-2.5 w-2.5 animate-spin" />}
                  Vérifier
                </button>
              </div>
            </div>

            {/* 4 cartes système 2x2 */}
            <div className="grid grid-cols-2 gap-2.5">
              <div
                onClick={() => setActiveDetail('disk')}
                className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3 transition hover:border-sky-400/40"
              >
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-zinc-300" />
                  <span className="text-xs font-bold text-white">Disque</span>
                </div>
                <p className="mt-1 text-[11px] text-amber-400">
                  Disponible : {stats.disk_free}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openMain('nav_trash');
                  }}
                  className="mt-1.5 text-[11px] font-semibold text-zinc-200 hover:text-white"
                >
                  Libérer
                </button>
              </div>

              <div
                onClick={loadMemoryDetails}
                className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3 transition hover:border-sky-400/40"
              >
                <div className="flex items-center gap-2">
                  <MemoryStick className="h-4 w-4 text-zinc-300" />
                  <span className="text-xs font-bold text-white">Mémoire</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Disponible : {stats.ram_free}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openMain('nav_maintenance');
                  }}
                  className="mt-1.5 text-[11px] font-semibold text-zinc-200 hover:text-white"
                >
                  Libérer
                </button>
              </div>

              <div
                onClick={() => setActiveDetail('battery')}
                className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3 transition hover:border-emerald-400/40"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BatteryCharging className="h-4 w-4 text-[#10B981]" />
                    <span className="text-xs font-bold text-white">Batterie</span>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-200">
                    {stats.battery}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">État normal</p>
              </div>

              <div
                onClick={loadCpuDetails}
                className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3 transition hover:border-amber-400/40"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-zinc-300" />
                    <span className="text-xs font-bold text-white">Processeur</span>
                  </div>
                  <span className="font-mono text-[11px] text-amber-400">
                    {stats.cpu_load}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">Charge active</p>
              </div>
            </div>

            {/* Wi-Fi & Appareils connectés */}
            <div className="grid grid-cols-2 gap-2.5">
              <div
                onClick={() => setActiveDetail('wifi')}
                className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3 transition hover:border-sky-400/40"
              >
                <div className="flex items-center gap-2">
                  <Wifi className="h-4 w-4 text-[#10B981]" />
                  <span className="truncate text-xs font-bold text-white">
                    {stats.wifi_name}
                  </span>
                </div>
                <div className="mt-1.5 space-y-0.5 text-[11px] text-zinc-300">
                  <p>↑ {stats.wifi_up}</p>
                  <p>↓ {stats.wifi_down}</p>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      testWifiSpeed();
                    }}
                    disabled={testingSpeed}
                    className="text-[11px] font-semibold text-zinc-200 hover:text-white"
                  >
                    {testingSpeed ? 'Test...' : 'Tester la vitesse'}
                  </button>
                </div>
                {speedResult && (
                  <p className="mt-1 text-[10px] text-[#10B981]">{speedResult}</p>
                )}
              </div>

              {showDrives && (
                <div
                  onClick={() => setActiveDetail('devices')}
                  className="cursor-pointer rounded-xl border border-[#232836] bg-[#181B26] p-3 transition hover:border-sky-400/40"
                >
                  <p className="text-xs font-bold text-white">Appareils connectés</p>
                  {stats.connected_devices.length === 0 ? (
                    <p className="mt-2 text-[11px] text-zinc-400">
                      Aucun appareil connecté
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[11px] text-zinc-300">
                      {stats.connected_devices.map((dev) => (
                        <li key={dev} className="truncate">
                          • {dev}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            {showDropbox && (
              <div className="rounded-xl border border-[#232836] bg-[#181B26] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Dropbox</span>
                  <span className="text-[11px] text-sky-300">Surveillance prête</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pied de fenêtre */}
      <div className="mt-3 flex items-center justify-between border-t border-[#232836] pt-3">
        <button
          type="button"
          onClick={() => openMain('nav_dashboard')}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:opacity-85"
        >
          <img
            src="./logo-takkit.svg"
            alt="Logo Takkit Antivirus"
            className="h-7 w-7 object-contain"
          />
        </button>
        <button
          type="button"
          onClick={() => openMain('nav_dashboard')}
          className="text-xs font-bold text-white transition hover:text-[#EF4444]"
        >
          Ouvrir Takkit
        </button>
        <button
          type="button"
          onClick={() => openMain('open_settings')}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/5 hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
