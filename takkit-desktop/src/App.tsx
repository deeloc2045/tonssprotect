import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  invoke,
  listen,
  openDialog as open,
  getClientDeviceType,
  getClientPlatform,
} from './bridge';
import {
  Menu,
  X,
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
  Eye,
  EyeOff,
  Trash,
  Telescope,
  Flame,
  Shield,
  SlidersHorizontal,
  Wrench,
  Link2,
  GlobeLock,
  Bell,
  HardDrive,
  Ban,
  PanelTop,
  Plus,
  Minus,
  Bot,
  BarChart3,
  Fingerprint,
  Gauge,
  ChevronLeft,
  Hand,
} from 'lucide-react';

type SettingsTab =
  | 'general'
  | 'scan'
  | 'notifications'
  | 'menu'
  | 'assistant'
  | 'protection'
  | 'disk'
  | 'stats'
  | 'exclusions';

interface LinkCheckResult {
  safe: boolean;
  risk: string;
  reason: string;
}

interface FirewallStatus {
  strict_active: boolean;
  system_firewall_on: boolean;
  stealth_mode_on: boolean;
  blocked_categories: string[];
  status_message: string;
}

type ScanSchedule = 'daily' | 'weekly' | 'manual';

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

interface LaunchAgentItem {
  name: string;
  path: string;
  enabled: boolean;
}

interface ProcessItem {
  pid: number;
  cpu: string;
  mem: string;
  name: string;
}

interface OptimizationReport {
  launch_agents: LaunchAgentItem[];
  processes: ProcessItem[];
}

type Tab =
  | 'dashboard'
  | 'scan'
  | 'malicious'
  | 'firewall'
  | 'vpn'
  | 'quarantine'
  | 'uninstall'
  | 'privacy'
  | 'trash'
  | 'telescope'
  | 'optimization'
  | 'maintenance'
  | 'shredder'
  | 'updates'
  | 'settings';

const EICAR_TEST_HASH =
  '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';

const UI_TEXT = {
  fr: {
    protected: 'Protégé',
    alerts: 'alerte(s)',
    general: 'Général',
    protection: 'Protection',
    performance: 'Performances',
    cleanup: 'Nettoyage & Apps',
    filesTools: 'Fichiers & Outils',
    dashboard: 'Tableau de bord',
    scan: 'Scan rapide',
    malicious: 'Fichiers malveillants',
    firewall: 'Pare-feu strict',
    vpn: 'VPN sécurisé',
    quarantine: 'Quarantaine',
    privacy: 'Confidentialité',
    optimization: 'Optimisation',
    maintenance: 'Entretien',
    trash: 'Corbeilles système',
    uninstall: 'Désinstaller',
    updates: 'Mises à jour',
    telescope: 'Télescope',
    shredder: 'Destructeur',
    settings: 'Paramètres',
    scanBtn: 'Analyser',
    manualScanBtn: 'Analyse manuelle',
    scannedFiles: 'Fichiers analysés',
    blockedThreats: 'Menaces bloquées',
    lastScan: 'Dernier scan',
    signIn: 'Se connecter',
    signOut: 'Déconnexion',
  },
  en: {
    protected: 'Protected',
    alerts: 'alert(s)',
    general: 'General',
    protection: 'Protection',
    performance: 'Performance',
    cleanup: 'Cleanup & Apps',
    filesTools: 'Files & Tools',
    dashboard: 'Dashboard',
    scan: 'Quick Scan',
    malicious: 'Malware',
    firewall: 'Strict Firewall',
    vpn: 'Secure VPN',
    quarantine: 'Quarantine',
    privacy: 'Privacy',
    optimization: 'Optimization',
    maintenance: 'Maintenance',
    trash: 'System Trash',
    uninstall: 'Uninstaller',
    updates: 'Updates',
    telescope: 'Space Lens',
    shredder: 'Shredder',
    settings: 'Settings',
    scanBtn: 'Scan',
    manualScanBtn: 'Manual Scan',
    scannedFiles: 'Scanned Files',
    blockedThreats: 'Blocked Threats',
    lastScan: 'Last Scan',
    signIn: 'Sign in',
    signOut: 'Sign out',
  },
} as const;

function playChime(kind: 'ok' | 'alert') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'ok' ? 660 : 320, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(kind === 'ok' ? 880 : 220, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // ignore audio errors
  }
}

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

interface ModuleHeroProps {
  title: string;
  subtitle: string;
  features: Array<{ icon: typeof Shield; title: string; desc: string }>;
  metaTop: string;
  metaBottom: string;
  emblem: ReactNode;
  accentGlowClass: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  secondaryAction?: ReactNode;
}

function ModuleHero({
  title,
  subtitle,
  features,
  metaTop,
  metaBottom,
  emblem,
  accentGlowClass,
  actionLabel,
  onAction,
  actionDisabled,
  secondaryAction,
}: ModuleHeroProps) {
  return (
    <div className="glass-panel flex min-h-[470px] flex-col justify-between rounded-2xl p-8">
      <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
        <div className="space-y-6 md:col-span-7">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
            <p className="mt-1.5 text-sm text-zinc-400">{subtitle}</p>
          </div>

          <div className="space-y-4">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="flex items-start gap-3.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#232836] bg-[#0B0D12]/80 text-zinc-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{feat.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-[#232836]/80 pt-4 text-xs text-zinc-400">
            <p>{metaTop}</p>
            <p>{metaBottom}</p>
          </div>
        </div>

        <div className="flex items-center justify-center md:col-span-5">
          <div
            className={`flex h-44 w-44 items-center justify-center rounded-[36px] border ${accentGlowClass}`}
          >
            {emblem}
          </div>
        </div>
      </div>

      {/* Bouton d'action circulaire centré en bas */}
      <div className="mt-8 flex flex-col items-center justify-center gap-3">
        <div className="flex items-center gap-4">
          {actionLabel && onAction && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onAction}
              className="group relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#38BDF8]/70 bg-[#1B2232]/90 text-xs font-bold tracking-wide text-white shadow-[0_0_28px_rgba(56,189,248,0.28)] transition-all duration-200 hover:scale-105 hover:border-[#EAB308] hover:bg-[#EAB308]/20 hover:shadow-[0_0_32px_rgba(234, 179, 8,0.45)] active:scale-95 disabled:opacity-50"
            >
              <span>{actionLabel}</span>
            </button>
          )}
          {secondaryAction}
        </div>
      </div>
    </div>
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
  const [dashboardScanDone, setDashboardScanDone] = useState(false);
  const [maliciousScanDone, setMaliciousScanDone] = useState(false);
  const [dashboardExecuted, setDashboardExecuted] = useState(false);
  const [dashboardExecuting, setDashboardExecuting] = useState(false);
  const [dashboardExecProgress, setDashboardExecProgress] = useState(0);
  const [dashboardExecStep, setDashboardExecStep] = useState<
    'nettoyage' | 'protection' | 'performances' | 'done'
  >('nettoyage');
  const [dashboardPerfSubStep, setDashboardPerfSubStep] = useState<0 | 1 | 2 | 3>(0);
  const [dashboardCleanedMb, setDashboardCleanedMb] = useState<number>(0);
  const [appsToCloseModal, setAppsToCloseModal] = useState<
    Array<{ name: string; pid: number }>
  >([]);
  const [showCloseAppsModal, setShowCloseAppsModal] = useState(false);
  const cancelExecRef = useRef(false);
  const [expandedCard, setExpandedCard] = useState<'scanned' | 'threats' | 'history' | null>(null);
  const [scannedFilesList, setScannedFilesList] = useState<ScannedFile[]>([]);
  const [scanHistory, setScanHistory] = useState<
    Array<{ id: string; date: string; mode: string; target: string; scanned: number; threats: number }>
  >(() => {
    try {
      const raw = localStorage.getItem('takkit_scan_history');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    localStorage.setItem('takkit_scan_history', JSON.stringify(scanHistory));
  }, [scanHistory]);

  const [findings, setFindings] = useState<ThreatFinding[]>([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quarantined, setQuarantined] = useState<QuarantineRecord[]>([]);
  const [quarantineQuery, setQuarantineQuery] = useState('');
  const [cloudStatus, setCloudStatus] = useState<'connected' | 'checking' | 'offline'>('checking');
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const cancelScanRef = useRef(false);

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [appQuery, setAppQuery] = useState('');
  const [loadingApps, setLoadingApps] = useState(false);
  const [appsLoaded, setAppsLoaded] = useState(false);

  const [privacyItems, setPrivacyItems] = useState<PrivacyItem[]>([]);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);
  const [privacyMessage, setPrivacyMessage] = useState<string | null>(null);
  const [privacyScanning, setPrivacyScanning] = useState(false);
  const [privacyProgress, setPrivacyProgress] = useState(0);
  const [privacyTarget, setPrivacyTarget] = useState('');
  const [privacySelectedKey, setPrivacySelectedKey] = useState<string>('permissions');
  const [privacyCheckedPaths, setPrivacyCheckedPaths] = useState<string[]>([]);
  const [privacySearch, setPrivacySearch] = useState('');
  const cancelPrivacyRef = useRef(false);
  const [optCategory, setOptCategory] = useState<'login' | 'heavy' | 'agents' | 'hung'>('login');
  const [optSearch, setOptSearch] = useState('');
  const [optSelectedAgents, setOptSelectedAgents] = useState<string[]>([]);
  const [optSelectedProcs, setOptSelectedProcs] = useState<number[]>([]);
  const [optSortAsc, setOptSortAsc] = useState(true);
  const [selectedMaintId, setSelectedMaintId] = useState<string>('dns_flush');
  const [checkedMaintIds, setCheckedMaintIds] = useState<string[]>([]);
  const [uninstallFilter, setUninstallFilter] = useState<
    'all' | 'selected' | 'apple' | 'microsoft' | 'adobe' | 'google' | 'other'
  >('all');
  const [uninstallCheckedPaths, setUninstallCheckedPaths] = useState<string[]>([]);
  const [uninstallSortAsc, setUninstallSortAsc] = useState(true);
  const [telescopeTargetLabel, setTelescopeTargetLabel] = useState('Disque principal');
  const [telescopeDropdownOpen, setTelescopeDropdownOpen] = useState(false);
  const [telescopeProgress, setTelescopeProgress] = useState(0);
  const [telescopeFocus, setTelescopeFocus] = useState<
    'apps' | 'trash' | 'agents' | 'connections' | 'processes'
  >('apps');
  const cancelTelescopeRef = useRef(false);

  const [trashInfo, setTrashInfo] = useState<TrashInfo>({ item_count: 0, size_mb: 0 });
  const [trashAnalyzed, setTrashAnalyzed] = useState(false);
  const [trashMessage, setTrashMessage] = useState<string | null>(null);

  const [telescope, setTelescope] = useState<TelescopeReport | null>(null);
  const [loadingTelescope, setLoadingTelescope] = useState(false);

  const [shredTarget, setShredTarget] = useState<string | null>(null);
  const [shredStatus, setShredStatus] = useState<string | null>(null);
  const [shredding, setShredding] = useState(false);

  const [lastUpdateCheck, setLastUpdateCheck] = useState<string>('Aujourd’hui');
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  const [optimization, setOptimization] = useState<OptimizationReport | null>(null);
  const [optimizationLoaded, setOptimizationLoaded] = useState(false);
  const [loadingOptimization, setLoadingOptimization] = useState(false);

  const [maintenanceLoaded, setMaintenanceLoaded] = useState(false);
  const [maintenanceResults, setMaintenanceResults] = useState<Record<string, string>>({});
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);

  const [backgroundProtection, setBackgroundProtection] = useState<boolean>(() => {
    const saved = localStorage.getItem('takkit_bg_protection');
    return saved === null ? true : saved === 'true';
  });
  const [scanSchedule, setScanSchedule] = useState<ScanSchedule>(() => {
    const saved = localStorage.getItem('takkit_scan_schedule');
    if (saved === 'daily' || saved === 'weekly' || saved === 'manual') return saved;
    return 'daily';
  });
  const [linkInput, setLinkInput] = useState('');
  const [linkResult, setLinkResult] = useState<LinkCheckResult | null>(null);
  const [checkingLink, setCheckingLink] = useState(false);

  const [strictFirewall, setStrictFirewall] = useState<boolean>(() => {
    const saved = localStorage.getItem('takkit_strict_firewall');
    return saved === null ? true : saved === 'true';
  });
  const [firewallStatus, setFirewallStatus] = useState<FirewallStatus | null>(null);

  useEffect(() => {
    localStorage.setItem('takkit_strict_firewall', String(strictFirewall));
    invoke<FirewallStatus>('set_strict_firewall', { enabled: strictFirewall })
      .then((status) => setFirewallStatus(status))
      .catch(() => {});
  }, [strictFirewall]);

  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [appLang, setAppLang] = useState<'fr' | 'en'>(() =>
    localStorage.getItem('takkit_app_lang') === 'en' ? 'en' : 'fr'
  );
  useEffect(() => {
    localStorage.setItem('takkit_app_lang', appLang);
  }, [appLang]);
  const t = UI_TEXT[appLang];
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => localStorage.getItem('takkit_sounds') !== 'false');
  const [autoUpdate, setAutoUpdate] = useState<boolean>(() => localStorage.getItem('takkit_auto_update') === 'true');
  const [betaUpdates, setBetaUpdates] = useState<boolean>(() => localStorage.getItem('takkit_beta_updates') === 'true');
  const [protectedLangs, setProtectedLangs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('takkit_protected_langs');
      return raw ? JSON.parse(raw) : ['Français', 'Anglais'];
    } catch {
      return ['Français', 'Anglais'];
    }
  });
  const [selectedLang, setSelectedLang] = useState<string | null>(null);
  const [newLangInput, setNewLangInput] = useState('');
  const [deepDocScan, setDeepDocScan] = useState<boolean>(() => localStorage.getItem('takkit_deep_docs') !== 'false');
  const [scanModules, setScanModules] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('takkit_scan_modules');
      return raw
        ? JSON.parse(raw)
        : { system: true, trash: true, attachments: true, malicious: true, performance: true };
    } catch {
      return { system: true, trash: true, attachments: true, malicious: true, performance: true };
    }
  });
  const [scanScopeView, setScanScopeView] = useState<'smart' | 'system'>('smart');
  const [systemSubItems, setSystemSubItems] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('takkit_system_subitems');
      return raw
        ? JSON.parse(raw)
        : {
            old_updates: true,
            doc_versions: true,
            xcode_junk: true,
            broken_login: true,
            unused_dmg: true,
            user_logs: true,
            system_logs: true,
            lang_files: true,
            sys_cache: true,
            user_cache: true,
            downloads: true,
            deleted_users: true,
            universal_binaries: true,
            ios_backups: true,
          };
    } catch {
      return {
        old_updates: true,
        doc_versions: true,
        xcode_junk: true,
        broken_login: true,
        unused_dmg: true,
        user_logs: true,
        system_logs: true,
        lang_files: true,
        sys_cache: true,
        user_cache: true,
        downloads: true,
        deleted_users: true,
        universal_binaries: true,
        ios_backups: true,
      };
    }
  });
  useEffect(() => { localStorage.setItem('takkit_system_subitems', JSON.stringify(systemSubItems)); }, [systemSubItems]);
  const [notifyThreats, setNotifyThreats] = useState<boolean>(() => localStorage.getItem('takkit_notify_threats') !== 'false');
  const [notifyReminders, setNotifyReminders] = useState<boolean>(() => localStorage.getItem('takkit_notify_reminders') !== 'false');
  const [notifPrefs, setNotifPrefs] = useState<{
    remindFreq: string;
    diskThreshold: string;
    trashThreshold: string;
    junkThreshold: string;
    uninstallPrompt: boolean;
    frozenAppAlert: boolean;
    lowRamAlert: boolean;
    appUpdatesAlert: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem('takkit_notif_prefs');
      return raw
        ? JSON.parse(raw)
        : {
            remindFreq: 'Toutes les semaines',
            diskThreshold: '20 Go',
            trashThreshold: '2 Go',
            junkThreshold: '5 Go',
            uninstallPrompt: true,
            frozenAppAlert: true,
            lowRamAlert: false,
            appUpdatesAlert: true,
          };
    } catch {
      return {
        remindFreq: 'Toutes les semaines',
        diskThreshold: '20 Go',
        trashThreshold: '2 Go',
        junkThreshold: '5 Go',
        uninstallPrompt: true,
        frozenAppAlert: true,
        lowRamAlert: false,
        appUpdatesAlert: true,
      };
    }
  });
  useEffect(() => { localStorage.setItem('takkit_notif_prefs', JSON.stringify(notifPrefs)); }, [notifPrefs]);
  const [showMenuBarIcon, setShowMenuBarIcon] = useState<boolean>(() => localStorage.getItem('takkit_menu_icon') !== 'false');
  useEffect(() => {
    localStorage.setItem('takkit_menu_icon', String(showMenuBarIcon));
    invoke('set_tray_visible', { visible: showMenuBarIcon }).catch(() => {});
  }, [showMenuBarIcon]);
  const [menuSection, setMenuSection] = useState<'app' | 'recommendations' | 'dropbox' | 'drives'>('app');
  const [menuWidgets, setMenuWidgets] = useState<{
    recommendations: boolean;
    dropbox: boolean;
    drives: boolean;
    cleanOnEject: boolean;
    scanLargeDrives: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem('takkit_menu_widgets');
      return raw
        ? { cleanOnEject: true, scanLargeDrives: true, ...JSON.parse(raw) }
        : {
            recommendations: true,
            dropbox: true,
            drives: true,
            cleanOnEject: true,
            scanLargeDrives: true,
          };
    } catch {
      return {
        recommendations: true,
        dropbox: true,
        drives: true,
        cleanOnEject: true,
        scanLargeDrives: true,
      };
    }
  });
  useEffect(() => { localStorage.setItem('takkit_menu_widgets', JSON.stringify(menuWidgets)); }, [menuWidgets]);
  const [assistantSilent, setAssistantSilent] = useState<boolean>(() => localStorage.getItem('takkit_assistant_silent') === 'true');
  useEffect(() => { localStorage.setItem('takkit_assistant_silent', String(assistantSilent)); }, [assistantSilent]);
  const [statsCollect, setStatsCollect] = useState<boolean>(() => localStorage.getItem('takkit_stats_collect') === 'true');
  const [statsShare, setStatsShare] = useState<boolean>(() => localStorage.getItem('takkit_stats_share') === 'true');
  useEffect(() => { localStorage.setItem('takkit_stats_collect', String(statsCollect)); }, [statsCollect]);
  useEffect(() => { localStorage.setItem('takkit_stats_share', String(statsShare)); }, [statsShare]);
  const [protectionPrefs, setProtectionPrefs] = useState<{
    realtime: boolean;
    scanDmg: boolean;
    depth: number;
    scanAttachments: boolean;
    scanArchives: boolean;
    scanUsb: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem('takkit_protection_prefs');
      return raw
        ? JSON.parse(raw)
        : {
            realtime: true,
            scanDmg: true,
            depth: 2,
            scanAttachments: true,
            scanArchives: true,
            scanUsb: true,
          };
    } catch {
      return {
        realtime: true,
        scanDmg: true,
        depth: 2,
        scanAttachments: true,
        scanArchives: true,
        scanUsb: true,
      };
    }
  });
  useEffect(() => { localStorage.setItem('takkit_protection_prefs', JSON.stringify(protectionPrefs)); }, [protectionPrefs]);
  const [exclusionsByModule, setExclusionsByModule] = useState<Record<string, string[]>>(() => {
    try {
      const rawMap = localStorage.getItem('takkit_exclusions_map');
      if (rawMap) return JSON.parse(rawMap);
      const legacy = localStorage.getItem('takkit_exclusions');
      const legacyArr: string[] = legacy ? JSON.parse(legacy) : [];
      return legacyArr.length > 0 ? { system: legacyArr } : {};
    } catch {
      return {};
    }
  });
  const [selectedExclusion, setSelectedExclusion] = useState<string | null>(null);
  const [exclusionModule, setExclusionModule] = useState<string>('system');
  const activeExclusions = exclusionsByModule[exclusionModule] ?? [];
  const allScanExclusions = [
    ...(exclusionsByModule.system ?? []),
    ...(exclusionsByModule.attachments ?? []),
    ...(exclusionsByModule.malicious ?? []),
    ...(exclusionsByModule.other ?? []),
  ];
  const [diskAccessStatus, setDiskAccessStatus] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string>(() => {
    const saved = localStorage.getItem('takkit_device_id');
    if (saved) return saved;
    const generated = `takkit-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
    localStorage.setItem('takkit_device_id', generated);
    return generated;
  });

  useEffect(() => {
    invoke<string>('get_machine_id')
      .then((id) => {
        if (id && id.trim()) {
          const clean = id.trim();
          setDeviceId(clean);
          localStorage.setItem('takkit_device_id', clean);
        }
      })
      .catch(() => {});
  }, []);
  const [subscription, setSubscription] = useState<{
    active: boolean;
    plan: 'trial_7d' | 'monthly' | 'yearly' | null;
    status: string;
    days_remaining: number;
    email?: string;
    trial_used?: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem('takkit_subscription');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return { active: false, plan: null, status: 'none', days_remaining: 0 };
  });
  const [subEmail, setSubEmail] = useState<string>(() => localStorage.getItem('takkit_sub_email') ?? '');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [localTrialStart] = useState<number>(() => {
    const saved = localStorage.getItem('takkit_local_trial_start');
    if (saved) return Number(saved);
    const now = Date.now();
    localStorage.setItem('takkit_local_trial_start', String(now));
    return now;
  });
  const localTrialDaysLeft = Math.max(
    0,
    Math.ceil((localTrialStart + 7 * 86_400_000 - Date.now()) / 86_400_000)
  );
  const hasValidAccess = subscription.email
    ? Boolean(subscription.active && subscription.days_remaining > 0)
    : localTrialDaysLeft > 0;
  const isPaidPlan = Boolean(
    subscription.active &&
      subscription.days_remaining > 0 &&
      (subscription.plan === 'monthly' || subscription.plan === 'yearly')
  );
  const [vpnEnabled, setVpnEnabled] = useState<boolean>(
    () => localStorage.getItem('takkit_vpn_enabled') === 'true'
  );
  const [vpnServer, setVpnServer] = useState<string>(
    () => localStorage.getItem('takkit_vpn_server') || 'France — Paris'
  );
  const [vpnKillSwitch, setVpnKillSwitch] = useState<boolean>(
    () => localStorage.getItem('takkit_vpn_kill_switch') !== 'false'
  );
  const [vpnStatus, setVpnStatus] = useState<{
    connected: boolean;
    tunnel_active: boolean;
    wg_installed: boolean;
    config_path: string;
    server: string;
    ip_masked: string;
    kill_switch: boolean;
    status_message: string;
  } | null>(null);
  const [vpnLoading, setVpnLoading] = useState(false);

  async function toggleVpnConnection() {
    if (!isPaidPlan) return;
    const nextEnabled = !vpnEnabled;
    setVpnLoading(true);
    try {
      let wgConfig: string | null = null;
      if (nextEnabled) {
        const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/takkit/vpn/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: (subscription.email || subEmail).trim().toLowerCase(),
            server: vpnServer,
            kill_switch: vpnKillSwitch,
          }),
        }).catch(() => null);
        if (res && res.ok) {
          const data = await res.json();
          if (data.wg_config) wgConfig = data.wg_config;
        }
      }
      const status = await invoke<{
        connected: boolean;
        tunnel_active: boolean;
        wg_installed: boolean;
        config_path: string;
        server: string;
        ip_masked: string;
        kill_switch: boolean;
        status_message: string;
      }>('set_vpn_enabled', {
        enabled: nextEnabled,
        server: vpnServer,
        killSwitch: vpnKillSwitch,
        wgConfig,
      });
      const realConnected = Boolean(status.connected && status.tunnel_active);
      setVpnEnabled(realConnected);
      localStorage.setItem('takkit_vpn_enabled', String(realConnected));
      setVpnStatus(status);
      if (soundEnabled && (realConnected || !nextEnabled)) playChime('ok');
    } finally {
      setVpnLoading(false);
    }
  }

  useEffect(() => {
    localStorage.setItem('takkit_vpn_server', vpnServer);
    localStorage.setItem('takkit_vpn_kill_switch', String(vpnKillSwitch));
    invoke<{
      connected: boolean;
      tunnel_active: boolean;
      wg_installed: boolean;
      config_path: string;
      server: string;
      ip_masked: string;
      kill_switch: boolean;
      status_message: string;
    }>('get_vpn_status')
      .then((s) => setVpnStatus(s))
      .catch(() => {});
  }, [isPaidPlan, vpnServer, vpnKillSwitch]);
  const isPremiumLockedTab =
    !hasValidAccess &&
    (tab === 'firewall' ||
      tab === 'optimization' ||
      tab === 'maintenance' ||
      tab === 'shredder' ||
      tab === 'telescope');

  async function handleAccountLogin(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!subEmail.trim() || !subEmail.includes('@') || !loginPassword) {
      setLoginError('Veuillez saisir votre e-mail et votre mot de passe.');
      return;
    }
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/takkit/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: subEmail.trim().toLowerCase(),
          password: loginPassword,
          mode: 'login',
          device_id: deviceId,
          device_type: getClientDeviceType(),
          platform: getClientPlatform(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data.error ?? 'Identifiants invalides.');
        return;
      }
      const emailValue = String(data.email ?? subEmail).trim().toLowerCase();
      setSubEmail(emailValue);
      localStorage.setItem('takkit_sub_email', emailValue);
      if (data.subscription) {
        setSubscription(data.subscription);
        localStorage.setItem('takkit_subscription', JSON.stringify(data.subscription));
      }
      setLoginPassword('');
      setShowLoginModal(false);
      void syncWithTonssProtectCloud();
    } catch {
      setLoginError('Impossible de joindre le serveur.');
    } finally {
      setLoginLoading(false);
    }
  }

  function handleAccountLogout() {
    localStorage.removeItem('takkit_sub_email');
    localStorage.removeItem('takkit_subscription');
    setSubEmail('');
    setSubscription({ active: false, plan: null, status: 'none', days_remaining: 0 });
  }

  async function refreshSubscription(targetUrl = apiUrl) {
    try {
      const emailParam = subEmail.trim()
        ? `&email=${encodeURIComponent(subEmail.trim().toLowerCase())}`
        : '';
      const res = await fetch(
        `${targetUrl.replace(/\/$/, '')}/api/takkit/subscription?device_id=${encodeURIComponent(deviceId)}${emailParam}`
      );
      if (res.ok) {
        const data = await res.json();
        setSubscription(data);
        localStorage.setItem('takkit_subscription', JSON.stringify(data));
      }
    } catch {
      // garde l'état local
    }
  }
  const [eventTheme, setEventTheme] = useState<{
    theme_id: string;
    title: string;
    subtitle: string;
    badge_text: string;
    wallpaper_url: string;
    gradient_from: string;
    gradient_to: string;
    accent_color: string;
  }>(() => {
    try {
      const raw = localStorage.getItem('takkit_event_theme');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {
      theme_id: 'default',
      title: 'Bienvenue dans Takkit',
      subtitle: 'Commençons par analyser votre appareil en profondeur.',
      badge_text: 'Protection active',
      wallpaper_url: '',
      gradient_from: '#1e1b4b',
      gradient_to: '#4c1d95',
      accent_color: '#38BDF8',
    };
  });

  const [threatsBaseCount, setThreatsBaseCount] = useState<number | null>(null);

  async function syncWithTonssProtectCloud(targetUrl = apiUrl) {
    try {
      const res = await fetch(`${targetUrl.replace(/\/$/, '')}/api/takkit/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: deviceId,
          email: subEmail.trim().toLowerCase(),
          platform: getClientPlatform(),
          app_version: '1.0.0',
          scanned_count: scannedCount,
          threats_found: findings.length,
          strict_firewall: strictFirewall,
          background_mode: backgroundProtection,
        }),
      });
      if (!res.ok) {
        setCloudStatus('offline');
        return;
      }
      const data = await res.json();
      setCloudStatus(data.cloud_status === 'connected' ? 'connected' : 'offline');
      if (typeof data.threats_count === 'number') {
        setThreatsBaseCount(data.threats_count);
      }
      if (data.theme?.title) {
        setEventTheme(data.theme);
        localStorage.setItem('takkit_event_theme', JSON.stringify(data.theme));
      }
      if (data.subscription && (data.subscription.active || subEmail.trim())) {
        setSubscription(data.subscription);
        localStorage.setItem('takkit_subscription', JSON.stringify(data.subscription));
      }
    } catch {
      setCloudStatus('offline');
    }
  }

  async function fetchEventTheme(targetUrl = apiUrl) {
    try {
      const res = await fetch(`${targetUrl.replace(/\/$/, '')}/api/takkit/theme`);
      if (res.ok) {
        const data = await res.json();
        if (data?.title) {
          setEventTheme(data);
          localStorage.setItem('takkit_event_theme', JSON.stringify(data));
        }
      }
    } catch {
      // garde le thème en cache
    }
  }

  useEffect(() => { localStorage.setItem('takkit_sounds', String(soundEnabled)); }, [soundEnabled]);
  useEffect(() => { localStorage.setItem('takkit_auto_update', String(autoUpdate)); }, [autoUpdate]);
  useEffect(() => { localStorage.setItem('takkit_beta_updates', String(betaUpdates)); }, [betaUpdates]);
  useEffect(() => { localStorage.setItem('takkit_protected_langs', JSON.stringify(protectedLangs)); }, [protectedLangs]);
  useEffect(() => { localStorage.setItem('takkit_deep_docs', String(deepDocScan)); }, [deepDocScan]);
  useEffect(() => { localStorage.setItem('takkit_scan_modules', JSON.stringify(scanModules)); }, [scanModules]);
  useEffect(() => { localStorage.setItem('takkit_notify_threats', String(notifyThreats)); }, [notifyThreats]);
  useEffect(() => { localStorage.setItem('takkit_notify_reminders', String(notifyReminders)); }, [notifyReminders]);
  useEffect(() => { localStorage.setItem('takkit_menu_icon', String(showMenuBarIcon)); }, [showMenuBarIcon]);
  useEffect(() => {
    localStorage.setItem('takkit_exclusions_map', JSON.stringify(exclusionsByModule));
  }, [exclusionsByModule]);

  async function addExclusionFolder() {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === 'string' && selected) {
        setExclusionsByModule((prev) => {
          const curr = prev[exclusionModule] ?? [];
          if (curr.includes(selected)) return prev;
          return { ...prev, [exclusionModule]: [...curr, selected] };
        });
      }
    } catch {
      // ignore picker cancel
    }
  }

  async function verifyDiskAccess() {
    setDiskAccessStatus('Ouverture des réglages système...');
    try {
      await invoke('open_full_disk_access_settings');
      const paths = await invoke<string[]>('get_quick_scan_paths');
      setDiskAccessStatus(
        `Réglages ouverts — autorisez Takkit dans Accès complet au disque (${paths.length} zones prêtes).`
      );
    } catch {
      setDiskAccessStatus(
        'Impossible d’ouvrir automatiquement les réglages. Ouvrez Réglages Système > Confidentialité et sécurité > Accès complet au disque.'
      );
    }
  }

  useEffect(() => {
    localStorage.setItem('takkit_bg_protection', String(backgroundProtection));
    invoke('set_background_mode', { enabled: backgroundProtection }).catch(() => {});
  }, [backgroundProtection]);

  useEffect(() => {
    localStorage.setItem('takkit_scan_schedule', scanSchedule);
  }, [scanSchedule]);

  async function runSilentBackgroundWatch() {
    if (scanning) return;
    try {
      const paths = await invoke<string[]>('get_quick_scan_paths');
      const allFiles: ScannedFile[] = [];
      for (const zonePath of paths) {
        try {
          const zoneFiles = await invoke<ScannedFile[]>('scan_directory', { dirPath: zonePath });
          allFiles.push(...zoneFiles);
        } catch {
          // ignore
        }
      }
      const detected: ThreatFinding[] = allFiles
        .filter((f) => f.local_suspicious)
        .map((f) => ({
          ...f,
          threat_name: f.local_reason ?? 'Fichier ou document suspect détecté',
          risk: 'élevé',
        }));
      setScannedCount(allFiles.length);
      if (detected.length > 0) {
        setFindings(detected);
      if (soundEnabled) {
        playChime(detected.length > 0 ? 'alert' : 'ok');
      }
      if (notifyThreats && detected.length > 0 && typeof Notification !== 'undefined') {
        if (Notification.permission === 'granted') {
          new Notification('Takkit Antivirus', {
            body: `${detected.length} menace(s) détectée(s) lors de l’analyse.`,
          });
        } else if (Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
      }
      }
      setLastScanAt(
        new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      );
      setLastScannedTarget('Protection automatique en arrière-plan');
      localStorage.setItem('takkit_last_auto_scan', String(Date.now()));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!backgroundProtection) return;
    const intervalMs = scanSchedule === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

    const checkSchedule = () => {
      if (scanSchedule !== 'manual') {
        const last = Number(localStorage.getItem('takkit_last_auto_scan') ?? '0');
        if (Date.now() - last >= intervalMs) {
          runSilentBackgroundWatch();
        }
      }
    };

    checkSchedule();
    const scheduleTimer = setInterval(checkSchedule, 60_000);
    const realtimeTimer = setInterval(() => {
      if (!scanning && hasValidAccess && protectionPrefs.realtime) {
        runSilentBackgroundWatch();
      }
    }, 45_000);
    return () => {
      clearInterval(scheduleTimer);
      clearInterval(realtimeTimer);
    };
  }, [backgroundProtection, scanSchedule, scanning, hasValidAccess, protectionPrefs.realtime]);

  useEffect(() => {
    if (lastScanAt) {
      localStorage.setItem('takkit_last_scan_at', lastScanAt);
    }
    localStorage.setItem('takkit_threats_count', String(findings.length));
  }, [lastScanAt, findings.length]);

  useEffect(() => {
    const sendDesktopNotif = (key: string, title: string, body: string) => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const lastSent = Number(localStorage.getItem(`takkit_notif_${key}`) ?? '0');
      if (Date.now() - lastSent < 3600_000) return;
      localStorage.setItem(`takkit_notif_${key}`, String(Date.now()));
      new Notification(title, { body });
    };

    const evaluateAlerts = async () => {
      try {
        const stats = await invoke<{ disk_free: string; ram_free: string }>('get_tray_system_stats');
        const parseGb = (s: string) => {
          const m = s.replace(',', '.').match(/([\d.]+)/);
          return m ? Number(m[1]) : NaN;
        };
        const diskGb = parseGb(stats.disk_free);
        const diskLimit = parseGb(notifPrefs.diskThreshold);
        if (!Number.isNaN(diskGb) && !Number.isNaN(diskLimit) && diskGb < diskLimit) {
          sendDesktopNotif(
            'disk',
            'Takkit — Espace disque faible',
            `Il reste ${stats.disk_free} sur votre disque (seuil : ${notifPrefs.diskThreshold}).`
          );
        }

        const ramGb = parseGb(stats.ram_free);
        if (notifPrefs.lowRamAlert && !Number.isNaN(ramGb) && ramGb < 1.5) {
          sendDesktopNotif(
            'ram',
            'Takkit — Mémoire vive faible',
            `Mémoire disponible : ${stats.ram_free}. Pensez à libérer de la RAM.`
          );
        }

        const trash = await invoke<TrashInfo>('inspect_system_trash');
        const trashLimitGb = parseGb(notifPrefs.trashThreshold);
        if (!Number.isNaN(trashLimitGb) && trash.size_mb / 1024 > trashLimitGb) {
          sendDesktopNotif(
            'trash',
            'Takkit — Corbeille volumineuse',
            `Votre corbeille contient ${trash.size_mb} Mo (seuil : ${notifPrefs.trashThreshold}).`
          );
        }

        if (notifyReminders && !assistantSilent) {
          const lastScan = Number(localStorage.getItem('takkit_last_auto_scan') ?? '0');
          const freqMs =
            notifPrefs.remindFreq === 'Tous les jours'
              ? 86_400_000
              : notifPrefs.remindFreq === 'Tous les mois'
                ? 30 * 86_400_000
                : 7 * 86_400_000;
          if (Date.now() - lastScan >= freqMs) {
            sendDesktopNotif(
              'reminder',
              'Takkit — Rappel d’analyse',
              'Pensez à lancer une analyse intelligente pour vérifier votre appareil.'
            );
          }
        }
      } catch {
        // ignore background notification errors
      }
    };

    const timer = setInterval(evaluateAlerts, 120_000);
    return () => clearInterval(timer);
  }, [notifyReminders, notifPrefs, assistantSilent]);

  async function handleCheckLink() {
    if (!linkInput.trim()) return;
    setCheckingLink(true);
    try {
      const res = await invoke<LinkCheckResult>('check_link_safety', { url: linkInput });
      setLinkResult(res);
    } finally {
      setCheckingLink(false);
    }
  }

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
    fetchEventTheme();
    refreshSubscription();
    syncWithTonssProtectCloud();
    const syncTimer = setInterval(() => {
      syncWithTonssProtectCloud();
    }, 5 * 60_000);
    loadTrash();
    loadApps();
    loadOptimization();

    const unlistenPromise = listen<string>('menu-action', (event) => {
      switch (event.payload) {
        case 'open_settings':
          setTab('settings');
          break;
        case 'open_disk_access':
          setTab('settings');
          setSettingsTab('disk');
          break;
        case 'open_updates':
          setTab('updates');
          handleCheckUpdates();
          break;
        case 'about_takkit':
          setTab('updates');
          break;
        case 'scan_quick':
          runQuickSystemScan();
          break;
        case 'scan_folder':
          runManualScan(true);
          break;
        case 'scan_file':
          runManualScan(false);
          break;
        case 'nav_dashboard':
          setTab('dashboard');
          break;
        case 'nav_malicious':
          setTab('malicious');
          break;
        case 'nav_quarantine':
          setTab('quarantine');
          break;
        case 'nav_privacy':
          setTab('privacy');
          break;
        case 'nav_optimization':
          setTab('optimization');
          break;
        case 'nav_maintenance':
          setTab('maintenance');
          break;
        case 'nav_trash':
          setTab('trash');
          break;
        case 'nav_uninstall':
          setTab('uninstall');
          break;
        case 'nav_telescope':
          setTab('telescope');
          break;
        case 'nav_shredder':
          setTab('shredder');
          break;
        case 'nav_firewall':
          setTab('firewall');
          break;
        case 'nav_next': {
          const order: Tab[] = [
            'dashboard', 'scan', 'malicious', 'firewall', 'quarantine', 'privacy',
            'optimization', 'maintenance', 'trash', 'uninstall', 'updates',
            'telescope', 'shredder', 'settings',
          ];
          setTab((curr) => order[(order.indexOf(curr) + 1) % order.length]);
          break;
        }
        case 'nav_prev': {
          const order: Tab[] = [
            'dashboard', 'scan', 'malicious', 'firewall', 'quarantine', 'privacy',
            'optimization', 'maintenance', 'trash', 'uninstall', 'updates',
            'telescope', 'shredder', 'settings',
          ];
          setTab((curr) => order[(order.indexOf(curr) - 1 + order.length) % order.length]);
          break;
        }
      }
    });

    return () => {
      clearInterval(syncTimer);
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  async function loadOptimization() {
    setLoadingOptimization(true);
    try {
      const report = await invoke<OptimizationReport>('list_optimization_items');
      setOptimization(report);
    } finally {
      setLoadingOptimization(false);
    }
  }

  async function handleToggleAgent(agent: LaunchAgentItem) {
    setBusyPath(agent.path);
    try {
      const updated = await invoke<LaunchAgentItem>('toggle_launch_agent', {
        agentPath: agent.path,
      });
      setOptimization((prev) =>
        prev
          ? {
              ...prev,
              launch_agents: prev.launch_agents.map((a) =>
                a.path === agent.path ? updated : a
              ),
            }
          : prev
      );
    } finally {
      setBusyPath(null);
    }
  }

  async function handleQuitProcess(proc: ProcessItem) {
    if (!window.confirm(`Fermer le processus "${proc.name}" (PID ${proc.pid}) ?`)) return;
    setBusyPath(String(proc.pid));
    try {
      await invoke('quit_process', { pid: proc.pid });
      setOptimization((prev) =>
        prev
          ? { ...prev, processes: prev.processes.filter((p) => p.pid !== proc.pid) }
          : prev
      );
    } finally {
      setBusyPath(null);
    }
  }

  const MAINTENANCE_TASKS = [
    {
      id: 'free_ram',
      title: 'Libérer de la RAM',
      desc: 'Il n’est pas rare que la mémoire vive soit saturée. Takkit retire les éléments inutiles de la mémoire pour faire de la place.',
      tips: ['Votre système semble lent', 'Vous devez ouvrir une application lourde'],
    },
    {
      id: 'tmp_cleanup',
      title: 'Libérer l’espace purgeable',
      desc: 'Votre système peut accumuler de nombreux fichiers purgeables sur votre disque. Prenez le contrôle et libérez cet espace en un clic.',
      tips: ['Libère les fichiers temporaires et purgeables', 'Cette opération peut prendre quelques instants'],
    },
    {
      id: 'logs_cleanup',
      title: 'Exécuter des scripts de maintenance',
      desc: 'Cette tâche se compose de différents scripts qui vident les historiques du système, suppriment les éléments temporaires et exécutent différentes mesures d’optimisation.',
      tips: ['Tâches légères et efficaces qui peuvent être exécutées quotidiennement'],
    },
    {
      id: 'dns_flush',
      title: 'Vider le cache DNS',
      desc: 'Votre système conserve un cache local des adresses réseau résolues pendant une durée définie. Réinitialisez-le immédiatement après un changement de réseau ou de serveur.',
      tips: [
        'Impossibilité de se connecter à certains sites Web',
        'Ralentissements aléatoires du réseau',
        'À utiliser si des problèmes similaires surviennent',
      ],
    },
    {
      id: 'font_cache',
      title: 'Accélérer Mail',
      desc: 'Réindexez la base de données générale de votre application Mail pour améliorer les performances de la boîte de réception et la vitesse des recherches. Cette procédure n’a aucune incidence sur vos e-mails.',
      tips: [
        'Recherche lente dans l’application Mail',
        'Divers problèmes liés aux boîtes aux lettres',
        'Utilisation occasionnelle recommandée',
      ],
    },
    {
      id: 'spotlight_status',
      title: 'Réindexer Spotlight',
      desc: 'Cette tâche lance une réindexation complète du moteur de recherche principal de votre appareil afin d’améliorer ses performances et sa précision.',
      tips: [
        'Ralentissement général des performances de recherche',
        'Éléments existants pourtant introuvables dans Spotlight',
        'À n’utiliser que de façon très occasionnelle, car cette tâche prend beaucoup de temps',
      ],
    },
    {
      id: 'disk_info',
      title: 'Réparer les autorisations du disque',
      desc: 'Vérifiez et réparez instantanément les fichiers endommagés et les autorisations de dossier dans l’ensemble du système pour permettre le bon fonctionnement de vos applications. Cette fonction est très utile en cas de problème d’accès.',
      tips: [
        'Dysfonctionnement des applications',
        'Impossibilité de déplacer ou de supprimer des fichiers',
        'Utilisation occasionnelle recommandée',
      ],
    },
    {
      id: 'launch_services',
      title: 'Nettoyer les instantanés Time Machine',
      desc: 'Activez cette fonctionnalité pour réduire de façon avancée la taille de vos sauvegardes Time Machine, sans risque pour la qualité et la quantité des données réellement sauvegardées.',
      tips: ['Utilisez cette fonctionnalité pour réduire la taille de vos sauvegardes'],
    },
  ];

  const [maintenanceTimestamps, setMaintenanceTimestamps] = useState<Record<string, string>>({});

  async function handleRunMaintenanceTask(taskId: string) {
    setRunningTaskId(taskId);
    try {
      const msg = await invoke<string>('run_maintenance_task', { taskId });
      setMaintenanceResults((prev) => ({ ...prev, [taskId]: msg }));
      const nowStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      setMaintenanceTimestamps((prev) => ({ ...prev, [taskId]: `aujourd’hui à ${nowStr}` }));
    } catch (err) {
      setMaintenanceResults((prev) => ({
        ...prev,
        [taskId]: typeof err === 'string' ? err : 'Erreur lors de l’exécution.',
      }));
    } finally {
      setRunningTaskId(null);
    }
  }

  async function handleRunAllMaintenance() {
    setMaintenanceLoaded(true);
    for (const task of MAINTENANCE_TASKS) {
      await handleRunMaintenanceTask(task.id);
    }
  }

  async function loadApps() {
    setLoadingApps(true);
    try {
      const list = await invoke<InstalledApp[]>('list_installed_apps');
      setApps(list);
      setAppsLoaded(true);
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
    cancelPrivacyRef.current = false;
    setPrivacyMessage(null);
    setPrivacyScanning(true);
    setPrivacyProgress(18);
    setPrivacyTarget('Safari & historiques de navigation');
    try {
      const items = await invoke<PrivacyItem[]>('audit_privacy_items');
      const targets = items.length > 0 ? items.map((i) => i.label) : ['Caches système', 'Cookies & traceurs', 'Chrome / Brave'];
      for (let i = 0; i < targets.length; i++) {
        if (cancelPrivacyRef.current) return;
        setPrivacyTarget(targets[i]);
        setPrivacyProgress(30 + Math.round(((i + 1) / targets.length) * 65));
        await new Promise((r) => setTimeout(r, 260));
      }
      if (!cancelPrivacyRef.current) {
        setPrivacyItems(items);
        setPrivacyLoaded(true);
        setPrivacyProgress(100);
        if (soundEnabled) playChime('ok');
      }
    } finally {
      setPrivacyScanning(false);
    }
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
    setBusyPath('trash');
    setTrashMessage(null);
    try {
      const info = await invoke<TrashInfo>('inspect_system_trash');
      setTrashInfo(info);
      setTrashAnalyzed(true);
    } catch (err) {
      setTrashMessage(
        typeof err === 'string' ? err : 'Impossible d’analyser la corbeille système.'
      );
    } finally {
      setBusyPath(null);
    }
  }

  async function handleEmptyTrash() {
    setBusyPath('trash');
    setTrashMessage(null);
    try {
      const count = await invoke<number>('empty_system_trash');
      const info = await invoke<TrashInfo>('inspect_system_trash');
      setTrashInfo(info);
      setTrashAnalyzed(true);
      setTrashMessage(
        count > 0
          ? `Corbeille vidée (${count} élément(s) supprimé(s)).`
          : info.item_count === 0
            ? 'Corbeille système vidée avec succès.'
            : 'Certains éléments protégés n’ont pas pu être supprimés.'
      );
      if (soundEnabled) playChime('ok');
    } catch (err) {
      setTrashMessage(
        typeof err === 'string'
          ? err
          : 'Impossible de vider la corbeille (vérifiez les autorisations).'
      );
    } finally {
      setBusyPath(null);
    }
  }

  async function loadTelescope() {
    cancelTelescopeRef.current = false;
    setLoadingTelescope(true);
    setTelescopeProgress(20);
    try {
      const report = await invoke<TelescopeReport>('get_system_telescope');
      setTelescopeProgress(75);
      await new Promise((r) => setTimeout(r, 320));
      if (!cancelTelescopeRef.current) {
        setTelescope(report);
        setTelescopeProgress(100);
        if (soundEnabled) playChime('ok');
      }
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
    if (!shredTarget) {
      await pickFileToShred();
      return;
    }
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
    await syncWithTonssProtectCloud();
    setLastUpdateCheck(
      new Date().toLocaleString(appLang === 'en' ? 'en-US' : 'fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
    if (soundEnabled) playChime('ok');
    setCheckingUpdates(false);
  }

  async function analyzeFiles(
    paths: string[],
    mode: 'rapide' | 'manuelle',
    label: string,
    stayOnCurrentTab = false
  ) {
    cancelScanRef.current = false;
    setScanError(null);
    setScanMode(mode);
    setScanning(true);
    setScanProgress(5);
    setScannedCount(0);
    setFindings([]);
    setLastScannedTarget(label);
    setDashboardScanDone(false);
    setDashboardExecuted(false);
    setMaliciousScanDone(false);
    if (!stayOnCurrentTab) {
      setTab('scan');
    }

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
          const filteredZoneFiles = zoneFiles.filter(
            (f) => !allScanExclusions.some((ex) => f.path.startsWith(ex))
          );
          allFiles.push(...filteredZoneFiles);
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
      const DOC_EXT = new Set(['pdf', 'docm', 'xlsm', 'txt']);
      const includeDocs =
        deepDocScan && scanModules.attachments !== false && protectionPrefs.scanAttachments;
      const RISKY_EXT = new Set([
        'sh', 'command', 'py', 'php', 'js', 'ts',
        ...(protectionPrefs.scanDmg ? ['exe', 'dmg', 'pkg', 'apk'] : []),
        ...(protectionPrefs.scanArchives ? ['zip', 'rar', 'jar'] : []),
        ...(includeDocs ? ['pdf', 'docm', 'xlsm', 'txt'] : []),
      ]);

      if (mode === 'manuelle' || scanModules.malicious !== false) {
        for (const file of allFiles) {
          const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
          if (mode === 'rapide' && DOC_EXT.has(ext) && !includeDocs) {
            continue;
          }
          if (file.local_suspicious) {
            detected.push({
              ...file,
              threat_name: file.local_reason ?? 'Menace détectée localement',
              risk: 'élevé',
            });
          } else if (
            RISKY_EXT.has(ext) ||
            (protectionPrefs.depth >= 2 && !file.name.includes('.')) ||
            protectionPrefs.depth === 3
          ) {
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
      if (soundEnabled) {
        playChime(detected.length > 0 ? 'alert' : 'ok');
      }
      if (notifyThreats && detected.length > 0 && typeof Notification !== 'undefined') {
        if (Notification.permission === 'granted') {
          new Notification('Takkit Antivirus', {
            body: `${detected.length} menace(s) détectée(s) lors de l’analyse.`,
          });
        } else if (Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
      }
      setScannedFilesList(allFiles.slice(0, 80));
      setScanProgress(100);
      setCurrentTarget('Analyse terminée');
      const nowTime = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setLastScanAt(nowTime);
      if (statsCollect) {
        setScanHistory((prev) => [
          {
            id: `${Date.now()}`,
            date: `${new Date().toLocaleDateString('fr-FR')} ${nowTime}`,
            mode: mode === 'rapide' ? 'Rapide' : 'Manuelle',
            target: label,
            scanned: allFiles.length,
            threats: detected.length,
          },
          ...prev.slice(0, 29),
        ]);
      }

      // Envoi automatique du rapport vers SOC · Tonss Production (si partage activé)
      if (statsShare) {
        fetch(`${apiUrl.replace(/\/$/, '')}/api/takkit/reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            device_id: deviceId,
            email: subEmail.trim().toLowerCase() || null,
            platform: getClientPlatform(),
            scan_mode: mode === 'rapide' ? 'Rapide' : 'Manuelle',
            target: label,
            scanned_count: allFiles.length,
            threats_count: detected.length,
            findings: detected.map((d) => ({
              name: d.name,
              path: d.path,
              threat_name: d.threat_name,
              risk: d.risk,
            })),
          }),
        }).catch(() => {});
      }

      if (stayOnCurrentTab && tab === 'dashboard' && !cancelScanRef.current) {
        invoke<TrashInfo>('scan_trash')
          .then((info) => {
            setTrashInfo(info);
            setTrashAnalyzed(true);
          })
          .catch(() => {});
        setDashboardScanDone(true);
      } else if (stayOnCurrentTab && tab === 'malicious' && !cancelScanRef.current) {
        setMaliciousScanDone(true);
      }
    } catch (err) {
      setScanError(
        typeof err === 'string' ? err : 'Impossible d’analyser la cible sélectionnée.'
      );
    } finally {
      setScanning(false);
    }
  }

  async function continueDashboardExecution() {
    setShowCloseAppsModal(false);
    setDashboardExecuting(true);
    setDashboardExecStep('nettoyage');
    setDashboardPerfSubStep(0);
    setDashboardCleanedMb(trashInfo.size_mb);
    setDashboardExecProgress(24);

    try {
      await new Promise((r) => setTimeout(r, 420));
      if (cancelExecRef.current) return;

      if (scanModules.trash !== false && scanModules.system !== false) {
        await invoke('empty_system_trash').catch(() => {});
        setTrashInfo({ item_count: 0, size_mb: 0 });
      }
      setDashboardExecStep('protection');
      setDashboardExecProgress(48);

      await new Promise((r) => setTimeout(r, 420));
      if (cancelExecRef.current) return;

      setDashboardExecStep('performances');
      setDashboardPerfSubStep(0);
      setDashboardExecProgress(62);
      if (scanModules.performance !== false) {
        await invoke('run_maintenance_task', { taskId: 'launch_services' }).catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 450));
      if (cancelExecRef.current) return;

      setDashboardPerfSubStep(1);
      setDashboardExecProgress(78);
      if (scanModules.performance !== false) {
        await invoke('run_maintenance_task', { taskId: 'dns_flush' }).catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 420));
      if (cancelExecRef.current) return;

      setDashboardPerfSubStep(2);
      setDashboardExecProgress(92);
      await invoke('run_maintenance_task', { taskId: 'disk_info' }).catch(() => {});
      await new Promise((r) => setTimeout(r, 380));
      if (cancelExecRef.current) return;

      setDashboardPerfSubStep(3);
      setDashboardExecStep('done');
      setDashboardExecProgress(100);
      setDashboardExecuted(true);
      if (soundEnabled) playChime('ok');
    } finally {
      setDashboardExecuting(false);
    }
  }

  async function startDashboardExecution() {
    cancelExecRef.current = false;
    setDashboardExecuting(true);
    setDashboardExecStep('nettoyage');
    setDashboardExecProgress(12);
    try {
      const running = await invoke<Array<{ name: string; pid: number }>>(
        'list_running_cleanup_apps'
      ).catch(() => []);
      if (running.length > 0) {
        setAppsToCloseModal(running);
        setShowCloseAppsModal(true);
        return;
      }
    } catch {
      // ignore detection error and continue cleanup
    }
    await continueDashboardExecution();
  }

  async function runQuickSystemScan() {
    try {
      const rawPaths = await invoke<string[]>('get_quick_scan_paths');
      const paths = rawPaths.filter((p) => {
        const lower = p.toLowerCase();
        if (systemSubItems.downloads === false && lower.endsWith('downloads')) return false;
        if (systemSubItems.user_cache === false && lower.includes('library/caches')) return false;
        return true;
      });
      if (paths.length === 0) {
        setScanError('Aucun dossier système accessible pour l’analyse rapide.');
        setTab('scan');
        return;
      }
      await analyzeFiles(
        paths,
        'rapide',
        'Système complet (zones critiques)',
        tab === 'dashboard' || tab === 'malicious'
      );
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

  const sidebarSections: Array<{
    title: string;
    items: Array<{
      id: Tab;
      label: string;
      icon: typeof LayoutDashboard;
      badge?: number;
    }>;
  }> = [
    {
      title: t.general,
      items: [
        { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
        { id: 'scan', label: t.scan, icon: Radar },
      ],
    },
    {
      title: t.protection,
      items: [
        { id: 'malicious', label: t.malicious, icon: Bug, badge: findings.length },
        { id: 'firewall', label: t.firewall, icon: GlobeLock },
        { id: 'vpn', label: t.vpn, icon: Shield },
        { id: 'quarantine', label: t.quarantine, icon: Lock, badge: quarantined.length },
        { id: 'privacy', label: t.privacy, icon: EyeOff },
      ],
    },
    {
      title: t.performance,
      items: [
        { id: 'optimization', label: t.optimization, icon: SlidersHorizontal },
        { id: 'maintenance', label: t.maintenance, icon: Wrench },
      ],
    },
    {
      title: t.cleanup,
      items: [
        { id: 'trash', label: t.trash, icon: Trash },
        { id: 'uninstall', label: t.uninstall, icon: PackageX },
        { id: 'updates', label: t.updates, icon: RefreshCw },
      ],
    },
    {
      title: t.filesTools,
      items: [
        { id: 'telescope', label: t.telescope, icon: Telescope },
        { id: 'shredder', label: t.shredder, icon: Flame },
        { id: 'settings', label: t.settings, icon: Settings },
      ],
    },
  ];

  return (
    <div
      className="glass-canvas flex h-screen w-screen flex-col overflow-hidden text-[#F8FAFC] md:flex-row"
      style={
        eventTheme.wallpaper_url
          ? {
              backgroundImage: `linear-gradient(rgba(11,13,18,0.72), rgba(11,13,18,0.88)), url(${eventTheme.wallpaper_url})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      {/* Barre supérieure mobile (APK / petits écrans) */}
      <header className="glass-panel flex items-center justify-between border-b border-white/[0.08] px-4 py-3 md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Menu"
            className="rounded-lg border border-white/10 bg-white/[0.05] p-1.5 text-zinc-200 hover:bg-white/10"
          >
            {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <img
            src="./logo-takkit.svg"
            alt="Logo Takkit Antivirus"
            className="h-7 w-7 shrink-0 object-contain"
          />
          <div>
            <p className="text-sm font-bold leading-none text-white">Takkit</p>
            <p className="text-[10px] text-zinc-400">TonssProtect Engine</p>
          </div>
        </div>
        {isProtected ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            {t.protected}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#EF4444]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
            {findings.length} {t.alerts}
          </span>
        )}
      </header>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Barre latérale gauche fixe (220px) / tiroir mobile */}
      <aside
        className={`glass-panel fixed inset-y-0 left-0 z-40 flex w-[235px] shrink-0 flex-col justify-between border-r border-white/[0.08] transition-transform duration-200 md:static md:w-[220px] md:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-[#232836] px-4 py-4">
            <div className="flex items-center gap-3">
              <img
                src="./logo-takkit.svg"
                alt="Logo Takkit Antivirus"
                className="h-9 w-9 shrink-0 object-contain"
              />
              <div>
                <p className="text-sm font-bold tracking-wide text-white">Takkit</p>
                <p className="text-[11px] font-medium text-zinc-400">
                  TonssProtect Engine
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {isProtected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981] shadow-[0_0_12px_rgba(16,185,129,0.2)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  {t.protected}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                  {findings.length} {t.alerts}
                </span>
              )}

              {hasValidAccess ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  {subscription.email && subscription.active
                    ? subscription.plan === 'monthly'
                      ? `Mensuel · ${subscription.days_remaining}j`
                      : subscription.plan === 'yearly'
                        ? `Annuel · ${subscription.days_remaining}j`
                        : `Essai · ${subscription.days_remaining}j`
                    : `Essai · ${localTrialDaysLeft}j`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                  Expiré
                </span>
              )}
            </div>
          </div>

          <nav className="flex-1 space-y-3 overflow-y-auto px-2 py-3">
            {sidebarSections.map((section) => (
              <div key={section.title}>
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {section.title}
                </p>
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-r-lg border-l-2 px-3 py-1.5 text-[12.5px] font-medium transition-all duration-150 ${
                          active
                            ? 'border-l-[#EAB308] bg-[#EAB308]/10 text-white'
                            : 'border-l-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? 'text-[#EF4444]' : 'text-zinc-500'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>

                        {typeof item.badge === 'number' && (
                          <span
                            className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              item.badge > 0
                                ? 'bg-[#EAB308]/20 text-[#EF4444]'
                                : 'bg-[#232836] text-zinc-400'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-[#232836] px-4 py-3 text-[11px] text-zinc-400">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Version</span>
            <span className="font-mono text-zinc-300">v1.0.0</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-zinc-500">
              <Cloud className="h-3 w-3" />
              Protection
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
                ? 'Active'
                : cloudStatus === 'checking'
                  ? 'Synchro...'
                  : 'Locale'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Abonnement</span>
            <span className="text-zinc-300">
              {!hasValidAccess
                ? 'Expiré'
                : subscription.email && subscription.active
                  ? subscription.plan === 'monthly'
                    ? `Mensuel (${subscription.days_remaining}j)`
                    : subscription.plan === 'yearly'
                      ? `Annuel (${subscription.days_remaining}j)`
                      : `Essai (${subscription.days_remaining}j)`
                  : `Gratuit (${localTrialDaysLeft}j)`}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Compte</span>
            {subscription.email ? (
              <button
                type="button"
                onClick={handleAccountLogout}
                className="font-medium text-zinc-300 hover:text-white"
              >
                Déconnexion
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setLoginError(null);
                  setShowLoginModal(true);
                }}
                className="font-semibold text-[#F59E0B] hover:text-amber-300"
              >
                Se connecter
              </button>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Base virus</span>
            <span className="text-zinc-300">
              {threatsBaseCount !== null ? `${threatsBaseCount} sig.` : 'À jour'}
            </span>
          </div>
        </div>
      </aside>

      {/* Zone principale droite */}
      <main className="flex-1 overflow-y-auto bg-transparent p-4 md:p-7">
        {/* MODAL CONNEXION COMPTE TAKKIT (POUR CHARGER ABONNEMENT MENSUEL / ANNUEL) */}
        {showLoginModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleAccountLogin}
              className="glass-elevated w-full max-w-sm space-y-4 rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">
                  Connexion à votre compte Takkit
                </h2>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  className="text-xs text-zinc-400 hover:text-white"
                >
                  Fermer
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                Connectez-vous pour charger votre abonnement Mensuel ou Annuel souscrit sur le site.
              </p>
              <input
                type="email"
                value={subEmail}
                onChange={(e) => setSubEmail(e.target.value)}
                placeholder="Adresse e-mail"
                className="w-full rounded-xl border border-white/[0.12] bg-[#0B0D12] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]"
              />
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Mot de passe"
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0B0D12] px-3.5 py-2.5 pr-10 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  aria-label={showLoginPassword ? 'Masquer' : 'Afficher'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-white"
                >
                  {showLoginPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              {loginError && (
                <p className="text-xs text-red-400">{loginError}</p>
              )}
              <button
                type="submit"
                disabled={loginLoading}
                className="w-full rounded-xl bg-[#EAB308] py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
              >
                {loginLoading ? 'Connexion...' : 'Se connecter'}
              </button>
              <button
                type="button"
                onClick={() =>
                  window.open(`${apiUrl.replace(/\/$/, '')}/takkit#abonnements`, '_blank')
                }
                className="w-full text-center text-[11px] text-zinc-400 hover:text-white"
              >
                Mot de passe oublié ? Réinitialiser sur le site
              </button>
            </form>
          </div>
        )}

        {/* VERROUILLAGE DES FONCTIONS AVANCÉES SI ESSAI OU ABONNEMENT EXPIRÉ */}
        {isPremiumLockedTab && (
          <div className="mx-auto max-w-xl rounded-2xl border border-red-500/35 bg-[#13161F]/90 p-8 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10 text-[#EAB308]" />
            <h2 className="text-lg font-bold text-white">
              Accès restreint — Essai ou abonnement expiré
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Votre période d’essai gratuit de 7 jours est terminée ou votre abonnement a expiré. L’analyse rapide reste disponible, mais les fonctions avancées (Pare-feu strict, Optimisation, Entretien, Télescope, Destructeur et réglages automatiques) nécessitent un abonnement actif.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowLoginModal(true)}
                className="rounded-xl bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#EF4444]"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => window.open(`${apiUrl.replace(/\/$/, '')}/takkit#abonnements`, '_blank')}
                className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.12]"
              >
                Renouveler sur le site vitrine
              </button>
            </div>
          </div>
        )}

        {/* VUE : TABLEAU DE BORD / ÉCRAN D'OUVERTURE */}
        {tab === 'dashboard' && (
          <div key="dashboard" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div
              className="relative flex min-h-[480px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
              style={{
                background: eventTheme.wallpaper_url
                  ? `linear-gradient(rgba(9,11,16,0.38), rgba(9,11,16,0.68)), url(${eventTheme.wallpaper_url}) center/cover no-repeat`
                  : `radial-gradient(circle at 50% 22%, rgba(255,255,255,0.12), transparent 55%), linear-gradient(145deg, ${eventTheme.gradient_from}, ${eventTheme.gradient_to})`,
              }}
            >
              {/* Barre supérieure : badge événement / Recommencer + titre + bouton Assistant */}
              <div className="flex w-full items-center justify-between">
                {scanning || dashboardExecuting ? (
                  <span className="w-28" />
                ) : dashboardScanDone ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDashboardScanDone(false);
                      setDashboardExecuted(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Recommencer
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isProtected ? 'bg-[#10B981]' : 'bg-[#EF4444]'
                      }`}
                    />
                    {eventTheme.badge_text}
                  </span>
                )}

                {(scanning || dashboardScanDone || dashboardExecuting) && (
                  <span className="text-xs font-medium tracking-wide text-zinc-200/90">
                    Analyse intelligente
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setTab('settings');
                    setSettingsTab('assistant');
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                >
                  <Bot className="h-3.5 w-3.5 text-sky-300" />
                  Assistant
                </button>
              </div>

              {scanning ? (
                <>
                  {/* Titre Examen en cours */}
                  <div className="mt-4 space-y-1.5">
                    <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                      Examen en cours…
                    </h1>
                    <p className="mx-auto max-w-md text-sm text-zinc-100/80">
                      Un instant, s’il vous plaît ! Je vais faire au plus vite.
                    </p>
                  </div>

                  {/* 3 piliers animés : Nettoyage / Protection / Performances */}
                  <div className="my-6 grid w-full max-w-2xl grid-cols-1 gap-6 sm:grid-cols-3">
                    {/* Pilier 1 : Nettoyage */}
                    <div className="flex flex-col items-center space-y-3 rounded-2xl border border-white/10 bg-black/20 p-5 backdrop-blur-md">
                      <div className="relative flex h-24 w-20 items-center justify-center rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 shadow-[0_14px_30px_rgba(37,99,235,0.4)]">
                        <HardDrive className="h-11 w-11 animate-pulse text-white" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white">Nettoyage</p>
                        <p className="text-xs text-zinc-200/80">
                          Recherche de fichiers inutiles…
                        </p>
                        <p className="text-[11px] font-medium text-sky-300">
                          {scanProgress < 35 ? 'Cache système' : 'Terminé'}
                        </p>
                      </div>
                    </div>

                    {/* Pilier 2 : Protection */}
                    <div className="flex flex-col items-center space-y-3 rounded-2xl border border-white/15 bg-black/25 p-5 shadow-[0_0_24px_rgba(16,185,129,0.18)] backdrop-blur-md">
                      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-b from-emerald-400 to-teal-600 shadow-[0_14px_30px_rgba(16,185,129,0.4)]">
                        <Fingerprint className="h-12 w-12 animate-pulse text-white" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white">Protection</p>
                        <p className="text-xs text-zinc-200/80">
                          Identification des menaces potentielles…
                        </p>
                        <p className="text-[11px] font-medium text-emerald-300">
                          {scannedCount > 0
                            ? `${scannedCount} fichiers analysés`
                            : 'Analyse active…'}
                        </p>
                      </div>
                    </div>

                    {/* Pilier 3 : Performances */}
                    <div className="flex flex-col items-center space-y-3 rounded-2xl border border-white/10 bg-black/20 p-5 backdrop-blur-md">
                      <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-b from-rose-400 to-pink-600 shadow-[0_14px_30px_rgba(234, 179, 8,0.4)]">
                        <Gauge className="h-12 w-12 animate-pulse text-white" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white">Performances</p>
                        <p className="text-xs text-zinc-200/80">
                          Identification des tâches adéquates…
                        </p>
                        <p className="text-[11px] font-medium text-rose-300">
                          {scanProgress >= 75 ? 'Vérification finale…' : 'En attente…'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Bouton circulaire Arrêter avec anneau de progression */}
                  <div className="flex items-center gap-4">
                    <div className="relative flex h-24 w-24 items-center justify-center">
                      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                        <circle
                          cx="48"
                          cy="48"
                          r="43"
                          fill="none"
                          stroke="rgba(255,255,255,0.18)"
                          strokeWidth="4"
                        />
                        <circle
                          cx="48"
                          cy="48"
                          r="43"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 43}
                          strokeDashoffset={
                            2 * Math.PI * 43 * (1 - Math.min(100, Math.max(0, scanProgress)) / 100)
                          }
                          className="transition-all duration-300"
                        />
                      </svg>
                      <button
                        type="button"
                        onClick={() => {
                          cancelScanRef.current = true;
                        }}
                        className="absolute flex h-[78px] w-[78px] items-center justify-center rounded-full bg-black/35 text-sm font-bold text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/50 active:scale-95"
                      >
                        Arrêter
                      </button>
                    </div>
                    <span className="text-xs font-semibold text-zinc-100/85">
                      {scanProgress}% · {scannedCount} fichiers
                    </span>
                  </div>
                </>
              ) : dashboardExecuting ? (
                <>
                  {/* Vue : Nettoyage ou Optimisation de votre système… */}
                  {dashboardExecStep === 'performances' || dashboardExecStep === 'done' ? (
                    <div className="my-6 grid w-full max-w-2xl grid-cols-1 items-center gap-8 sm:grid-cols-[180px_1fr]">
                      {/* Colonne gauche : icône Performances */}
                      <div className="flex flex-col items-center justify-center gap-4">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-b from-emerald-400/35 to-teal-600/35 opacity-60">
                          <Fingerprint className="h-9 w-9 text-emerald-200" />
                        </div>
                        <div className="flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-b from-rose-400 to-pink-600 shadow-[0_18px_40px_rgba(234, 179, 8,0.45)]">
                          <Gauge className="h-20 w-20 animate-pulse text-white" />
                        </div>
                      </div>

                      {/* Colonne droite : Optimisation de votre système… */}
                      <div className="space-y-4 text-left">
                        <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow">
                          Optimisation de votre système…
                        </h1>

                        <div className="space-y-2.5">
                          {/* Ligne 1 : Système */}
                          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-2.5 backdrop-blur-md">
                            <div className="flex items-center gap-3">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-b from-rose-400 to-pink-600 text-white">
                                <HardDrive className="h-4 w-4" />
                              </span>
                              <span className="text-xs font-medium text-white">Système</span>
                            </div>
                            <span className="flex items-center gap-2 text-xs text-zinc-200">
                              {dashboardCleanedMb.toFixed(1).replace('.', ',')} Mo
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            </span>
                          </div>

                          {/* Ligne 2 : Exécuter des scripts de maintenance */}
                          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-2.5 backdrop-blur-md">
                            <div className="flex items-center gap-3">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-b from-sky-400 to-blue-600 text-white">
                                <Wrench className="h-4 w-4" />
                              </span>
                              <span className="text-xs font-medium text-white">
                                Exécuter des scripts de maintenance
                              </span>
                            </div>
                            {dashboardPerfSubStep === 0 ? (
                              <span className="flex items-center gap-1.5 text-xs text-zinc-300">
                                Exécution…
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
                              </span>
                            ) : (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            )}
                          </div>

                          {/* Ligne 3 : Vider le cache DNS */}
                          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-2.5 backdrop-blur-md">
                            <div className="flex items-center gap-3">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-b from-cyan-400 to-sky-600 text-white">
                                <GlobeLock className="h-4 w-4" />
                              </span>
                              <span className="text-xs font-medium text-white">
                                Vider le cache DNS
                              </span>
                            </div>
                            {dashboardPerfSubStep === 1 ? (
                              <span className="flex items-center gap-1.5 text-xs text-zinc-300">
                                Exécution…
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
                              </span>
                            ) : dashboardPerfSubStep > 1 ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <span className="text-xs text-zinc-400">•••</span>
                            )}
                          </div>

                          {/* Ligne 4 : Libérer de la RAM */}
                          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-2.5 backdrop-blur-md">
                            <div className="flex items-center gap-3">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-b from-indigo-400 to-blue-600 text-white">
                                <SlidersHorizontal className="h-4 w-4" />
                              </span>
                              <span className="text-xs font-medium text-white">
                                Libérer de la RAM
                              </span>
                            </div>
                            {dashboardPerfSubStep === 2 ? (
                              <span className="flex items-center gap-1.5 text-xs text-zinc-300">
                                Exécution…
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
                              </span>
                            ) : dashboardPerfSubStep > 2 ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <span className="text-xs text-zinc-400">•••</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="my-6 flex w-full max-w-2xl flex-col items-center space-y-6">
                      <div className="space-y-1">
                        <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                          Nettoyage de votre système…
                        </h1>
                      </div>

                      <div className="w-full space-y-3 rounded-2xl border border-white/10 bg-black/20 p-5 text-left backdrop-blur-md">
                        {/* Ligne 1 : Nettoyage */}
                        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                          <div className="flex items-center gap-3.5">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 shadow">
                              <HardDrive className="h-5 w-5 text-white" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-white">Nettoyage</p>
                              <p className="text-xs text-zinc-300/80">
                                Nettoyage du cache et des fichiers inutiles
                              </p>
                            </div>
                          </div>
                          {dashboardExecStep === 'nettoyage' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          )}
                        </div>

                        {/* Ligne 2 : Protection */}
                        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                          <div className="flex items-center gap-3.5">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-b from-emerald-400 to-teal-600 shadow">
                              <Fingerprint className="h-5 w-5 text-white" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-white">Protection</p>
                              <p className="text-xs text-zinc-300/80">
                                Vérification de la sécurité active
                              </p>
                            </div>
                          </div>
                          {dashboardExecStep === 'protection' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                          ) : (
                            <span className="text-xs text-zinc-400">•••</span>
                          )}
                        </div>

                        {/* Ligne 3 : Performances */}
                        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                          <div className="flex items-center gap-3.5">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-b from-rose-400 to-pink-600 shadow">
                              <Gauge className="h-5 w-5 text-white" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-white">Performances</p>
                              <p className="text-xs text-zinc-300/80">
                                Tâches de maintenance et d’optimisation
                              </p>
                            </div>
                          </div>
                          <span className="text-xs text-zinc-400">•••</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bouton circulaire Arrêter */}
                  <div className="flex items-center gap-4">
                    <div className="relative flex h-24 w-24 items-center justify-center">
                      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                        <circle
                          cx="48"
                          cy="48"
                          r="43"
                          fill="none"
                          stroke="rgba(255,255,255,0.18)"
                          strokeWidth="4"
                        />
                        <circle
                          cx="48"
                          cy="48"
                          r="43"
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 43}
                          strokeDashoffset={
                            2 * Math.PI * 43 * (1 - Math.min(100, Math.max(0, dashboardExecProgress)) / 100)
                          }
                          className="transition-all duration-300"
                        />
                      </svg>
                      <button
                        type="button"
                        onClick={() => {
                          cancelExecRef.current = true;
                          setShowCloseAppsModal(false);
                          setDashboardExecuting(false);
                        }}
                        className="absolute flex h-[78px] w-[78px] items-center justify-center rounded-full bg-black/35 text-sm font-bold text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/50 active:scale-95"
                      >
                        Arrêter
                      </button>
                    </div>
                    <span className="text-xs font-semibold text-zinc-100/85">
                      {dashboardExecProgress}%
                    </span>
                  </div>

                  {/* Modale : Certaines applications doivent être fermées. */}
                  {showCloseAppsModal && appsToCloseModal.length > 0 && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
                      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#1B1E28]/95 p-6 text-left shadow-2xl backdrop-blur-xl">
                        <h3 className="text-base font-bold text-white">
                          Certaines applications doivent être fermées.
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                          Veuillez fermer les applications suivantes pour nettoyer les éléments associés :
                        </p>

                        <div className="mt-4 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-2.5">
                          {appsToCloseModal.map((appItem) => (
                            <div
                              key={appItem.pid}
                              className="flex items-center justify-between rounded-lg px-2.5 py-2 hover:bg-white/[0.05]"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-300">
                                  {appItem.name.slice(0, 1)}
                                </span>
                                <span className="text-xs font-medium text-white">
                                  {appItem.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  await invoke('quit_process', { pid: appItem.pid }).catch(() => {});
                                  const remaining = appsToCloseModal.filter(
                                    (a) => a.pid !== appItem.pid
                                  );
                                  setAppsToCloseModal(remaining);
                                  if (remaining.length === 0) {
                                    await continueDashboardExecution();
                                  }
                                }}
                                className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-white/20 hover:text-white"
                              >
                                Quitter
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="mt-5 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => {
                              continueDashboardExecution();
                            }}
                            className="rounded-lg border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/20 hover:text-white"
                          >
                            Ignorer
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              for (const appItem of appsToCloseModal) {
                                await invoke('quit_process', { pid: appItem.pid }).catch(() => {});
                              }
                              setAppsToCloseModal([]);
                              await continueDashboardExecution();
                            }}
                            className="rounded-lg bg-[#F59E0B] px-4 py-1.5 text-xs font-bold text-black shadow transition hover:bg-amber-400"
                          >
                            Tout fermer
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : dashboardExecuted ? (
                <>
                  {/* Écran final : Bravo ! */}
                  <div className="my-6 grid w-full max-w-2xl grid-cols-1 items-center gap-8 sm:grid-cols-[200px_1fr]">
                    {/* Visuel gauche Takkit */}
                    <div className="flex flex-col items-center justify-center">
                      <div className="relative flex h-44 w-44 items-center justify-center rounded-[36px] border border-white/20 bg-gradient-to-br from-rose-500/30 via-fuchsia-500/20 to-emerald-400/25 p-7 shadow-[0_24px_50px_rgba(0,0,0,0.45)] backdrop-blur-xl">
                        <img
                          src="./logo-takkit.svg"
                          alt="Logo Takkit Antivirus"
                          className="h-full w-full object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.5)]"
                        />
                        <span className="absolute -bottom-2 -right-2 flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/25 shadow-lg backdrop-blur-md">
                          <CheckCircle2 className="h-5 w-5 text-emerald-300" />
                        </span>
                      </div>
                    </div>

                    {/* Colonne droite : Bravo ! + 3 bilans */}
                    <div className="space-y-5 text-left">
                      <div>
                        <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                          Bravo !
                        </h1>
                        <p className="mt-1 text-sm text-zinc-200/85">
                          Votre appareil est en pleine forme.
                        </p>
                      </div>

                      <div className="space-y-4">
                        {/* Bilan 1 : Nettoyage */}
                        <div className="flex items-start gap-3.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 shadow">
                            <HardDrive className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              <span className="text-base font-bold text-white">
                                {dashboardCleanedMb.toFixed(1).replace('.', ',')} Mo
                              </span>
                            </div>
                            <p className="text-xs text-zinc-300/85">
                              Fichiers inutiles supprimés
                            </p>
                          </div>
                        </div>

                        {/* Bilan 2 : Protection / Analyse approfondie */}
                        <div className="flex items-start gap-3.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-emerald-400 to-teal-600 shadow">
                            <Fingerprint className="h-5 w-5 text-white" />
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              <span className="text-base font-bold text-white">
                                Analyse approfondie recommandée
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-zinc-300/85">
                              Aucune menace immédiate n’a été détectée, mais nous vous recommandons vivement de lancer une analyse approfondie.
                            </p>
                            <button
                              type="button"
                              onClick={() => runManualScan(true)}
                              className="rounded-lg border border-white/15 bg-black/35 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/55"
                            >
                              Lancer l’analyse approfondie
                            </button>
                          </div>
                        </div>

                        {/* Bilan 3 : Performances */}
                        <div className="flex items-start gap-3.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-rose-400 to-pink-600 shadow">
                            <Gauge className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              <span className="text-base font-bold text-white">
                                3 Tâches
                              </span>
                            </div>
                            <p className="text-xs text-zinc-300/85">
                              Les performances sont optimales
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pied de carte : Afficher l'historique */}
                  <div className="flex w-full items-center justify-start">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('scan');
                        setExpandedCard('history');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 transition hover:text-amber-200"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Afficher l’historique
                    </button>
                  </div>
                </>
              ) : dashboardScanDone ? (
                <>
                  {/* Titre Résumé après analyse */}
                  <div className="mt-4 space-y-1.5">
                    <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                      {dashboardExecuted
                        ? 'Tout est propre et sécurisé !'
                        : 'Bon, voilà ce que j’ai trouvé.'}
                    </h1>
                    <p className="mx-auto max-w-lg text-sm text-zinc-100/80">
                      {dashboardExecuted
                        ? 'Les tâches de nettoyage, de protection et d’optimisation ont été exécutées avec succès.'
                        : 'Toutes les tâches permettant de nettoyer, de sécuriser et d’optimiser votre appareil sont en attente. Exécutez-les toutes d’un seul coup !'}
                    </p>
                  </div>

                  {/* 3 piliers de résultats : Nettoyage / Protection / Performances */}
                  <div className="my-6 grid w-full max-w-2xl grid-cols-1 gap-6 sm:grid-cols-3">
                    {/* Pilier 1 : Nettoyage */}
                    <div className="flex flex-col items-center space-y-2.5 rounded-2xl border border-white/10 bg-black/20 p-5 backdrop-blur-md">
                      <div className="relative flex h-24 w-20 items-center justify-center rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 shadow-[0_14px_30px_rgba(37,99,235,0.4)]">
                        <HardDrive className="h-11 w-11 text-white" />
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <CheckCircle2 className="h-4 w-4 text-sky-400" />
                        <p className="text-sm font-bold text-white">Nettoyage</p>
                      </div>
                      <p className="text-xs text-zinc-200/75">
                        Supprimez les contenus inutiles
                      </p>
                      <div className="pt-1 text-3xl font-light tracking-tight text-sky-300">
                        {dashboardExecuted
                          ? '0,0'
                          : trashInfo.size_mb.toFixed(1).replace('.', ',')}{' '}
                        <span className="text-sm font-medium">Mo</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('trash')}
                        className="rounded-lg border border-white/15 bg-black/30 px-3 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-black/50 hover:text-white"
                      >
                        Voir les détails…
                      </button>
                    </div>

                    {/* Pilier 2 : Protection */}
                    <div className="flex flex-col items-center space-y-2.5 rounded-2xl border border-white/15 bg-black/25 p-5 shadow-[0_0_24px_rgba(16,185,129,0.16)] backdrop-blur-md">
                      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-b from-emerald-400 to-teal-600 shadow-[0_14px_30px_rgba(16,185,129,0.4)]">
                        <Fingerprint className="h-12 w-12 text-white" />
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        {findings.length === 0 ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <ShieldAlert className="h-4 w-4 text-rose-400" />
                        )}
                        <p className="text-sm font-bold text-white">Protection</p>
                      </div>
                      <p className="text-xs text-zinc-200/75">
                        Neutralisez les menaces potentielles
                      </p>
                      <div
                        className={`pt-1 text-3xl font-light tracking-tight ${
                          findings.length === 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {findings.length === 0 ? 'OK' : findings.length}
                      </div>
                      <p className="text-[11px] text-zinc-300/80">
                        {findings.length === 0
                          ? 'Aucune menace détectée'
                          : `${findings.length} menace(s) détectée(s)`}
                      </p>
                      {findings.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTab('scan')}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/20 px-3 py-1 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/30"
                        >
                          Voir les détails…
                        </button>
                      )}
                    </div>

                    {/* Pilier 3 : Performances */}
                    <div className="flex flex-col items-center space-y-2.5 rounded-2xl border border-white/10 bg-black/20 p-5 backdrop-blur-md">
                      <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-b from-rose-400 to-pink-600 shadow-[0_14px_30px_rgba(234, 179, 8,0.4)]">
                        <Gauge className="h-12 w-12 text-white" />
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <CheckCircle2 className="h-4 w-4 text-sky-400" />
                        <p className="text-sm font-bold text-white">Performances</p>
                      </div>
                      <p className="text-xs text-zinc-200/75">
                        Accélérez votre système
                      </p>
                      <div className="pt-1 text-3xl font-light tracking-tight text-sky-300">
                        {dashboardExecuted ? 0 : 3}
                      </div>
                      <p className="text-[11px] text-zinc-300/80">
                        {dashboardExecuted ? 'tâches exécutées' : 'tâches à exécuter'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('optimization')}
                        className="rounded-lg border border-white/15 bg-black/30 px-3 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-black/50 hover:text-white"
                      >
                        Voir les détails…
                      </button>
                    </div>
                  </div>

                  {/* Bouton circulaire Exécuter */}
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (dashboardExecuted) {
                          setDashboardScanDone(false);
                          setDashboardExecuted(false);
                          return;
                        }
                        if (findings.length > 0) {
                          setTab('scan');
                          return;
                        }
                        startDashboardExecution();
                      }}
                      className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#38BDF8] bg-black/35 text-sm font-bold text-white shadow-[0_0_28px_rgba(56,189,248,0.45)] backdrop-blur-md transition-all duration-200 hover:scale-105 active:scale-95"
                    >
                      {dashboardExecuted ? 'Terminé' : 'Exécuter'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Emblème central + Titre de bienvenue */}
                  <div className="my-6 flex flex-col items-center space-y-4">
                    <div className="relative flex h-32 w-32 items-center justify-center rounded-[32px] border border-white/20 bg-white/10 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.35)] backdrop-blur-xl">
                      <img
                        src="./logo-takkit.svg"
                        alt="Logo Takkit Antivirus"
                        className="h-full w-full object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                      />
                    </div>

                    <div className="space-y-2">
                      <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                        {eventTheme.title}
                      </h1>
                      <p className="mx-auto max-w-md text-sm text-zinc-100/85">
                        {eventTheme.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Bouton circulaire Analyser + Analyse manuelle */}
                  <div className="flex flex-col items-center gap-3">
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={runQuickSystemScan}
                      className="flex h-24 w-24 items-center justify-center rounded-full border-2 bg-black/30 text-sm font-bold text-white backdrop-blur-md transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-50"
                      style={{
                        borderColor: eventTheme.accent_color,
                        boxShadow: `0 0 32px ${eventTheme.accent_color}55`,
                      }}
                    >
                      Analyser
                    </button>
                    <button
                      type="button"
                      onClick={() => runManualScan(true)}
                      disabled={scanning}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md transition hover:bg-black/45 hover:text-white"
                    >
                      <FolderSearch className="h-3.5 w-3.5" />
                      Analyse manuelle
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <button
                type="button"
                onClick={() =>
                  setExpandedCard((curr) => (curr === 'scanned' ? null : 'scanned'))
                }
                className={`rounded-xl border p-5 text-left transition ${
                  expandedCard === 'scanned'
                    ? 'border-[#38BDF8] bg-[#13161F] shadow-[0_0_20px_rgba(56,189,248,0.18)]'
                    : 'border-[#232836] bg-[#13161F] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Fichiers analysés</span>
                  <Sparkles className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-2 text-2xl font-bold text-white">{scannedCount}</p>
                <p className="mt-1 truncate text-xs text-zinc-500">
                  {lastScannedTarget ?? 'Aucun scan effectué'} · Cliquer pour voir
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setExpandedCard((curr) => (curr === 'threats' ? null : 'threats'))
                }
                className={`rounded-xl border p-5 text-left transition ${
                  expandedCard === 'threats'
                    ? 'border-[#EAB308] bg-[#13161F] shadow-[0_0_20px_rgba(234, 179, 8,0.18)]'
                    : 'border-[#232836] bg-[#13161F] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Menaces bloquées</span>
                  <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
                </div>
                <p className="mt-2 text-2xl font-bold text-white">{blockedCount}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {quarantined.length} en quarantaine · Cliquer pour voir
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setExpandedCard((curr) => (curr === 'history' ? null : 'history'))
                }
                className={`rounded-xl border p-5 text-left transition ${
                  expandedCard === 'history'
                    ? 'border-[#10B981] bg-[#13161F] shadow-[0_0_20px_rgba(16,185,129,0.18)]'
                    : 'border-[#232836] bg-[#13161F] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Dernier scan</span>
                  <Clock className="h-4 w-4 text-[#10B981]" />
                </div>
                <p className="mt-2 text-2xl font-bold text-white">
                  {lastScanAt ?? '—'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {scanHistory.length} rapport(s) · Cliquer pour voir
                </p>
              </button>
            </div>

            {/* Panneau dépliable des rapports & suppression */}
            {expandedCard === 'scanned' && (
              <div className="glass-panel rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Rapport · Fichiers analysés ({scannedFilesList.length})
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Consultez les derniers fichiers vérifiés ou effacez ce rapport.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setScannedFilesList([]);
                      setScannedCount(0);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Vider le rapport
                  </button>
                </div>
                {scannedFilesList.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Aucun fichier dans ce rapport pour le moment.
                  </p>
                ) : (
                  <div className="max-h-64 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0D12]/70">
                    {scannedFilesList.map((file) => (
                      <div
                        key={file.path}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{file.name}</p>
                          <p className="truncate text-[11px] text-zinc-500">{file.path}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setScannedFilesList((prev) =>
                              prev.filter((f) => f.path !== file.path)
                            )
                          }
                          className="shrink-0 rounded-lg border border-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-red-500/40 hover:text-red-400"
                        >
                          Supprimer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {expandedCard === 'threats' && (
              <div className="glass-panel rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Rapport · Menaces bloquées ({findings.length + quarantined.length})
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Isolez ou supprimez définitivement les menaces détectées.
                    </p>
                  </div>
                  {quarantined.length > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        for (const q of quarantined) {
                          await handlePermanentDelete(q);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Tout supprimer
                    </button>
                  )}
                </div>
                {findings.length === 0 && quarantined.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Aucune menace détectée ni en quarantaine.
                  </p>
                ) : (
                  <div className="max-h-64 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0D12]/70">
                    {findings.map((item) => (
                      <div
                        key={item.path}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-red-300">
                            {item.threat_name}
                          </p>
                          <p className="truncate text-[11px] text-zinc-400">{item.path}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuarantine(item)}
                          className="shrink-0 rounded-lg bg-[#EAB308] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#EF4444]"
                        >
                          Isoler
                        </button>
                      </div>
                    ))}
                    {quarantined.map((q) => (
                      <div
                        key={q.quarantine_path}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{q.file_name}</p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {q.threat_name} · {q.quarantined_at}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRestore(q)}
                            className="rounded-lg border border-white/[0.1] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.08]"
                          >
                            Restaurer
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(q)}
                            className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {expandedCard === 'history' && (
              <div className="glass-panel rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Rapport · Historique des analyses ({scanHistory.length})
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Historique détaillé de vos analyses rapides et manuelles.
                    </p>
                  </div>
                  {scanHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setScanHistory([]);
                        setLastScanAt(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Effacer l’historique
                    </button>
                  )}
                </div>
                {scanHistory.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Aucun rapport d’analyse enregistré pour le moment.
                  </p>
                ) : (
                  <div className="max-h-64 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0D12]/70">
                    {scanHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white">
                            Analyse {entry.mode} · {entry.date}
                          </p>
                          <p className="truncate text-[11px] text-zinc-400">
                            {entry.target} · {entry.scanned} fichier(s) · {entry.threats} menace(s)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setScanHistory((prev) =>
                              prev.filter((item) => item.id !== entry.id)
                            )
                          }
                          className="shrink-0 rounded-lg border border-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-red-500/40 hover:text-red-400"
                        >
                          Supprimer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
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
                  Analyse rapide du système ou analyse manuelle d’un dossier / fichier
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={runQuickSystemScan}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
                >
                  <Radar className="h-4 w-4" />
                  Analyse rapide
                </button>
                <button
                  type="button"
                  onClick={() => runManualScan(true)}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#13161F] px-3.5 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600"
                >
                  <FolderSearch className="h-4 w-4 text-zinc-400" />
                  Dossier
                </button>
                <button
                  type="button"
                  onClick={() => runManualScan(false)}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#13161F] px-3.5 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600"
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
              <div className="flex flex-col items-center rounded-2xl border border-[#EAB308]/35 bg-[#13161F] px-8 py-12 text-center">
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
                      className="h-full rounded-full bg-gradient-to-r from-[#EAB308] to-[#EF4444] transition-all duration-200"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    cancelScanRef.current = true;
                  }}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg border border-[#232836] bg-[#0B0D12] px-4 py-2 text-xs font-medium text-zinc-300 hover:border-red-500/40 hover:text-red-400"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Arrêter l’analyse
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-2xl border border-[#232836] bg-[#13161F] px-6 py-14 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <p className="text-base font-semibold text-white">
                  {lastScanAt
                    ? `${scannedCount} fichier(s) analysé(s) · ${findings.length} menace(s)`
                    : 'Prêt pour l’analyse'}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  {lastScannedTarget ?? 'Choisissez Analyse rapide, Dossier ou Fichier.'}
                </p>
              </div>
            )}

            {/* Vérificateur de liens & documents */}
            <div className="glass-panel rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                    <Link2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Vérifier un lien ou un document
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Détecte les liens d’hameçonnage, téléchargements piégés et documents suspects
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => runManualScan(false)}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#0B0D12] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-600"
                >
                  <FileSearch className="h-3.5 w-3.5 text-zinc-400" />
                  Vérifier un document
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  type="url"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCheckLink();
                  }}
                  placeholder="Collez un lien suspect ici (ex: https://...)"
                  className="flex-1 rounded-xl border border-[#232836] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]/60"
                />
                <button
                  type="button"
                  onClick={handleCheckLink}
                  disabled={checkingLink || !linkInput.trim()}
                  className="rounded-xl bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444] disabled:opacity-50"
                >
                  {checkingLink ? 'Vérification...' : 'Vérifier le lien'}
                </button>
              </div>

              {linkResult && (
                <div
                  className={`mt-4 rounded-xl border p-3.5 text-xs ${
                    linkResult.safe
                      ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                      : 'border-red-500/40 bg-red-500/10 text-red-300'
                  }`}
                >
                  <p className="font-semibold">
                    {linkResult.safe
                      ? 'Lien sûr'
                      : `Attention · Risque ${linkResult.risk}`}
                  </p>
                  <p className="mt-1 opacity-90">{linkResult.reason}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VUE : FICHIERS MALVEILLANTS */}
        {tab === 'malicious' && (
          <div key="malicious" className="tab-enter mx-auto max-w-4xl space-y-6">
            {scanning ? (
              <div
                className="relative flex min-h-[480px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 25%, rgba(239,68,68,0.22), transparent 58%), linear-gradient(155deg, rgba(190,18,60,0.42), rgba(30,41,59,0.82))',
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="w-24" />
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Suppression des fichiers malveillants par Takkit
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                <div className="my-6 flex flex-col items-center space-y-5">
                  <div className="flex h-36 w-36 items-center justify-center rounded-[36px] border border-rose-300/30 bg-gradient-to-b from-rose-400 to-red-600 shadow-[0_20px_50px_rgba(234, 179, 8,0.5)]">
                    <Bug className="h-20 w-20 animate-pulse text-white" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                      Recherche de fichiers malveillants…
                    </h1>
                    <p className="mx-auto max-w-lg truncate text-xs text-zinc-200/85">
                      {currentTarget || 'Analyse des zones critiques…'}
                    </p>
                    <p className="text-[11px] font-medium text-zinc-300/75">
                      Fichiers malveillants · {scannedCount} analysés
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative flex h-24 w-24 items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                      <circle
                        cx="48"
                        cy="48"
                        r="43"
                        fill="none"
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth="4"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r="43"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 43}
                        strokeDashoffset={
                          2 * Math.PI * 43 * (1 - Math.min(100, Math.max(0, scanProgress)) / 100)
                        }
                        className="transition-all duration-300"
                      />
                    </svg>
                    <button
                      type="button"
                      onClick={() => {
                        cancelScanRef.current = true;
                      }}
                      className="absolute flex h-[78px] w-[78px] items-center justify-center rounded-full bg-black/35 text-sm font-bold text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/50 active:scale-95"
                    >
                      Arrêter
                    </button>
                  </div>
                  <span className="text-xs font-semibold text-zinc-100/85">
                    {scanProgress}%
                  </span>
                </div>
              </div>
            ) : maliciousScanDone && findings.length === 0 ? (
              <div
                className="relative flex min-h-[480px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 30% 35%, rgba(239,68,68,0.22), transparent 55%), linear-gradient(155deg, rgba(190,18,60,0.42), rgba(30,41,59,0.82))',
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setMaliciousScanDone(false)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Recommencer
                  </button>
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Fichiers malveillants
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                <div className="my-8 grid w-full max-w-2xl grid-cols-1 items-center gap-8 sm:grid-cols-[200px_1fr]">
                  <div className="flex justify-center">
                    <div className="flex h-40 w-40 items-center justify-center rounded-[38px] border border-rose-300/30 bg-gradient-to-b from-rose-400 to-red-600 shadow-[0_20px_50px_rgba(234, 179, 8,0.5)]">
                      <Bug className="h-24 w-24 text-white" />
                    </div>
                  </div>
                  <div className="space-y-3 text-left">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                      <h1 className="text-3xl font-bold tracking-tight text-white">
                        Fait !
                      </h1>
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-100/85">
                      Bonne nouvelle ! Aucune vulnérabilité potentielle n’a été détectée sur votre appareil. Pensez régulièrement à faire une vérification.
                    </p>
                  </div>
                </div>

                <div className="h-4" />
              </div>
            ) : (
              <ModuleHero
                title="Suppression des fichiers malveillants"
                subtitle="Contrôlez en profondeur votre appareil pour détecter toutes sortes de vulnérabilités."
                features={[
                  {
                    icon: Bug,
                    title: 'Supprimez les fichiers malveillants',
                    desc: 'Vérifiez, examinez et éliminez en un instant toutes les menaces détectées.',
                  },
                  {
                    icon: Shield,
                    title: 'Protégez votre appareil',
                    desc: 'Pour votre protection, vérifiez que votre système est exempt de vulnérabilités.',
                  },
                ]}
                metaTop={`Dernière analyse : ${lastScanAt ?? 'Jamais'}`}
                metaBottom={`Mise à jour de la base de données : ${lastUpdateCheck}`}
                accentGlowClass="border-[#EF4444]/40 bg-gradient-to-br from-[#EF4444]/25 to-[#EAB308]/10 text-[#EF4444] shadow-[0_0_40px_rgba(239,68,68,0.2)]"
                emblem={<Bug className="h-20 w-20" />}
                actionLabel="Analyser"
                actionDisabled={scanning}
                onAction={runQuickSystemScan}
              />
            )}

            {findings.length > 0 && (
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
                    </div>
                    <button
                      type="button"
                      disabled={busyPath === f.path}
                      onClick={() => handleQuarantine(f)}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#EAB308] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#EF4444]"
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
                  className="w-full rounded-xl border border-[#232836] bg-[#13161F] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#EAB308]/60"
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
                      <th className="px-4 py-3.5">Date</th>
                      <th className="px-4 py-3.5">Risque</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232836]">
                    {filteredQuarantine.map((item) => (
                      <tr key={item.quarantine_path}>
                        <td className="px-4 py-3.5 font-semibold text-white">
                          {item.file_name}
                        </td>
                        <td className="max-w-[200px] truncate px-4 py-3.5 font-mono text-[11px] text-zinc-400">
                          {item.original_path}
                        </td>
                        <td className="px-4 py-3.5 text-zinc-400">{item.quarantined_at}</td>
                        <td className="px-4 py-3.5">
                          <RiskBadge risk={item.risk} />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleRestore(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#232836] bg-[#0B0D12] px-2.5 py-1.5 text-[11px] text-zinc-200 hover:text-white"
                            >
                              <RotateCcw className="h-3 w-3" /> Restaurer
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePermanentDelete(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-400"
                            >
                              <Trash2 className="h-3 w-3" /> Supprimer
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

        {/* VUE : VPN SÉCURISÉ (MENSUEL & ANNUEL) */}
        {tab === 'vpn' && (
          <div key="vpn" className="tab-enter mx-auto max-w-4xl space-y-6">
            {!isPaidPlan ? (
              <div
                className="relative flex min-h-[460px] flex-col items-center justify-center overflow-hidden rounded-3xl border border-amber-500/30 p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 25%, rgba(245,158,11,0.18), transparent 58%), linear-gradient(155deg, rgba(24,24,27,0.85), rgba(15,23,42,0.92))',
                }}
              >
                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-amber-400/35 bg-amber-500/15 text-amber-300 shadow-[0_0_32px_rgba(245,158,11,0.25)]">
                  <Lock className="h-10 w-10" />
                </div>
                <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  Mensuel & Annuel uniquement
                </span>
                <h1 className="mt-4 text-2xl font-bold text-white">
                  VPN sécurisé Takkit
                </h1>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-300">
                  Le chiffrement complet de votre connexion et le masquage d’adresse IP sont inclus exclusivement avec les abonnements Mensuel et Annuel.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowLoginModal(true)}
                    className="rounded-xl bg-[#EAB308] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#EF4444]"
                  >
                    Se connecter
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        `${apiUrl.replace(/\/$/, '')}/takkit#abonnements`,
                        '_blank'
                      )
                    }
                    className="rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12]"
                  >
                    Passer à Mensuel / Annuel
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="relative flex min-h-[480px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background: vpnEnabled
                    ? 'radial-gradient(circle at 70% 35%, rgba(16,185,129,0.28), transparent 55%), linear-gradient(155deg, rgba(6,95,70,0.42), rgba(15,23,42,0.9))'
                    : 'radial-gradient(circle at 70% 35%, rgba(56,189,248,0.2), transparent 55%), linear-gradient(155deg, rgba(30,41,59,0.75), rgba(15,23,42,0.92))',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                      vpnEnabled
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/15 bg-black/25 text-zinc-300'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        vpnEnabled ? 'bg-emerald-400' : 'bg-zinc-400'
                      }`}
                    />
                    {vpnEnabled ? 'VPN Connecté' : 'VPN Déconnecté'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                <div className="my-6 grid grid-cols-1 items-center gap-8 md:grid-cols-12">
                  <div className="space-y-5 text-left md:col-span-7">
                    <div>
                      <h1 className="text-3xl font-bold tracking-tight text-white">
                        VPN sécurisé Takkit
                      </h1>
                      <p className="mt-1.5 text-sm text-zinc-200/85">
                        Chiffrez votre trafic internet et protégez votre vie privée sur tous les réseaux Wi-Fi.
                      </p>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-white/10 bg-black/25 p-4">
                      <div>
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          Serveur de sortie
                        </label>
                        <select
                          value={vpnServer}
                          onChange={(e) => setVpnServer(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0D12] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                        >
                          {[
                            'France — Paris',
                            'Suisse — Zurich',
                            'Sénégal — Dakar',
                            'Canada — Montréal',
                            'États-Unis — New York',
                            'Japon — Tokyo',
                          ].map((srv) => (
                            <option key={srv} value={srv}>
                              {srv}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            Kill Switch automatique
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            Coupe le trafic si le tunnel sécurisé s’interrompt
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setVpnKillSwitch((k) => !k)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                            vpnKillSwitch
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/10 text-zinc-400'
                          }`}
                        >
                          {vpnKillSwitch ? 'Activé' : 'Désactivé'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs text-zinc-300">
                      <p>
                        Statut :{' '}
                        <span className="font-semibold text-white">
                          {vpnStatus?.status_message ?? 'Prêt'}
                        </span>
                      </p>
                      <p>
                        Adresse réseau :{' '}
                        <span className="font-semibold text-emerald-300">
                          {vpnStatus?.ip_masked ?? 'Adresse locale visible'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center md:col-span-5">
                    <div
                      className={`flex h-44 w-44 items-center justify-center rounded-full border-2 transition-all ${
                        vpnEnabled
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300 shadow-[0_0_50px_rgba(16,185,129,0.4)]'
                          : 'border-white/15 bg-white/5 text-zinc-300'
                      }`}
                    >
                      <Shield className="h-20 w-20" />
                    </div>
                  </div>
                </div>

                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={vpnLoading}
                    onClick={toggleVpnConnection}
                    className={`flex h-22 w-22 items-center justify-center rounded-full border-2 px-5 py-5 text-xs font-bold text-white backdrop-blur-md transition hover:scale-105 disabled:opacity-50 ${
                      vpnEnabled
                        ? 'border-rose-400 bg-rose-500/25 shadow-[0_0_24px_rgba(234, 179, 8,0.4)]'
                        : 'border-emerald-400 bg-emerald-500/25 shadow-[0_0_24px_rgba(16,185,129,0.4)]'
                    }`}
                  >
                    {vpnLoading ? '...' : vpnEnabled ? 'Déconnecter' : 'Connecter'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VUE : PARE-FEU STRICT */}
        {tab === 'firewall' && (
          <div key="firewall" className="tab-enter mx-auto max-w-4xl space-y-6">
            <ModuleHero
              title="Pare-feu strict & Anti-pistage"
              subtitle="Bloquez les traceurs web, les sites pièges et les virus avant qu’ils n’atteignent votre appareil."
              features={[
                {
                  icon: GlobeLock,
                  title: 'Anti-pistage web strict',
                  desc: 'Empêche les régies publicitaires, traceurs invisibles et collecteurs d’activité de vous suivre.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Bouclier contre les virus web',
                  desc: 'Bloque les liens d’hameçonnage, connexions non sécurisées et téléchargements piégés.',
                },
                {
                  icon: EyeOff,
                  title: 'Navigation discrète',
                  desc: 'Renforce la discrétion de votre appareil sur les réseaux Wi-Fi publics et privés.',
                },
              ]}
              metaTop={
                firewallStatus?.status_message ??
                'Pare-feu strict prêt pour la protection de votre navigation'
              }
              metaBottom={`Pare-feu système : ${
                firewallStatus?.system_firewall_on ? 'Actif' : 'Protégé par Takkit'
              } · Mode strict : ${strictFirewall ? 'Activé' : 'En pause'}`}
              accentGlowClass={
                strictFirewall
                  ? 'shield-glow-safe border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-400'
              }
              emblem={<GlobeLock className="h-20 w-20" />}
              actionLabel={strictFirewall ? 'Actif' : 'Activer'}
              onAction={() => setStrictFirewall((v) => !v)}
              secondaryAction={
                <button
                  type="button"
                  onClick={() => setStrictFirewall((v) => !v)}
                  className="rounded-xl border border-[#232836] bg-[#0B0D12] px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600"
                >
                  {strictFirewall ? 'Mettre en pause' : 'Activer le mode strict'}
                </button>
              }
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="glass-panel rounded-2xl p-5">
                <h2 className="text-sm font-bold text-white">
                  Protections actives en navigation
                </h2>
                <ul className="mt-3 space-y-2.5">
                  {(
                    firewallStatus?.blocked_categories ?? [
                      'Traceurs publicitaires et cookies espions',
                      'Sites d’hameçonnage et faux téléchargements',
                      'Connexions web non chiffrées à risque',
                      'Collecteurs de télémétrie et empreinte navigateur',
                    ]
                  ).map((rule) => (
                    <li
                      key={rule}
                      className="flex items-center justify-between rounded-xl border border-[#232836] bg-[#0B0D12]/80 px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-zinc-200">{rule}</span>
                      <span
                        className={`font-semibold ${
                          strictFirewall ? 'text-[#10B981]' : 'text-zinc-500'
                        }`}
                      >
                        {strictFirewall ? 'Bloqué' : 'Inactif'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="glass-panel rounded-2xl p-5">
                <h2 className="text-sm font-bold text-white">
                  Tester une adresse web
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Vérifiez instantanément si un site tente de vous pister ou présente un risque viral.
                </p>
                <div className="mt-4 flex gap-2">
                  <input
                    type="url"
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCheckLink();
                    }}
                    placeholder="https://..."
                    className="flex-1 rounded-xl border border-[#232836] bg-[#0B0D12] px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]/60"
                  />
                  <button
                    type="button"
                    onClick={handleCheckLink}
                    disabled={checkingLink || !linkInput.trim()}
                    className="rounded-xl bg-[#EAB308] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#EF4444] disabled:opacity-50"
                  >
                    {checkingLink ? '...' : 'Tester'}
                  </button>
                </div>
                {linkResult && (
                  <div
                    className={`mt-3 rounded-xl border p-3 text-xs ${
                      linkResult.safe
                        ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                        : 'border-red-500/40 bg-red-500/10 text-red-300'
                    }`}
                  >
                    <p className="font-semibold">
                      {linkResult.safe
                        ? 'Navigation sûre'
                        : `Bloqué · Risque ${linkResult.risk}`}
                    </p>
                    <p className="mt-1 opacity-90">{linkResult.reason}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* VUE : DÉSINSTALLER */}
        {tab === 'uninstall' && (
          <div key="uninstall" className="tab-enter mx-auto max-w-4xl space-y-6">
            {appsLoaded ? (
              <div
                className="relative flex min-h-[500px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 25% 25%, rgba(56,189,248,0.22), transparent 55%), linear-gradient(155deg, rgba(14,116,144,0.38), rgba(30,41,59,0.88))',
                }}
              >
                {/* Barre supérieure */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <button
                    type="button"
                    onClick={() => setAppsLoaded(false)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Intro
                  </button>
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Désinstallateur
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-300" />
                      <input
                        type="text"
                        value={appQuery}
                        onChange={(e) => setAppQuery(e.target.value)}
                        placeholder="Rechercher"
                        className="w-36 rounded-full border border-white/15 bg-black/25 py-1 pl-8 pr-3 text-xs text-white placeholder:text-zinc-400 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('settings');
                        setSettingsTab('assistant');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                    >
                      <Bot className="h-3.5 w-3.5 text-sky-300" />
                      Assistant
                    </button>
                  </div>
                </div>

                {/* Corps 2 colonnes */}
                <div className="my-4 grid flex-1 grid-cols-1 gap-5 md:grid-cols-[220px_1fr]">
                  {/* Catégories gauche */}
                  <div className="space-y-1 rounded-2xl border border-white/10 bg-black/20 p-2.5 text-xs">
                    {[
                      { id: 'all' as const, label: 'Toutes les applications', count: apps.length },
                      {
                        id: 'selected' as const,
                        label: 'Sélectionnées',
                        count: uninstallCheckedPaths.length,
                      },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setUninstallFilter(cat.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                          uninstallFilter === cat.id
                            ? 'bg-white/15 font-semibold text-white'
                            : 'text-zinc-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="truncate">{cat.label}</span>
                        <span className="text-[11px] text-zinc-300">{cat.count}</span>
                      </button>
                    ))}

                    <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Éditeurs
                    </p>
                    {[
                      { id: 'apple' as const, label: 'Apple', kw: ['apple', 'safari', 'mail', 'notes', 'pages', 'numbers', 'keynote', 'xcode'] },
                      { id: 'microsoft' as const, label: 'Microsoft', kw: ['microsoft', 'word', 'excel', 'powerpoint', 'teams', 'edge', 'outlook'] },
                      { id: 'adobe' as const, label: 'Adobe', kw: ['adobe', 'photoshop', 'premiere', 'illustrator', 'acrobat', 'creative cloud'] },
                      { id: 'google' as const, label: 'Google', kw: ['google', 'chrome', 'drive'] },
                      { id: 'other' as const, label: 'Autres', kw: [] },
                    ].map((ed) => {
                      const count =
                        ed.id === 'other'
                          ? apps.filter((a) => {
                              const n = a.name.toLowerCase();
                              return !['apple', 'safari', 'mail', 'microsoft', 'word', 'excel', 'adobe', 'photoshop', 'google', 'chrome'].some((k) => n.includes(k));
                            }).length
                          : apps.filter((a) => ed.kw.some((k) => a.name.toLowerCase().includes(k))).length;
                      return (
                        <button
                          key={ed.id}
                          type="button"
                          onClick={() => setUninstallFilter(ed.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left transition ${
                            uninstallFilter === ed.id
                              ? 'bg-white/15 font-semibold text-white'
                              : 'text-zinc-300 hover:bg-white/[0.06]'
                          }`}
                        >
                          <span>{ed.label}</span>
                          <span className="text-[11px] text-zinc-400">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Liste droite des applications */}
                  <div className="flex flex-col rounded-2xl border border-white/10 bg-black/20 p-5 text-left">
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-bold text-white">
                          {uninstallFilter === 'all'
                            ? 'Toutes les applications'
                            : uninstallFilter === 'selected'
                              ? 'Applications sélectionnées'
                              : `Éditeur : ${uninstallFilter.charAt(0).toUpperCase() + uninstallFilter.slice(1)}`}
                        </h2>
                        <p className="mt-1 text-xs text-zinc-300">
                          Toutes les applications installées sur votre appareil sont listées ci-dessous.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUninstallSortAsc((s) => !s)}
                        className="shrink-0 text-[11px] font-medium text-zinc-300 transition hover:text-white"
                      >
                        Trier par nom {uninstallSortAsc ? '▾' : '▴'}
                      </button>
                    </div>

                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {filteredApps
                        .filter((a) => {
                          const n = a.name.toLowerCase();
                          if (uninstallFilter === 'selected') {
                            return uninstallCheckedPaths.includes(a.path);
                          }
                          if (uninstallFilter === 'apple') {
                            return ['apple', 'safari', 'mail', 'notes', 'pages', 'numbers', 'keynote', 'xcode'].some((k) => n.includes(k));
                          }
                          if (uninstallFilter === 'microsoft') {
                            return ['microsoft', 'word', 'excel', 'powerpoint', 'teams', 'edge', 'outlook'].some((k) => n.includes(k));
                          }
                          if (uninstallFilter === 'adobe') {
                            return ['adobe', 'photoshop', 'premiere', 'illustrator', 'acrobat', 'creative cloud'].some((k) => n.includes(k));
                          }
                          if (uninstallFilter === 'google') {
                            return ['google', 'chrome', 'drive'].some((k) => n.includes(k));
                          }
                          if (uninstallFilter === 'other') {
                            return !['apple', 'safari', 'mail', 'microsoft', 'word', 'excel', 'adobe', 'photoshop', 'google', 'chrome'].some((k) => n.includes(k));
                          }
                          return true;
                        })
                        .sort((a, b) =>
                          uninstallSortAsc
                            ? a.name.localeCompare(b.name)
                            : b.name.localeCompare(a.name)
                        )
                        .map((appItem) => {
                          const checked = uninstallCheckedPaths.includes(appItem.path);
                          return (
                            <div
                              key={appItem.path}
                              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs"
                            >
                              <label className="flex min-w-0 cursor-pointer items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setUninstallCheckedPaths((prev) =>
                                      prev.includes(appItem.path)
                                        ? prev.filter((p) => p !== appItem.path)
                                        : [...prev, appItem.path]
                                    )
                                  }
                                  className="h-3.5 w-3.5 accent-sky-400"
                                />
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-300">
                                  {appItem.name.slice(0, 1).toUpperCase()}
                                </span>
                                <span className="truncate font-medium text-white">
                                  {appItem.name}
                                </span>
                              </label>
                              <span className="shrink-0 text-[11px] text-zinc-300">
                                {appItem.size_mb} Mo
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>

                {/* Bouton circulaire Désinstaller */}
                <div className="flex items-center justify-center gap-4 pt-2">
                  <button
                    type="button"
                    disabled={uninstallCheckedPaths.length === 0 || busyPath !== null}
                    onClick={async () => {
                      for (const p of uninstallCheckedPaths) {
                        const target = apps.find((a) => a.path === p);
                        if (target) await handleUninstallApp(target);
                      }
                      setUninstallCheckedPaths([]);
                    }}
                    className={`flex h-20 w-20 items-center justify-center rounded-full border-2 bg-black/35 text-xs font-bold text-white backdrop-blur-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40 ${
                      uninstallCheckedPaths.length > 0
                        ? 'border-[#EAB308] shadow-[0_0_24px_rgba(234, 179, 8,0.45)]'
                        : 'border-white/25 shadow-lg'
                    }`}
                  >
                    Désinstaller
                  </button>
                  {uninstallCheckedPaths.length > 0 && (
                    <span className="text-xs font-medium text-zinc-200">
                      {uninstallCheckedPaths.length}{' '}
                      {uninstallCheckedPaths.length > 1 ? 'applications' : 'application'}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <ModuleHero
                title="Désinstallateur"
                subtitle="Supprimez intégralement les applications, y compris les fichiers associés."
                features={[
                  {
                    icon: PackageX,
                    title: 'Désinstallez correctement les applications',
                    desc: 'Supprimez facilement toutes sortes d’applications, ainsi que tous leurs résidus.',
                  },
                  {
                    icon: Trash2,
                    title: 'Contrôle complet',
                    desc: 'Visualisez la taille de chaque application avant de la déplacer vers la corbeille.',
                  },
                ]}
                metaTop={`Applications détectées : ${apps.length}`}
                metaBottom="Portée : Applications installées"
                accentGlowClass="border-sky-500/35 bg-sky-500/10 text-sky-400 shadow-[0_0_40px_rgba(56,189,248,0.2)]"
                emblem={<PackageX className="h-20 w-20" />}
                secondaryAction={
                  <button
                    type="button"
                    onClick={() => {
                      if (apps.length === 0) loadApps();
                      setAppsLoaded(true);
                    }}
                    className="rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-bold text-[#0B0D12] transition hover:bg-sky-300"
                  >
                    Voir les {apps.length} applications...
                  </button>
                }
              />
            )}
          </div>
        )}

        {/* VUE : CONFIDENTIALITÉ */}
        {tab === 'privacy' && (
          <div key="privacy" className="tab-enter mx-auto max-w-4xl space-y-6">
            {privacyScanning ? (
              <div
                className="relative flex min-h-[480px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 25%, rgba(236,72,153,0.22), transparent 58%), linear-gradient(155deg, rgba(190,24,93,0.38), rgba(30,41,59,0.84))',
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="w-24" />
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Confidentialité
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                <div className="my-6 flex flex-col items-center space-y-5">
                  <div className="flex h-36 w-36 items-center justify-center rounded-[38px] border border-pink-300/30 bg-gradient-to-b from-pink-400 to-rose-600 shadow-[0_20px_50px_rgba(236,72,153,0.45)]">
                    <Hand className="h-20 w-20 animate-pulse text-white" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow">
                      Recherche d’éléments confidentiels…
                    </h1>
                    <p className="mx-auto max-w-lg truncate text-xs text-zinc-200/85">
                      {privacyTarget || 'Caches, cookies et traces de navigation…'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative flex h-24 w-24 items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                      <circle
                        cx="48"
                        cy="48"
                        r="43"
                        fill="none"
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth="4"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r="43"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 43}
                        strokeDashoffset={
                          2 * Math.PI * 43 * (1 - Math.min(100, Math.max(0, privacyProgress)) / 100)
                        }
                        className="transition-all duration-300"
                      />
                    </svg>
                    <button
                      type="button"
                      onClick={() => {
                        cancelPrivacyRef.current = true;
                        setPrivacyScanning(false);
                      }}
                      className="absolute flex h-[78px] w-[78px] items-center justify-center rounded-full bg-black/35 text-sm font-bold text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/50 active:scale-95"
                    >
                      Arrêter
                    </button>
                  </div>
                  <span className="text-xs font-semibold text-zinc-100/85">
                    {privacyProgress}%
                  </span>
                </div>
              </div>
            ) : privacyLoaded ? (
              <div
                className="relative flex min-h-[500px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 25% 25%, rgba(236,72,153,0.22), transparent 55%), linear-gradient(155deg, rgba(190,24,93,0.38), rgba(30,41,59,0.86))',
                }}
              >
                {/* Barre supérieure */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <button
                    type="button"
                    onClick={() => setPrivacyLoaded(false)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Retour
                  </button>
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Confidentialité
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-300" />
                      <input
                        type="text"
                        value={privacySearch}
                        onChange={(e) => setPrivacySearch(e.target.value)}
                        placeholder="Rechercher"
                        className="w-36 rounded-full border border-white/15 bg-black/25 py-1 pl-8 pr-3 text-xs text-white placeholder:text-zinc-400 focus:border-pink-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('settings');
                        setSettingsTab('assistant');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                    >
                      <Bot className="h-3.5 w-3.5 text-sky-300" />
                      Assistant
                    </button>
                  </div>
                </div>

                {/* Corps 2 colonnes */}
                <div className="my-4 grid flex-1 grid-cols-1 gap-5 md:grid-cols-[260px_1fr]">
                  {/* Liste gauche : Autorisations + zones détectées */}
                  <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/20 p-2.5">
                    <button
                      type="button"
                      onClick={() => setPrivacySelectedKey('permissions')}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                        privacySelectedKey === 'permissions'
                          ? 'bg-white/15 font-semibold text-white'
                          : 'text-zinc-200 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/25 text-sky-300">
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">Autorisations des applications</span>
                      </span>
                      <span className="text-[11px] text-zinc-300">1 élément</span>
                    </button>

                    {privacyItems
                      .filter((item) =>
                        item.label.toLowerCase().includes(privacySearch.trim().toLowerCase())
                      )
                      .map((item) => {
                        const checked = privacyCheckedPaths.includes(item.path);
                        return (
                          <div
                            key={item.path}
                            onClick={() => setPrivacySelectedKey(item.path)}
                            className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-xs transition ${
                              privacySelectedKey === item.path
                                ? 'bg-white/15 font-semibold text-white'
                                : 'text-zinc-200 hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() =>
                                  setPrivacyCheckedPaths((prev) =>
                                    prev.includes(item.path)
                                      ? prev.filter((p) => p !== item.path)
                                      : [...prev, item.path]
                                  )
                                }
                                className="h-3.5 w-3.5 accent-pink-500"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <span className="shrink-0 text-[11px] text-zinc-300">
                              {item.size_mb} Mo
                            </span>
                          </div>
                        );
                      })}
                  </div>

                  {/* Panneau droit : détails de la catégorie sélectionnée */}
                  <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/20 p-5 text-left">
                    {privacySelectedKey === 'permissions' ? (
                      <div className="space-y-4">
                        <div>
                          <h2 className="text-xl font-bold text-white">
                            Autorisations des applications
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                            Chacune de vos applications peut demander des autorisations supplémentaires pour accéder à certaines fonctionnalités du système. Vous pouvez gérer ces autorisations ici.
                          </p>
                        </div>

                        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                              <HardDrive className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-white">
                                Accès complet au disque
                              </p>
                              <p className="text-[11px] text-zinc-400">
                                Réglages système · Confidentialité et sécurité
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              invoke('open_full_disk_access_settings').catch(() => {})
                            }
                            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-white/20"
                          >
                            Ouvrir les réglages
                          </button>
                        </div>
                      </div>
                    ) : (
                      (() => {
                        const selected = privacyItems.find(
                          (i) => i.path === privacySelectedKey
                        );
                        if (!selected) return null;
                        return (
                          <div className="space-y-4">
                            <div>
                              <h2 className="text-xl font-bold text-white">
                                {selected.label}
                              </h2>
                              <p className="mt-1 text-xs text-zinc-300">
                                Caches, journaux et données temporaires accumulés pour cet élément.
                              </p>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                              <p className="text-xs font-medium text-zinc-200">
                                Emplacement : {selected.path}
                              </p>
                              <p className="mt-1 text-xs text-zinc-400">
                                Espace récupérable : {selected.size_mb} Mo
                              </p>
                            </div>
                          </div>
                        );
                      })()
                    )}

                    {privacyMessage && (
                      <p className="mt-3 text-xs font-medium text-emerald-300">
                        {privacyMessage}
                      </p>
                    )}
                  </div>
                </div>

                {/* Pied de page : bouton circulaire Supprimer */}
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={privacyCheckedPaths.length === 0 || busyPath !== null}
                    onClick={async () => {
                      for (const p of privacyCheckedPaths) {
                        const target = privacyItems.find((i) => i.path === p);
                        if (target) await handleClearPrivacy(target);
                      }
                      setPrivacyCheckedPaths([]);
                    }}
                    className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/25 bg-black/35 text-xs font-bold text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:border-pink-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            ) : (
              <ModuleHero
                title="Protection de la confidentialité"
                subtitle="Effacez vos traces de navigation, caches système et journaux temporaires."
                features={[
                  {
                    icon: EyeOff,
                    title: 'Caches et historiques',
                    desc: 'Identifie les dossiers de caches et journaux accumulés sur votre session.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Nettoyage sécurisé',
                    desc: 'Libère l’espace disque tout en protégeant vos données personnelles.',
                  },
                ]}
                metaTop={`Zones analysées : ${privacyLoaded ? privacyItems.length : 'En attente'}`}
                metaBottom={privacyMessage ?? 'Prêt pour l’audit de confidentialité'}
                accentGlowClass="border-sky-500/35 bg-sky-500/10 text-sky-400"
                emblem={<Hand className="h-20 w-20" />}
                actionLabel="Analyser"
                actionDisabled={privacyScanning}
                onAction={loadPrivacy}
              />
            )}
          </div>
        )}

        {/* VUE : CORBEILLES SYSTÈME */}
        {tab === 'trash' && (
          <div key="trash" className="tab-enter mx-auto max-w-4xl space-y-6">
            <ModuleHero
              title="Corbeilles système"
              subtitle="Videz votre corbeille macOS et récupérez instantanément de l’espace disque."
              features={[
                {
                  icon: Trash,
                  title: 'Analysez toutes les corbeilles',
                  desc: trashAnalyzed
                    ? `${trashInfo.item_count} élément(s) détecté(s) pour un total de ${trashInfo.size_mb} Mo dans ~/.Trash.`
                    : 'Cliquez sur Analyser pour calculer l’espace récupérable dans ~/.Trash.',
                },
                {
                  icon: Sparkles,
                  title: 'Vidage sans erreur Finder',
                  desc: 'Supprime les fichiers obsolètes en toute sécurité.',
                },
              ]}
              metaTop={`Éléments : ${trashAnalyzed ? trashInfo.item_count : 'En attente'}`}
              metaBottom={
                trashMessage ??
                (trashAnalyzed
                  ? `Taille totale : ${trashInfo.size_mb} Mo`
                  : 'Prêt pour l’analyse de la corbeille')
              }
              accentGlowClass="border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981] shadow-[0_0_40px_rgba(16,185,129,0.2)]"
              emblem={<Trash className="h-20 w-20" />}
              actionLabel={
                busyPath === 'trash' ? '...' : trashAnalyzed ? 'Vider' : 'Analyser'
              }
              actionDisabled={busyPath === 'trash'}
              onAction={trashAnalyzed ? handleEmptyTrash : loadTrash}
              secondaryAction={
                trashAnalyzed ? (
                  <button
                    type="button"
                    onClick={loadTrash}
                    className="rounded-xl border border-[#232836] bg-[#0B0D12] px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:border-zinc-600"
                  >
                    Réanalyser
                  </button>
                ) : null
              }
            />
          </div>
        )}

        {/* VUE : TÉLESCOPE */}
        {tab === 'telescope' && (
          <div key="telescope" className="tab-enter mx-auto max-w-4xl space-y-6">
            {loadingTelescope ? (
              <div
                className="relative flex min-h-[480px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(16,185,129,0.28), transparent 55%), linear-gradient(155deg, rgba(5,150,105,0.42), rgba(15,23,42,0.88))',
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="w-24" />
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Télescope
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                <div className="my-6 flex flex-col items-center space-y-5">
                  <div className="flex h-44 w-44 items-center justify-center rounded-full border border-emerald-300/35 bg-gradient-to-br from-emerald-400 to-teal-600 shadow-[0_24px_60px_rgba(16,185,129,0.45)]">
                    <Telescope className="h-24 w-24 animate-pulse text-white" />
                  </div>
                  <p className="max-w-lg truncate text-xs text-zinc-200/85">
                    Inspection en cours : {telescopeTargetLabel}…
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative flex h-24 w-24 items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                      <circle
                        cx="48"
                        cy="48"
                        r="43"
                        fill="none"
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth="4"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r="43"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 43}
                        strokeDashoffset={
                          2 * Math.PI * 43 * (1 - Math.min(100, Math.max(0, telescopeProgress)) / 100)
                        }
                        className="transition-all duration-300"
                      />
                    </svg>
                    <button
                      type="button"
                      onClick={() => {
                        cancelTelescopeRef.current = true;
                        setLoadingTelescope(false);
                      }}
                      className="absolute flex h-[78px] w-[78px] items-center justify-center rounded-full bg-black/35 text-sm font-bold text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/50 active:scale-95"
                    >
                      Arrêter
                    </button>
                  </div>
                  <span className="text-xs font-semibold text-zinc-100/85">
                    {telescopeProgress}%
                  </span>
                </div>
              </div>
            ) : telescope ? (
              <div
                className="relative flex min-h-[500px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 65% 45%, rgba(16,185,129,0.28), transparent 55%), linear-gradient(155deg, rgba(5,150,105,0.42), rgba(15,23,42,0.88))',
                }}
              >
                {/* Barre supérieure */}
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <button
                    type="button"
                    onClick={() => setTelescope(null)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Recommencer
                  </button>
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Télescope
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                {/* Corps 2 colonnes : liste à gauche + bulles visuelles à droite */}
                <div className="my-4 grid flex-1 grid-cols-1 gap-6 md:grid-cols-[260px_1fr]">
                  <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/20 p-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 px-2 pb-2 text-xs font-semibold text-zinc-200">
                        <HardDrive className="h-3.5 w-3.5 text-emerald-300" />
                        <span className="truncate">{telescopeTargetLabel}</span>
                      </div>

                      {[
                        {
                          id: 'apps' as const,
                          label: 'Applications',
                          sub: `${apps.length} installées`,
                          metric: `${apps.reduce((acc, a) => acc + a.size_mb, 0).toFixed(0)} Mo`,
                        },
                        {
                          id: 'trash' as const,
                          label: 'Corbeille système',
                          sub: `${trashInfo.item_count} élément(s)`,
                          metric: `${trashInfo.size_mb} Mo`,
                        },
                        {
                          id: 'agents' as const,
                          label: 'Éléments de démarrage',
                          sub: 'Démarrage session',
                          metric: `${telescope.launch_agents.length}`,
                        },
                        {
                          id: 'connections' as const,
                          label: 'Connexions actives',
                          sub: 'Réseau local & web',
                          metric: `${telescope.active_connections.length}`,
                        },
                        {
                          id: 'processes' as const,
                          label: 'Processus actifs',
                          sub: 'Mémoire & processeur',
                          metric: `${telescope.top_processes.length}`,
                        },
                      ].map((row) => (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => setTelescopeFocus(row.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                            telescopeFocus === row.id
                              ? 'bg-white/15 font-semibold text-white'
                              : 'text-zinc-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{row.label}</p>
                            <p className="truncate text-[10px] text-zinc-400">{row.sub}</p>
                          </div>
                          <span className="shrink-0 text-[11px] font-medium text-emerald-300">
                            {row.metric}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3">
                      <div className="flex items-center justify-between text-[11px] text-zinc-300">
                        <span>{telescopeTargetLabel}</span>
                        <span>Actif</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                        <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-emerald-400 to-amber-400" />
                      </div>
                    </div>
                  </div>

                  {/* Vue bulles interactives */}
                  <div className="relative flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/15 p-5">
                    <div className="relative flex h-64 w-64 items-center justify-center rounded-full border-4 border-emerald-400/30 bg-emerald-500/10 shadow-[0_0_50px_rgba(16,185,129,0.2)]">
                      {/* Bulle principale sélectionnée */}
                      <button
                        type="button"
                        onClick={() => setTelescopeFocus('apps')}
                        className={`absolute left-5 top-10 flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 p-2 text-center transition ${
                          telescopeFocus === 'apps'
                            ? 'scale-105 border-white bg-emerald-400/30 shadow-xl'
                            : 'border-emerald-300/30 bg-emerald-500/20 hover:scale-105'
                        }`}
                      >
                        <PackageX className="h-7 w-7 text-amber-300" />
                        <span className="mt-1 text-[11px] font-bold text-white">
                          Applications
                        </span>
                        <span className="text-[10px] text-zinc-200">{apps.length}</span>
                      </button>

                      {/* Bulle Démarrage */}
                      <button
                        type="button"
                        onClick={() => setTelescopeFocus('agents')}
                        className={`absolute right-6 top-6 flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 p-2 text-center transition ${
                          telescopeFocus === 'agents'
                            ? 'scale-105 border-white bg-teal-400/35 shadow-xl'
                            : 'border-teal-300/30 bg-teal-500/20 hover:scale-105'
                        }`}
                      >
                        <Wrench className="h-5 w-5 text-sky-200" />
                        <span className="mt-1 text-[10px] font-bold text-white">
                          Démarrage
                        </span>
                        <span className="text-[10px] text-zinc-200">
                          {telescope.launch_agents.length}
                        </span>
                      </button>

                      {/* Bulle Connexions */}
                      <button
                        type="button"
                        onClick={() => setTelescopeFocus('connections')}
                        className={`absolute bottom-6 right-8 flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 p-2 text-center transition ${
                          telescopeFocus === 'connections'
                            ? 'scale-105 border-white bg-sky-400/35 shadow-xl'
                            : 'border-sky-300/30 bg-sky-500/20 hover:scale-105'
                        }`}
                      >
                        <GlobeLock className="h-5 w-5 text-emerald-200" />
                        <span className="mt-1 text-[10px] font-bold text-white">
                          Réseau
                        </span>
                        <span className="text-[10px] text-zinc-200">
                          {telescope.active_connections.length}
                        </span>
                      </button>

                      {/* Bulle Corbeille */}
                      <button
                        type="button"
                        onClick={() => setTelescopeFocus('trash')}
                        className={`absolute bottom-4 left-12 flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 p-1 text-center transition ${
                          telescopeFocus === 'trash'
                            ? 'scale-105 border-white bg-amber-400/35 shadow-xl'
                            : 'border-amber-300/30 bg-amber-500/20 hover:scale-105'
                        }`}
                      >
                        <Trash2 className="h-4 w-4 text-amber-200" />
                        <span className="text-[9px] font-bold text-white">
                          {trashInfo.size_mb} Mo
                        </span>
                      </button>
                    </div>

                    {/* Détail rapide sous les bulles */}
                    <div className="mt-4 w-full max-w-md rounded-xl border border-white/15 bg-black/35 p-3 text-left backdrop-blur-md">
                      <p className="text-xs font-semibold text-white">
                        {telescopeFocus === 'apps'
                          ? `Applications (${apps.length})`
                          : telescopeFocus === 'trash'
                            ? `Corbeille système (${trashInfo.item_count} éléments)`
                            : telescopeFocus === 'agents'
                              ? `Éléments de démarrage (${telescope.launch_agents.length})`
                              : telescopeFocus === 'connections'
                                ? `Connexions actives (${telescope.active_connections.length})`
                                : `Processus actifs (${telescope.top_processes.length})`}
                      </p>
                      <div className="mt-1.5 max-h-20 overflow-y-auto text-[11px] text-zinc-300">
                        {telescopeFocus === 'apps'
                          ? apps
                              .slice(0, 5)
                              .map((a) => `${a.name} (${a.size_mb} Mo)`)
                              .join(' · ') || 'Aucune application.'
                          : telescopeFocus === 'trash'
                            ? `${trashInfo.size_mb} Mo récupérables dans la corbeille.`
                            : telescopeFocus === 'agents'
                              ? telescope.launch_agents.slice(0, 4).join(' · ') || 'Aucun.'
                              : telescopeFocus === 'connections'
                                ? telescope.active_connections.slice(0, 4).join(' · ') || 'Aucune.'
                                : telescope.top_processes.slice(0, 4).join(' · ') || 'Aucun.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pied de page : action contextuelle */}
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (telescopeFocus === 'trash') {
                        setTab('trash');
                      } else if (telescopeFocus === 'apps') {
                        setTab('uninstall');
                      } else if (telescopeFocus === 'agents' || telescopeFocus === 'processes') {
                        setTab('optimization');
                      } else {
                        loadTelescope();
                      }
                    }}
                    className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#38BDF8] bg-black/35 text-xs font-bold text-white shadow-[0_0_24px_rgba(56,189,248,0.4)] backdrop-blur-md transition hover:scale-105"
                  >
                    {telescopeFocus === 'trash' || telescopeFocus === 'apps'
                      ? 'Nettoyer'
                      : 'Actualiser'}
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="relative flex min-h-[480px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 72% 42%, rgba(16,185,129,0.28), transparent 55%), linear-gradient(155deg, rgba(5,150,105,0.42), rgba(15,23,42,0.88))',
                }}
              >
              <div className="flex w-full items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setTab('settings');
                    setSettingsTab('assistant');
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                >
                  <Bot className="h-3.5 w-3.5 text-sky-300" />
                  Assistant
                </button>
              </div>

              <div className="my-4 grid grid-cols-1 items-center gap-8 md:grid-cols-12">
                <div className="space-y-6 text-left md:col-span-7">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight text-white">
                      Télescope
                    </h1>
                    <p className="mt-1.5 text-sm text-zinc-100/85">
                      Comparez de façon visuelle la taille de vos dossiers et fichiers, et procédez à un nettoyage rapide.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-emerald-300">
                        <Telescope className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Vue d’ensemble instantanée de la taille
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-200/80">
                          Parcourez votre espace de stockage en regardant quels éléments occupent le plus d’espace.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-emerald-300">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Prise de décision rapide
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-200/80">
                          Ne perdez pas de temps à vérifier la taille des éléments que vous envisagez de supprimer.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setTelescopeDropdownOpen((o) => !o)}
                      className="flex w-full items-center gap-3.5 rounded-2xl border border-white/15 bg-black/25 p-3.5 text-left backdrop-blur-md transition hover:border-white/30"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-zinc-200">
                        <HardDrive className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="truncate font-semibold text-white">
                            {telescopeTargetLabel}
                          </span>
                          <span className="text-[11px] text-zinc-300">
                            {trashInfo.size_mb > 0
                              ? `${trashInfo.size_mb} Mo récupérables`
                              : 'Prêt pour l’analyse'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                          <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-emerald-400 to-amber-400" />
                        </div>
                      </div>
                    </button>

                    {telescopeDropdownOpen && (
                      <div className="absolute left-0 top-full z-20 mt-2 w-60 rounded-xl border border-white/15 bg-[#1B1E28]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                        {['Disque principal', 'Dossier personnel'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setTelescopeTargetLabel(opt);
                              setTelescopeDropdownOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white transition hover:bg-white/10"
                          >
                            <span>{opt}</span>
                            {telescopeTargetLabel === opt && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                          </button>
                        ))}
                        <div className="my-1 border-t border-white/10" />
                        <button
                          type="button"
                          onClick={async () => {
                            setTelescopeDropdownOpen(false);
                            try {
                              const picked = await open({
                                directory: true,
                                multiple: false,
                                title: 'Choisir un dossier à explorer',
                              });
                              if (typeof picked === 'string' && picked) {
                                const name = picked.split(/[/\\]/).pop() || picked;
                                setTelescopeTargetLabel(name);
                              }
                            } catch {
                              // ignore picker cancel
                            }
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-sky-300 transition hover:bg-white/10"
                        >
                          <FolderSearch className="h-3.5 w-3.5" />
                          Choisir un dossier…
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-center md:col-span-5">
                  <div className="flex h-48 w-48 items-center justify-center rounded-full border border-emerald-300/35 bg-gradient-to-br from-emerald-400 to-teal-600 shadow-[0_24px_60px_rgba(16,185,129,0.45)]">
                    <Telescope className="h-24 w-24 text-white" />
                  </div>
                </div>
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingTelescope}
                  onClick={loadTelescope}
                  className="flex h-22 w-22 items-center justify-center rounded-full border-2 border-[#38BDF8] bg-black/35 px-5 py-5 text-xs font-bold text-white shadow-[0_0_28px_rgba(56,189,248,0.45)] backdrop-blur-md transition hover:scale-105 disabled:opacity-50"
                >
                  {loadingTelescope ? '...' : 'Analyser'}
                </button>
              </div>
            </div>
            )}
          </div>
        )}

        {/* VUE : OPTIMISATION */}
        {tab === 'optimization' && (
          <div key="optimization" className="tab-enter mx-auto max-w-4xl space-y-6">
            {(() => {
              const totalItems =
                (optimization?.launch_agents.length ?? 0) +
                (optimization?.processes.length ?? 0);
              return optimizationLoaded && optimization ? (
                <div
                  className="relative flex min-h-[500px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                  style={{
                    background:
                      'radial-gradient(circle at 25% 25%, rgba(168,85,247,0.22), transparent 55%), linear-gradient(155deg, rgba(109,40,217,0.36), rgba(30,41,59,0.88))',
                  }}
                >
                  {/* Barre supérieure */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                    <button
                      type="button"
                      onClick={() => setOptimizationLoaded(false)}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Retour
                    </button>
                    <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                      Optimisation
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-300" />
                        <input
                          type="text"
                          value={optSearch}
                          onChange={(e) => setOptSearch(e.target.value)}
                          placeholder="Rechercher"
                          className="w-36 rounded-full border border-white/15 bg-black/25 py-1 pl-8 pr-3 text-xs text-white placeholder:text-zinc-400 focus:border-purple-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('settings');
                          setSettingsTab('assistant');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                      >
                        <Bot className="h-3.5 w-3.5 text-sky-300" />
                        Assistant
                      </button>
                    </div>
                  </div>

                  {/* Corps 2 colonnes */}
                  <div className="my-4 grid flex-1 grid-cols-1 gap-5 md:grid-cols-[240px_1fr]">
                    {/* Catégories gauche */}
                    <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/20 p-2.5">
                      {[
                        {
                          id: 'login' as const,
                          label: 'Éléments d’ouverture',
                          count: optimization.launch_agents.filter((a) => a.enabled).length,
                          agentPaths: optimization.launch_agents
                            .filter((a) => a.enabled)
                            .map((a) => a.path),
                          procPids: [] as number[],
                        },
                        {
                          id: 'heavy' as const,
                          label: 'Applications gourmandes',
                          count: optimization.processes.length,
                          agentPaths: [] as string[],
                          procPids: optimization.processes.map((p) => p.pid),
                        },
                        {
                          id: 'agents' as const,
                          label: 'Agents d’ouverture',
                          count: optimization.launch_agents.length,
                          agentPaths: optimization.launch_agents.map((a) => a.path),
                          procPids: [] as number[],
                        },
                        {
                          id: 'hung' as const,
                          label: 'Applications bloquées',
                          count: optimization.processes.filter((p) => Number(p.cpu) > 60).length,
                          agentPaths: [] as string[],
                          procPids: optimization.processes
                            .filter((p) => Number(p.cpu) > 60)
                            .map((p) => p.pid),
                        },
                      ].map((cat) => {
                        const allChecked =
                          cat.agentPaths.length > 0
                            ? cat.agentPaths.every((p) => optSelectedAgents.includes(p))
                            : cat.procPids.length > 0 &&
                              cat.procPids.every((id) => optSelectedProcs.includes(id));
                        return (
                          <div
                            key={cat.id}
                            onClick={() => setOptCategory(cat.id)}
                            className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                              optCategory === cat.id
                                ? 'bg-white/15 font-semibold text-white'
                                : 'text-zinc-200 hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              {cat.count > 0 && (
                                <input
                                  type="checkbox"
                                  checked={allChecked}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => {
                                    if (cat.agentPaths.length > 0) {
                                      setOptSelectedAgents((prev) =>
                                        allChecked
                                          ? prev.filter((p) => !cat.agentPaths.includes(p))
                                          : Array.from(new Set([...prev, ...cat.agentPaths]))
                                      );
                                    } else if (cat.procPids.length > 0) {
                                      setOptSelectedProcs((prev) =>
                                        allChecked
                                          ? prev.filter((id) => !cat.procPids.includes(id))
                                          : Array.from(new Set([...prev, ...cat.procPids]))
                                      );
                                    }
                                  }}
                                  className="h-3.5 w-3.5 accent-purple-500"
                                />
                              )}
                              <span className="truncate">{cat.label}</span>
                            </span>
                            <span className="shrink-0 text-[11px] text-zinc-300">{cat.count}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Détails droite */}
                    <div className="flex flex-col rounded-2xl border border-white/10 bg-black/20 p-5 text-left">
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div>
                          <h2 className="text-xl font-bold text-white">
                            {optCategory === 'login'
                              ? 'Éléments d’ouverture'
                              : optCategory === 'heavy'
                                ? 'Applications gourmandes'
                                : optCategory === 'agents'
                                  ? 'Agents d’ouverture'
                                  : 'Applications bloquées'}
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                            {optCategory === 'agents'
                              ? 'Il s’agit la plupart du temps de petites applications satellites ou d’autres logiciels installés. Ils étendent les fonctionnalités du produit principal, mais il peut être judicieux de les désactiver.'
                              : optCategory === 'login'
                                ? 'Gérez la liste des applications qui s’ouvrent automatiquement chaque fois que vous ouvrez une session.'
                                : 'Prenez le contrôle des processus actifs consommant le plus de processeur ou de mémoire.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOptSortAsc((s) => !s)}
                          className="shrink-0 text-[11px] font-medium text-zinc-300 transition hover:text-white"
                        >
                          Trier par nom {optSortAsc ? '▾' : '▴'}
                        </button>
                      </div>

                      <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                        {(optCategory === 'login' || optCategory === 'agents'
                          ? optimization.launch_agents
                              .filter((a) => (optCategory === 'login' ? a.enabled : true))
                              .filter((a) =>
                                a.name.toLowerCase().includes(optSearch.trim().toLowerCase())
                              )
                              .sort((a, b) =>
                                optSortAsc
                                  ? a.name.localeCompare(b.name)
                                  : b.name.localeCompare(a.name)
                              )
                              .map((agent) => {
                                const checked = optSelectedAgents.includes(agent.path);
                                return (
                                  <div
                                    key={agent.path}
                                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs"
                                  >
                                    <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          setOptSelectedAgents((prev) =>
                                            prev.includes(agent.path)
                                              ? prev.filter((p) => p !== agent.path)
                                              : [...prev, agent.path]
                                          )
                                        }
                                        className="h-3.5 w-3.5 accent-purple-500"
                                      />
                                      <span className="truncate font-medium text-white">
                                        {agent.name}
                                      </span>
                                    </label>
                                    <span className="flex items-center gap-1.5 text-[11px] font-medium">
                                      <span
                                        className={`h-2 w-2 rounded-full ${
                                          agent.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                                        }`}
                                      />
                                      <span className="text-zinc-200">
                                        {agent.enabled ? 'Activé' : 'Désactivé'}
                                      </span>
                                    </span>
                                  </div>
                                );
                              })
                          : optimization.processes
                              .filter((p) =>
                                optCategory === 'hung' ? Number(p.cpu) > 60 : true
                              )
                              .filter((p) =>
                                p.name.toLowerCase().includes(optSearch.trim().toLowerCase())
                              )
                              .map((proc) => {
                                const checked = optSelectedProcs.includes(proc.pid);
                                return (
                                  <div
                                    key={proc.pid}
                                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs"
                                  >
                                    <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          setOptSelectedProcs((prev) =>
                                            prev.includes(proc.pid)
                                              ? prev.filter((id) => id !== proc.pid)
                                              : [...prev, proc.pid]
                                          )
                                        }
                                        className="h-3.5 w-3.5 accent-purple-500"
                                      />
                                      <span className="truncate font-medium text-white">
                                        {proc.name}
                                      </span>
                                    </label>
                                    <span className="text-[11px] text-zinc-300">
                                      CPU {proc.cpu}% · RAM {proc.mem}%
                                    </span>
                                  </div>
                                );
                              }))}
                      </div>
                    </div>
                  </div>

                  {/* Bouton circulaire Exécuter / Quitter */}
                  <div className="flex items-center justify-center gap-4 pt-2">
                    <button
                      type="button"
                      disabled={
                        (optSelectedAgents.length === 0 && optSelectedProcs.length === 0) ||
                        busyPath !== null
                      }
                      onClick={async () => {
                        for (const p of optSelectedAgents) {
                          const ag = optimization.launch_agents.find((a) => a.path === p);
                          if (ag) await handleToggleAgent(ag);
                        }
                        for (const pid of optSelectedProcs) {
                          const pr = optimization.processes.find((x) => x.pid === pid);
                          if (pr) await handleQuitProcess(pr);
                        }
                        setOptSelectedAgents([]);
                        setOptSelectedProcs([]);
                      }}
                      className={`flex h-20 w-20 items-center justify-center rounded-full border-2 bg-black/35 text-xs font-bold text-white backdrop-blur-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40 ${
                        optSelectedAgents.length > 0 || optSelectedProcs.length > 0
                          ? 'border-[#38BDF8] shadow-[0_0_24px_rgba(56,189,248,0.45)]'
                          : 'border-white/25 shadow-lg'
                      }`}
                    >
                      {optCategory === 'heavy' || optCategory === 'hung' ? 'Quitter' : 'Exécuter'}
                    </button>
                    {(optCategory === 'heavy' || optCategory === 'hung') &&
                      optSelectedProcs.length > 0 && (
                        <span className="text-xs font-medium text-zinc-200">
                          {optSelectedProcs.length}{' '}
                          {optSelectedProcs.length > 1 ? 'applications' : 'application'}
                        </span>
                      )}
                  </div>
                </div>
              ) : (
                <ModuleHero
                  title="Optimisation"
                  subtitle="Améliorez les performances de votre appareil en prenant le contrôle des processus exécutés."
                  features={[
                    {
                      icon: SlidersHorizontal,
                      title: 'Gérez les agents de lancement',
                      desc: 'Gardez le contrôle des applications complémentaires lancées au démarrage.',
                    },
                    {
                      icon: Sparkles,
                      title: 'Prenez le contrôle des processus exécutés',
                      desc: 'Fermez les processus gourmands pour n’exécuter que l’essentiel.',
                    },
                  ]}
                  metaTop={`Éléments détectés : ${totalItems}`}
                  metaBottom="Portée : Agents de démarrage & Processus actifs"
                  accentGlowClass="border-purple-500/35 bg-gradient-to-br from-purple-500/20 to-fuchsia-500/10 text-purple-300 shadow-[0_0_40px_rgba(168,85,247,0.2)]"
                  emblem={<SlidersHorizontal className="h-20 w-20" />}
                  secondaryAction={
                    <button
                      type="button"
                      onClick={() => {
                        if (!optimizationLoaded) {
                          loadOptimization();
                        }
                        setOptimizationLoaded(true);
                      }}
                      className="rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-bold text-[#0B0D12] transition hover:bg-sky-300"
                    >
                      Voir les {totalItems} éléments...
                    </button>
                  }
                />
              );
            })()}
          </div>
        )}

        {/* VUE : ENTRETIEN */}
        {tab === 'maintenance' && (
          <div key="maintenance" className="tab-enter mx-auto max-w-4xl space-y-6">
            {maintenanceLoaded ? (
              <div
                className="relative flex min-h-[500px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                style={{
                  background:
                    'radial-gradient(circle at 25% 25%, rgba(217,70,239,0.22), transparent 55%), linear-gradient(155deg, rgba(162,28,175,0.34), rgba(30,41,59,0.88))',
                }}
              >
                {/* Barre supérieure */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <button
                    type="button"
                    onClick={() => setMaintenanceLoaded(false)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/25 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Intro
                  </button>
                  <span className="text-xs font-medium tracking-wide text-zinc-100/90">
                    Entretien
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('settings');
                      setSettingsTab('assistant');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-300" />
                    Assistant
                  </button>
                </div>

                {/* Corps 2 colonnes */}
                <div className="my-4 grid flex-1 grid-cols-1 gap-5 md:grid-cols-[260px_1fr]">
                  {/* Liste gauche des tâches */}
                  <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/20 p-2.5">
                    {MAINTENANCE_TASKS.map((task) => {
                      const checked = checkedMaintIds.includes(task.id);
                      const isSelected = selectedMaintId === task.id;
                      const isRunning = runningTaskId === task.id;
                      return (
                        <div
                          key={task.id}
                          onClick={() => setSelectedMaintId(task.id)}
                          className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-xs transition ${
                            isSelected
                              ? 'bg-white/15 font-semibold text-white'
                              : 'text-zinc-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() =>
                                setCheckedMaintIds((prev) =>
                                  prev.includes(task.id)
                                    ? prev.filter((id) => id !== task.id)
                                    : [...prev, task.id]
                                )
                              }
                              className="h-3.5 w-3.5 accent-fuchsia-500"
                            />
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-fuchsia-500/20 text-fuchsia-300">
                              <Wrench className="h-3.5 w-3.5" />
                            </span>
                            <span className="truncate">{task.title}</span>
                          </span>
                          {isRunning && (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-300" />
                          )}
                          {!isRunning && maintenanceResults[task.id] && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Panneau droit : détails de la tâche sélectionnée */}
                  <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/20 p-5 text-left">
                    {(() => {
                      const activeTask =
                        MAINTENANCE_TASKS.find((t) => t.id === selectedMaintId) ??
                        MAINTENANCE_TASKS[0];
                      const res = maintenanceResults[activeTask.id];
                      return (
                        <>
                          <div className="space-y-4">
                            <div>
                              <h2 className="text-xl font-bold text-white">
                                {activeTask.title}
                              </h2>
                              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                                {activeTask.desc}
                              </p>
                            </div>

                            <div className="space-y-1.5 text-xs text-zinc-300">
                              <p className="font-semibold text-zinc-200">
                                Conseils d’utilisation :
                              </p>
                              <ul className="list-disc space-y-1 pl-4 text-zinc-300/90">
                                {activeTask.tips.map((tip) => (
                                  <li key={tip}>{tip}</li>
                                ))}
                              </ul>
                            </div>

                            {res && (
                              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                                {res}
                              </div>
                            )}
                          </div>

                          <p className="mt-4 text-[11px] text-zinc-400">
                            {maintenanceTimestamps[activeTask.id]
                              ? `Dernière exécution : ${maintenanceTimestamps[activeTask.id]}`
                              : `Exécutées : ${Object.keys(maintenanceResults).length} / ${MAINTENANCE_TASKS.length}`}
                          </p>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Bouton circulaire Exécuter */}
                <div className="flex items-center justify-center gap-4 pt-2">
                  <button
                    type="button"
                    disabled={checkedMaintIds.length === 0 || Boolean(runningTaskId)}
                    onClick={async () => {
                      for (const id of checkedMaintIds) {
                        await handleRunMaintenanceTask(id);
                      }
                      setCheckedMaintIds([]);
                    }}
                    className={`flex h-20 w-20 items-center justify-center rounded-full border-2 bg-black/35 text-xs font-bold text-white backdrop-blur-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40 ${
                      checkedMaintIds.length > 0
                        ? 'border-[#38BDF8] shadow-[0_0_24px_rgba(56,189,248,0.45)]'
                        : 'border-white/25 shadow-lg'
                    }`}
                  >
                    {runningTaskId ? '...' : 'Exécuter'}
                  </button>
                  {checkedMaintIds.length > 0 && (
                    <span className="text-xs font-medium text-zinc-200">
                      {checkedMaintIds.length}{' '}
                      {checkedMaintIds.length > 1 ? 'tâches' : 'tâche'}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <ModuleHero
                title="Entretien"
                subtitle="Exécutez différents scripts pour optimiser rapidement les performances de votre système."
                features={[
                  {
                    icon: Wrench,
                    title: 'Améliorez les performances du disque',
                    desc: 'Entretenez vos lecteurs et vérifiez l’état du système de fichiers.',
                  },
                  {
                    icon: Sparkles,
                    title: 'Éliminez les erreurs des applications',
                    desc: 'Reconstruisez LaunchServices, videz le cache DNS et accélérez Spotlight.',
                  },
                ]}
                metaTop={`Tâches disponibles : ${MAINTENANCE_TASKS.length}`}
                metaBottom={`Exécutées : ${Object.keys(maintenanceResults).length} / ${MAINTENANCE_TASKS.length}`}
                accentGlowClass="border-fuchsia-500/35 bg-gradient-to-br from-fuchsia-500/20 to-purple-500/10 text-fuchsia-300 shadow-[0_0_40px_rgba(217,70,239,0.2)]"
                emblem={<Wrench className="h-20 w-20" />}
                secondaryAction={
                  <button
                    type="button"
                    onClick={() => setMaintenanceLoaded(true)}
                    className="rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-bold text-[#0B0D12] transition hover:bg-sky-300"
                  >
                    Voir les {MAINTENANCE_TASKS.length} tâches...
                  </button>
                }
              />
            )}
          </div>
        )}

        {/* VUE : DESTRUCTEUR */}
        {tab === 'shredder' && (
          <div key="shredder" className="tab-enter mx-auto max-w-4xl space-y-6">
            <div
              className="relative flex min-h-[480px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] p-8 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
              style={{
                background:
                  'radial-gradient(circle at 72% 45%, rgba(56,189,248,0.28), transparent 55%), linear-gradient(155deg, rgba(14,116,144,0.45), rgba(15,23,42,0.88))',
              }}
            >
              <div className="flex w-full items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setTab('settings');
                    setSettingsTab('assistant');
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/40"
                >
                  <Bot className="h-3.5 w-3.5 text-sky-300" />
                  Assistant
                </button>
              </div>

              <div className="my-4 grid grid-cols-1 items-center gap-8 md:grid-cols-12">
                <div className="space-y-6 text-left md:col-span-7">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight text-white">
                      Destructeur
                    </h1>
                    <p className="mt-1.5 text-sm text-zinc-100/85">
                      Effacez rapidement n’importe quel fichier ou dossier inutile, sans laisser de trace.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-sky-300">
                        <Flame className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Effacez les données sensibles sans souci
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-200/80">
                          Empêchez la restauration des fichiers supprimés à l’aide de la méthode d’effacement sécurisé adéquate.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-sky-300">
                        <FileWarning className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Corrigez certaines erreurs du système
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-200/80">
                          Supprimez facilement les éléments verrouillés par des processus en cours sans erreur.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={pickFileToShred}
                      className="rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-bold text-[#0B0D12] transition hover:bg-sky-300"
                    >
                      Sélectionner des fichiers…
                    </button>
                    {shredTarget && (
                      <span className="truncate text-xs text-zinc-200">
                        {shredTarget}
                      </span>
                    )}
                  </div>

                  {shredStatus && (
                    <p className="text-xs font-medium text-emerald-300">
                      {shredStatus}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-center md:col-span-5">
                  <div className="flex h-48 w-48 items-center justify-center rounded-full border border-sky-300/35 bg-gradient-to-b from-sky-400 to-blue-600 shadow-[0_24px_60px_rgba(37,99,235,0.45)]">
                    <Flame className="h-24 w-24 text-white" />
                  </div>
                </div>
              </div>

              {shredTarget ? (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={shredding}
                    onClick={handleShredFile}
                    className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#EF4444] bg-black/35 text-xs font-bold text-white shadow-[0_0_24px_rgba(239,68,68,0.45)] backdrop-blur-md transition hover:scale-105 disabled:opacity-50"
                  >
                    {shredding ? '...' : 'Détruire'}
                  </button>
                </div>
              ) : (
                <div className="h-4" />
              )}
            </div>
          </div>
        )}

        {/* VUE : MISES À JOUR */}
        {tab === 'updates' && (
          <div key="updates" className="tab-enter mx-auto max-w-4xl space-y-6">
            <ModuleHero
              title="Mises à jour Takkit"
              subtitle="Synchronisez le moteur antivirus et les signatures de menaces TonssProtect Cloud."
              features={[
                {
                  icon: RefreshCw,
                  title: 'Signatures en temps réel',
                  desc: 'Vérifie la disponibilité de nouvelles empreintes SHA-256 dans TonssBase.',
                },
                {
                  icon: Cloud,
                  title: 'Moteur v1.0.0',
                  desc: `Statut Cloud : ${cloudStatus === 'connected' ? 'Connecté' : 'Hors ligne'}.`,
                },
              ]}
              metaTop={`Dernière vérification : ${lastUpdateCheck}`}
              metaBottom="Canal : Production (TonssProtect)"
              accentGlowClass="border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]"
              emblem={<RefreshCw className="h-20 w-20" />}
              actionLabel={checkingUpdates ? '...' : 'Vérifier'}
              actionDisabled={checkingUpdates}
              onAction={handleCheckUpdates}
            />
          </div>
        )}

        {/* VUE : PARAMÈTRES (STYLE PRÉFÉRENCES MACOS) */}
        {tab === 'settings' && (
          <div key="settings" className="tab-enter mx-auto max-w-3xl space-y-5">
            <div className="glass-panel overflow-hidden rounded-2xl">
              {/* Barre d'icônes supérieure */}
              <div className="border-b border-white/[0.08] bg-[#0B0D12]/60 px-4 py-3">
                <p className="mb-3 text-center text-xs font-semibold text-zinc-300">
                  {
                    (
                      {
                        general: 'Général',
                        scan: 'Analyse',
                        notifications: 'Notifications',
                        menu: 'Menu',
                        assistant: 'Assistant',
                        protection: 'Protection',
                        disk: 'Accès au disque',
                        stats: 'Statistiques d’utilisation',
                        exclusions: 'Liste d’exclusion',
                      } as Record<SettingsTab, string>
                    )[settingsTab]
                  }
                </p>
                <div className="grid grid-cols-9 gap-1">
                  {(
                    [
                      { id: 'general', label: 'Général', icon: Settings },
                      { id: 'scan', label: 'Analyse', icon: Radar },
                      { id: 'notifications', label: 'Notifications', icon: Bell },
                      { id: 'menu', label: 'Menu', icon: PanelTop },
                      { id: 'assistant', label: 'Assistant', icon: Bot },
                      { id: 'protection', label: 'Protection', icon: Shield },
                      { id: 'disk', label: 'Accès disque', icon: HardDrive },
                      { id: 'stats', label: 'Statistiques', icon: BarChart3 },
                      { id: 'exclusions', label: 'Exclusions', icon: Ban },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = settingsTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSettingsTab(item.id)}
                        className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-medium transition ${
                          active
                            ? 'bg-white/[0.09] text-[#F59E0B] shadow-inner'
                            : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contenu de l'onglet actif */}
              <div className="p-6 text-xs text-zinc-200">
                {settingsTab === 'general' && (
                  <div className="space-y-6">
                    {!hasValidAccess && (
                      <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                        Essai terminé ou abonnement expiré : certains paramètres avancés sont verrouillés jusqu’au renouvellement.
                      </div>
                    )}
                    <div className="space-y-3 border-b border-white/[0.08] pb-5">
                      <label className="flex items-center gap-3">
                        <span className="w-36 text-right text-zinc-400">Sons :</span>
                        <input
                          type="checkbox"
                          checked={soundEnabled}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setSoundEnabled(next);
                            localStorage.setItem('takkit_sounds', String(next));
                            if (next) playChime('ok');
                          }}
                          className="h-4 w-4 accent-[#EAB308]"
                        />
                        <span>Signaler les principales actions de Takkit par un son</span>
                      </label>

                      <label className="flex items-center gap-3">
                        <span className="w-36 text-right text-zinc-400">Arrière-plan :</span>
                        <input
                          type="checkbox"
                          disabled={!hasValidAccess}
                          checked={hasValidAccess ? backgroundProtection : false}
                          onChange={(e) => setBackgroundProtection(e.target.checked)}
                          className="h-4 w-4 accent-[#EAB308] disabled:opacity-40"
                        />
                        <span>Toujours tourner en arrière-plan quand la fenêtre est fermée</span>
                      </label>
                    </div>

                    <div className="space-y-3 border-b border-white/[0.08] pb-5">
                      <label className="flex items-center gap-3">
                        <span className="w-36 text-right text-zinc-400">Mises à jour :</span>
                        <input
                          type="checkbox"
                          checked={autoUpdate}
                          onChange={(e) => setAutoUpdate(e.target.checked)}
                          className="h-4 w-4 accent-[#EAB308]"
                        />
                        <span>Mettre à jour Takkit automatiquement</span>
                      </label>

                      <div className="flex items-start gap-3">
                        <span className="w-36 shrink-0" />
                        <div>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={betaUpdates}
                              onChange={(e) => setBetaUpdates(e.target.checked)}
                              className="h-4 w-4 accent-[#EAB308]"
                            />
                            <span>Proposer d’installer les versions bêta</span>
                          </label>
                          <p className="mt-1 max-w-md text-[11px] text-zinc-400">
                            Remarque : les versions bêta peuvent inclure des nouveautés en cours de test.
                          </p>
                          <div className="mt-3 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={handleCheckUpdates}
                              disabled={checkingUpdates}
                              className="rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 py-1.5 font-semibold text-white hover:bg-white/[0.1]"
                            >
                              {checkingUpdates ? 'Vérification...' : 'Rechercher des mises à jour'}
                            </button>
                            <span className="text-[11px] text-zinc-400">
                              Dernière recherche : {lastUpdateCheck}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 border-b border-white/[0.08] pb-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-zinc-300">Langue de l’application Takkit :</span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setAppLang('fr')}
                            className={`rounded-lg border px-3 py-1 text-[11px] font-semibold transition ${
                              appLang === 'fr'
                                ? 'border-[#EAB308] bg-[#EAB308]/20 text-white'
                                : 'border-white/10 bg-[#0B0D12] text-zinc-400 hover:text-white'
                            }`}
                          >
                            Français
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppLang('en')}
                            className={`rounded-lg border px-3 py-1 text-[11px] font-semibold transition ${
                              appLang === 'en'
                                ? 'border-[#EAB308] bg-[#EAB308]/20 text-white'
                                : 'border-white/10 bg-[#0B0D12] text-zinc-400 hover:text-white'
                            }`}
                          >
                            English
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-zinc-300">
                        Ne pas supprimer les langues suivantes du système ni des applications :
                      </p>
                      <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#0B0D12]/80">
                        <div className="max-h-32 divide-y divide-white/[0.06] overflow-y-auto">
                          {protectedLangs.map((lang) => (
                            <button
                              key={lang}
                              type="button"
                              onClick={() => {
                                setSelectedLang(lang);
                                if (lang.toLowerCase().includes('fr')) setAppLang('fr');
                                if (lang.toLowerCase().includes('ang') || lang.toLowerCase().includes('en')) setAppLang('en');
                              }}
                              className={`flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition ${
                                selectedLang === lang ? 'bg-[#EAB308]/20 text-white' : 'hover:bg-white/[0.04]'
                              }`}
                            >
                              <span>{lang}</span>
                              {((appLang === 'fr' && lang.toLowerCase().includes('fr')) ||
                                (appLang === 'en' && (lang.toLowerCase().includes('ang') || lang.toLowerCase().includes('en')))) && (
                                <span className="text-[10px] font-semibold text-[#10B981]">Active</span>
                              )}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 border-t border-white/[0.08] bg-[#13161F]/80 px-2 py-1.5">
                          <input
                            type="text"
                            value={newLangInput}
                            onChange={(e) => setNewLangInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const trimmed = newLangInput.trim();
                                if (trimmed && !protectedLangs.includes(trimmed)) {
                                  setProtectedLangs((prev) => [...prev, trimmed]);
                                  setNewLangInput('');
                                }
                              }
                            }}
                            placeholder="Ajouter une langue..."
                            className="flex-1 bg-transparent px-1 text-[11px] text-white outline-none placeholder:text-zinc-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = newLangInput.trim();
                              if (trimmed && !protectedLangs.includes(trimmed)) {
                                setProtectedLangs((prev) => [...prev, trimmed]);
                                setNewLangInput('');
                              }
                            }}
                            className="rounded p-1 text-zinc-300 hover:bg-white/[0.08]"
                            title="Ajouter"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedLang) {
                                setProtectedLangs((prev) => prev.filter((l) => l !== selectedLang));
                                setSelectedLang(null);
                              }
                            }}
                            className="rounded p-1 text-zinc-300 hover:bg-white/[0.08]"
                            title="Retirer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'scan' && (
                  <div className="space-y-5">
                    <p className="text-zinc-300">
                      Sélectionner les éléments à prendre en compte lors des analyses :
                    </p>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                      {/* Colonne gauche */}
                      <div className="space-y-2 md:col-span-4">
                        <button
                          type="button"
                          onClick={() => setScanScopeView('smart')}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                            scanScopeView === 'smart'
                              ? 'bg-white/[0.12] text-white'
                              : 'text-zinc-400 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/20 text-sky-400">
                            <Radar className="h-3.5 w-3.5" />
                          </div>
                          <span className="font-medium">Analyse intelligente</span>
                        </button>

                        <p className="px-2 pt-2 text-[11px] font-semibold text-zinc-500">
                          Modules
                        </p>

                        <button
                          type="button"
                          onClick={() => setScanScopeView('system')}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                            scanScopeView === 'system'
                              ? 'bg-white/[0.12] text-white'
                              : 'text-zinc-400 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-fuchsia-500/20 text-fuchsia-400">
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          </div>
                          <span className="font-medium">Système</span>
                        </button>
                      </div>

                      {/* Panneau droit */}
                      <div className="md:col-span-8">
                        <p className="mb-2 text-[11px] text-zinc-400">
                          {scanScopeView === 'smart'
                            ? 'Modules pris en compte dans l’analyse intelligente :'
                            : 'Éléments à analyser dans le module Système :'}
                        </p>
                        <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-white/[0.1] bg-[#0B0D12]/80 p-3.5">
                          {scanScopeView === 'smart'
                            ? (
                                [
                                  { id: 'system', label: 'Système', icon: SlidersHorizontal, badge: 'bg-fuchsia-500/20 text-fuchsia-400' },
                                  { id: 'trash', label: 'Corbeilles', icon: Trash, badge: 'bg-emerald-500/20 text-emerald-400' },
                                  { id: 'attachments', label: 'Pièces jointes & documents', icon: FileSearch, badge: 'bg-sky-500/20 text-sky-400' },
                                  { id: 'malicious', label: 'Fichiers malveillants', icon: Bug, badge: 'bg-rose-500/20 text-rose-400' },
                                  { id: 'performance', label: 'Performances', icon: Wrench, badge: 'bg-amber-500/20 text-amber-400' },
                                ] as const
                              ).map((mod) => {
                                const Icon = mod.icon;
                                const checked = scanModules[mod.id] ?? true;
                                return (
                                  <label
                                    key={mod.id}
                                    className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setScanModules((prev) => ({
                                          ...prev,
                                          [mod.id]: e.target.checked,
                                        }))
                                      }
                                      className="h-4 w-4 accent-[#F59E0B]"
                                    />
                                    <div className={`flex h-6 w-6 items-center justify-center rounded-full ${mod.badge}`}>
                                      <Icon className="h-3.5 w-3.5" />
                                    </div>
                                    <span className="font-medium text-white">{mod.label}</span>
                                  </label>
                                );
                              })
                            : (
                                [
                                  { id: 'old_updates', label: 'Anciennes mises à jour', icon: RefreshCw, badge: 'bg-orange-500/20 text-orange-400' },
                                  { id: 'doc_versions', label: 'Versions de documents', icon: FileSearch, badge: 'bg-emerald-500/20 text-emerald-400' },
                                  { id: 'xcode_junk', label: 'Fichiers Xcode inutiles', icon: Wrench, badge: 'bg-sky-500/20 text-sky-400' },
                                  { id: 'broken_login', label: 'Éléments d’ouverture endommagés', icon: FileWarning, badge: 'bg-amber-500/20 text-amber-400' },
                                  { id: 'unused_dmg', label: 'Images disque inutilisées', icon: HardDrive, badge: 'bg-zinc-500/20 text-zinc-300' },
                                  { id: 'user_logs', label: 'Fichiers d’historique utilisateur', icon: Clock, badge: 'bg-indigo-500/20 text-indigo-400' },
                                  { id: 'system_logs', label: 'Fichiers d’historique système', icon: SlidersHorizontal, badge: 'bg-purple-500/20 text-purple-400' },
                                  { id: 'lang_files', label: 'Fichiers de traduction', icon: Sparkles, badge: 'bg-sky-500/20 text-sky-400' },
                                  { id: 'sys_cache', label: 'Fichiers cache système', icon: HardDrive, badge: 'bg-blue-500/20 text-blue-400' },
                                  { id: 'user_cache', label: 'Fichiers cache utilisateur', icon: FolderSearch, badge: 'bg-amber-500/20 text-amber-400' },
                                  { id: 'downloads', label: 'Téléchargements', icon: PackageX, badge: 'bg-cyan-500/20 text-cyan-400' },
                                  { id: 'deleted_users', label: 'Utilisateurs supprimés', icon: EyeOff, badge: 'bg-zinc-500/20 text-zinc-300' },
                                  { id: 'universal_binaries', label: 'Binaires universels', icon: Shield, badge: 'bg-rose-500/20 text-rose-400' },
                                  { id: 'ios_backups', label: 'Sauvegardes d’appareil iOS', icon: RefreshCw, badge: 'bg-indigo-500/20 text-indigo-400' },
                                ] as const
                              ).map((sub) => {
                                const Icon = sub.icon;
                                const checked = systemSubItems[sub.id] ?? true;
                                return (
                                  <label
                                    key={sub.id}
                                    className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setSystemSubItems((prev) => ({
                                          ...prev,
                                          [sub.id]: e.target.checked,
                                        }))
                                      }
                                      className="h-4 w-4 accent-[#F59E0B]"
                                    />
                                    <div className={`flex h-6 w-6 items-center justify-center rounded-full ${sub.badge}`}>
                                      <Icon className="h-3.5 w-3.5" />
                                    </div>
                                    <span className="font-medium text-white">{sub.label}</span>
                                  </label>
                                );
                              })}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-white/[0.08] pt-4">
                      <p className="mb-2 font-semibold text-white">
                        Fréquence de l’analyse automatique
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'daily', label: 'Par jour (Quotidien)' },
                            { id: 'weekly', label: 'Par semaine (Hebdomadaire)' },
                            { id: 'manual', label: 'Manuel uniquement' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setScanSchedule(opt.id)}
                            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              scanSchedule === opt.id
                                ? 'border-[#EAB308] bg-[#EAB308]/15 text-white'
                                : 'border-white/[0.08] bg-[#0B0D12] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={deepDocScan}
                        onChange={(e) => setDeepDocScan(e.target.checked)}
                        className="h-4 w-4 accent-[#EAB308]"
                      />
                      <span>Analyser en profondeur les documents téléchargés et pièces jointes</span>
                    </label>
                  </div>
                )}

                {settingsTab === 'notifications' && (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    <div className="flex flex-col items-center pt-4 md:col-span-3">
                      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-[0_0_28px_rgba(56,189,248,0.3)]">
                        <Bell className="h-12 w-12" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-white">Notifications</p>
                    </div>

                    <div className="space-y-3.5 md:col-span-9">
                      <p className="text-zinc-300">
                        Takkit contrôle les éléments vitaux de votre appareil à votre place. Sélectionnez les éléments pour lesquels vous souhaitez recevoir des notifications.
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={notifyReminders}
                            onChange={(e) => {
                              const next = e.target.checked;
                              setNotifyReminders(next);
                              if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                                Notification.requestPermission().catch(() => {});
                              }
                            }}
                            className="h-4 w-4 accent-[#F59E0B]"
                          />
                          <span>Me rappeler régulièrement de lancer une analyse intelligente</span>
                        </label>
                        <select
                          value={notifPrefs.remindFreq}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, remindFreq: e.target.value }))
                          }
                          className="rounded-lg border border-white/[0.12] bg-[#0B0D12] px-2 py-1 text-[11px] text-white outline-none"
                        >
                          <option>Tous les jours</option>
                          <option>Toutes les semaines</option>
                          <option>Tous les mois</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={notifyThreats}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setNotifyThreats(next);
                            if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                              Notification.requestPermission().catch(() => {});
                            }
                          }}
                          className="h-4 w-4 accent-[#F59E0B]"
                        />
                        <span>M’avertir dès qu’un virus, lien ou document suspect est bloqué</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span>Avertir si l’espace libre est inférieur à</span>
                        <select
                          value={notifPrefs.diskThreshold}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, diskThreshold: e.target.value }))
                          }
                          className="rounded-lg border border-white/[0.12] bg-[#0B0D12] px-2 py-1 text-[11px] text-white outline-none"
                        >
                          <option>10 Go</option>
                          <option>20 Go</option>
                          <option>50 Go</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span>Avertir si la corbeille dépasse</span>
                        <select
                          value={notifPrefs.trashThreshold}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, trashThreshold: e.target.value }))
                          }
                          className="rounded-lg border border-white/[0.12] bg-[#0B0D12] px-2 py-1 text-[11px] text-white outline-none"
                        >
                          <option>1 Go</option>
                          <option>2 Go</option>
                          <option>5 Go</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span>Notifier si les fichiers inutiles dépassent</span>
                        <select
                          value={notifPrefs.junkThreshold}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, junkThreshold: e.target.value }))
                          }
                          className="rounded-lg border border-white/[0.12] bg-[#0B0D12] px-2 py-1 text-[11px] text-white outline-none"
                        >
                          <option>2 Go</option>
                          <option>5 Go</option>
                          <option>10 Go</option>
                        </select>
                      </div>

                      <label className="flex items-start gap-2.5 pt-1">
                        <input
                          type="checkbox"
                          checked={notifPrefs.uninstallPrompt}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, uninstallPrompt: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p>Proposer de désinstaller correctement les applications</p>
                          <p className="text-[11px] text-zinc-400">
                            Lorsque vous supprimez une application, vous êtes invité à retirer ses fichiers associés.
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={notifPrefs.frozenAppAlert}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, frozenAppAlert: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p>Avertir lorsqu’une application est bloquée</p>
                          <p className="text-[11px] text-zinc-400">
                            Si une application ne répond plus, vous pouvez forcer facilement sa fermeture.
                          </p>
                        </div>
                      </label>

                      <label className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={notifPrefs.lowRamAlert}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, lowRamAlert: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#F59E0B]"
                        />
                        <span>Avertir en cas de manque de mémoire vive</span>
                      </label>

                      <label className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={notifPrefs.appUpdatesAlert}
                          onChange={(e) =>
                            setNotifPrefs((p) => ({ ...p, appUpdatesAlert: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#F59E0B]"
                        />
                        <span>Signaler lorsque les applications doivent être mises à jour</span>
                      </label>
                    </div>
                  </div>
                )}

                {settingsTab === 'menu' && (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                    {/* Colonne gauche */}
                    <div className="space-y-1.5 md:col-span-4">
                      <button
                        type="button"
                        onClick={() => setMenuSection('app')}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                          menuSection === 'app'
                            ? 'bg-white/[0.12] text-white'
                            : 'text-zinc-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <PanelTop className="h-4 w-4 text-sky-400" />
                        <span className="font-medium">Application du menu</span>
                      </button>

                      <p className="px-2 pt-2 text-[11px] font-semibold text-zinc-500">
                        Instruments
                      </p>

                      <button
                        type="button"
                        onClick={() => setMenuSection('recommendations')}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                          menuSection === 'recommendations'
                            ? 'bg-white/[0.12] text-white'
                            : 'text-zinc-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <Sparkles className="h-4 w-4 text-amber-400" />
                        <span className="font-medium">Recommandations</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMenuSection('dropbox')}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                          menuSection === 'dropbox'
                            ? 'bg-white/[0.12] text-white'
                            : 'text-zinc-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <Cloud className="h-4 w-4 text-sky-400" />
                        <span className="font-medium">Dropbox</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMenuSection('drives')}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                          menuSection === 'drives'
                            ? 'bg-white/[0.12] text-white'
                            : 'text-zinc-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <HardDrive className="h-4 w-4 text-emerald-400" />
                        <span className="font-medium">Disques externes</span>
                      </button>
                    </div>

                    {/* Panneau droit avec aperçu */}
                    <div className="grid grid-cols-1 gap-4 md:col-span-8 md:grid-cols-12">
                      <div className="space-y-4 md:col-span-6">
                        {menuSection === 'app' && (
                          <>
                            <div>
                              <h3 className="text-sm font-bold text-white">Menu de Takkit</h3>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                                Le menu offre un aperçu rapide des principaux indicateurs système et permet d’accéder à la protection en un clic.
                              </p>
                            </div>
                            <label className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={showMenuBarIcon}
                                onChange={(e) => setShowMenuBarIcon(e.target.checked)}
                                className="h-4 w-4 accent-[#F59E0B]"
                              />
                              <span className="font-medium text-white">Activer le menu</span>
                            </label>
                          </>
                        )}

                        {menuSection === 'recommendations' && (
                          <>
                            <div>
                              <h3 className="text-sm font-bold text-white">Recommandations</h3>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                                Accédez à une liste d’actions rapides permettant de garder votre appareil protégé et performant.
                              </p>
                            </div>
                            <label className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={menuWidgets.recommendations}
                                onChange={(e) =>
                                  setMenuWidgets((w) => ({ ...w, recommendations: e.target.checked }))
                                }
                                className="h-4 w-4 accent-[#F59E0B]"
                              />
                              <span className="font-medium text-white">Afficher dans le menu</span>
                            </label>
                          </>
                        )}

                        {menuSection === 'dropbox' && (
                          <>
                            <div>
                              <h3 className="text-sm font-bold text-white">Dropbox</h3>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                                Voyez d’un coup d’œil la quantité d’espace de stockage Dropbox restante.
                              </p>
                            </div>
                            <label className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={menuWidgets.dropbox}
                                onChange={(e) =>
                                  setMenuWidgets((w) => ({ ...w, dropbox: e.target.checked }))
                                }
                                className="h-4 w-4 accent-[#F59E0B]"
                              />
                              <span className="font-medium text-white">Afficher dans le menu</span>
                            </label>
                          </>
                        )}

                        {menuSection === 'drives' && (
                          <>
                            <div>
                              <h3 className="text-sm font-bold text-white">Disques externes</h3>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                                Le menu de Takkit liste l’ensemble de vos périphériques de stockage externes pour y accéder facilement et supprimer les fichiers inutiles ou suspects.
                              </p>
                            </div>
                            <label className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={menuWidgets.cleanOnEject}
                                onChange={(e) =>
                                  setMenuWidgets((w) => ({ ...w, cleanOnEject: e.target.checked }))
                                }
                                className="h-4 w-4 accent-[#F59E0B]"
                              />
                              <span className="font-medium text-white">
                                Nettoyer automatiquement à l’éjection
                              </span>
                            </label>
                            <label className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={menuWidgets.scanLargeDrives}
                                onChange={(e) =>
                                  setMenuWidgets((w) => ({ ...w, scanLargeDrives: e.target.checked }))
                                }
                                className="h-4 w-4 accent-[#F59E0B]"
                              />
                              <span className="font-medium text-white">
                                Analyser les disques de plus de 128 Go
                              </span>
                            </label>
                          </>
                        )}
                      </div>

                      {/* Aperçu du popover */}
                      <div className="md:col-span-6">
                        <div className="rounded-xl border border-white/[0.1] bg-[#0B0D12]/90 p-3 text-[10px]">
                          <div
                            className={`rounded-lg p-1.5 transition ${
                              menuSection === 'recommendations'
                                ? 'border border-[#F59E0B] bg-[#F59E0B]/5'
                                : 'border border-transparent'
                            } ${menuWidgets.recommendations ? 'opacity-100' : 'opacity-40'}`}
                          >
                            <p className="mb-1.5 font-bold text-zinc-200">Recommandations</p>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="rounded-lg border border-white/[0.08] bg-[#13161F] p-2">
                                <p className="text-zinc-300">Libérer de l’espace</p>
                                <div className="mt-1.5 rounded bg-[#FACC15] py-0.5 text-center font-bold text-[#0B0D12]">
                                  Nettoyer
                                </div>
                              </div>
                              <div className="rounded-lg border border-white/[0.08] bg-[#13161F] p-2">
                                <p className="text-zinc-300">Analyse rapide</p>
                                <div className="mt-1.5 rounded bg-[#FACC15] py-0.5 text-center font-bold text-[#0B0D12]">
                                  Analyser
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="mt-2 rounded-lg border border-white/[0.08] bg-[#13161F] p-2">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white">Protection Takkit</span>
                              <span className="text-[#10B981]">Protégé</span>
                            </div>
                            <p className="mt-0.5 text-zinc-400">
                              Pare-feu strict : {strictFirewall ? 'Actif' : 'Pause'}
                            </p>
                          </div>

                          <div
                            className={`mt-2 grid grid-cols-2 gap-1.5 rounded-lg p-1 transition ${
                              menuSection === 'drives' || menuSection === 'dropbox'
                                ? 'border border-[#F59E0B] bg-[#F59E0B]/5'
                                : 'border border-transparent'
                            }`}
                          >
                            {menuSection === 'dropbox' ? (
                              <>
                                <div className="rounded-lg border border-[#F59E0B]/60 bg-[#13161F] p-1.5">
                                  <p className="font-semibold text-white">Dropbox</p>
                                  <p className="text-zinc-400">
                                    {menuWidgets.dropbox ? 'Espace suivi' : 'Masqué'}
                                  </p>
                                </div>
                                <div className="rounded-lg border border-white/[0.08] bg-[#13161F] p-1.5">
                                  <p className="font-semibold text-white">Corbeille</p>
                                  <p className="text-zinc-400">Libérer</p>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="rounded-lg border border-white/[0.08] bg-[#13161F] p-1.5">
                                  <p className="font-semibold text-white">Disque</p>
                                  <p className="text-zinc-400">Disponible</p>
                                </div>
                                <div className="rounded-lg border border-white/[0.08] bg-[#13161F] p-1.5">
                                  <p className="font-semibold text-white">Mémoire</p>
                                  <p className="text-zinc-400">Optimisée</p>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="mt-2 border-t border-white/[0.08] pt-1.5 text-center font-semibold text-zinc-300">
                            Ouvrir Takkit
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'assistant' && (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    <div className="flex flex-col items-center pt-2 md:col-span-3">
                      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/80 to-indigo-700/90 text-white shadow-[0_0_28px_rgba(139,92,246,0.3)]">
                        <Bot className="h-11 w-11" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-white">Assistant</p>
                    </div>

                    <div className="space-y-4 md:col-span-9">
                      <p className="leading-relaxed text-zinc-300">
                        Votre assistant personnel virtuel vous accompagne en permanence dans Takkit. Recevez des suggestions automatiques au bon moment ou vérifiez vos doutes sur la marche à suivre.
                      </p>

                      <label className="flex items-start gap-2.5 pt-1">
                        <input
                          type="checkbox"
                          checked={assistantSilent}
                          onChange={(e) => setAssistantSilent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p className="font-medium text-white">Activer le mode silencieux</p>
                          <p className="mt-0.5 text-[11px] text-zinc-400">
                            L’assistant ne se manifestera pas automatiquement, mais vous pouvez y accéder à tout moment pour obtenir des conseils.
                          </p>
                        </div>
                      </label>

                      <div className="rounded-xl border border-white/[0.1] bg-[#0B0D12]/80 p-4 space-y-3">
                        <p className="text-xs font-bold text-white">
                          Diagnostic rapide de l’Assistant
                        </p>
                        <p className="text-[11px] text-zinc-300">
                          {findings.length > 0
                            ? `⚠️ ${findings.length} menace(s) en attente d’action.`
                            : trashInfo.size_mb > 50
                              ? `🧹 ${trashInfo.size_mb} Mo peuvent être libérés dans votre corbeille.`
                              : !strictFirewall
                                ? '🛡️ Le pare-feu strict est en pause : réactivez-le pour bloquer les traceurs.'
                                : '✅ Votre appareil est protégé et optimisé.'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTab('dashboard');
                              runQuickSystemScan();
                            }}
                            className="rounded-lg bg-[#EAB308] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#EF4444]"
                          >
                            Lancer une analyse
                          </button>
                          <button
                            type="button"
                            onClick={() => setTab('trash')}
                            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/10"
                          >
                            Vérifier la corbeille
                          </button>
                          <button
                            type="button"
                            onClick={() => setTab('firewall')}
                            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/10"
                          >
                            État du pare-feu
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'protection' && (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    <div className="flex flex-col items-center pt-2 text-center md:col-span-3">
                      <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-white/[0.12] bg-[#0B0D12] p-3 shadow-lg">
                        <img
                          src="./logo-takkit.svg"
                          alt="Logo Takkit"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                        Technologie
                      </p>
                      <p className="text-[11px] font-semibold text-white">TonssProtect Engine</p>
                    </div>

                    <div className="space-y-4 md:col-span-9">
                      <p className="text-zinc-300">
                        Pour une protection maximale, profitez de la surveillance en temps réel, de l’analyse en arrière-plan et du pare-feu strict de Takkit.
                      </p>

                      <label className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={protectionPrefs.realtime}
                          onChange={(e) =>
                            setProtectionPrefs((p) => ({ ...p, realtime: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p className="font-medium text-white">Activer la surveillance en temps réel</p>
                          <p className="text-[11px] text-zinc-400">
                            Takkit détecte les menaces actives et vous permet de les isoler instantanément.
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={backgroundProtection}
                          onChange={(e) => setBackgroundProtection(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p className="font-medium text-white">Détecter les menaces en arrière-plan</p>
                          <p className="text-[11px] text-zinc-400">
                            Détecte les virus, liens, fichiers et documents suspects avant même qu’ils ne deviennent actifs.
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={strictFirewall}
                          onChange={(e) => setStrictFirewall(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p className="font-medium text-white">Pare-feu strict & Anti-pistage web</p>
                          <p className="text-[11px] text-zinc-400">
                            Bloque les traceurs publicitaires, sites pièges et connexions non sécurisées lors de la navigation.
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={protectionPrefs.scanDmg}
                          onChange={(e) =>
                            setProtectionPrefs((p) => ({ ...p, scanDmg: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p className="font-medium text-white">Analyser les images disque (DMG / installateurs)</p>
                          <p className="text-[11px] text-zinc-400">
                            Vérifie le contenu des paquets téléchargés avant leur ouverture.
                          </p>
                        </div>
                      </label>

                      <div className="border-t border-white/[0.08] pt-4">
                        <p className="font-semibold text-white">
                          Configuration de l’analyse des fichiers malveillants
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Ajustez le niveau entre vitesse d’exécution et analyse approfondie :
                        </p>
                        <div className="mt-3">
                          <input
                            type="range"
                            min={1}
                            max={3}
                            step={1}
                            value={protectionPrefs.depth}
                            onChange={(e) =>
                              setProtectionPrefs((p) => ({ ...p, depth: Number(e.target.value) }))
                            }
                            className="w-full accent-[#F59E0B]"
                          />
                          <div className="mt-1 flex justify-between text-[11px] text-zinc-400">
                            <span>Priorité à la vitesse</span>
                            <span className="text-[#F59E0B]">Recommandé</span>
                            <span>Analyse plus approfondie</span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-white/[0.08] pt-4">
                        <p className="font-semibold text-white">Options d’analyse</p>
                        <label className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={protectionPrefs.scanAttachments}
                            onChange={(e) =>
                              setProtectionPrefs((p) => ({ ...p, scanAttachments: e.target.checked }))
                            }
                            className="h-4 w-4 accent-[#F59E0B]"
                          />
                          <span>Analyser les pièces jointes</span>
                        </label>
                        <label className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={protectionPrefs.scanArchives}
                            onChange={(e) =>
                              setProtectionPrefs((p) => ({ ...p, scanArchives: e.target.checked }))
                            }
                            className="h-4 w-4 accent-[#F59E0B]"
                          />
                          <span>Analyser les archives</span>
                        </label>
                        <label className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={protectionPrefs.scanUsb}
                            onChange={(e) =>
                              setProtectionPrefs((p) => ({ ...p, scanUsb: e.target.checked }))
                            }
                            className="h-4 w-4 accent-[#F59E0B]"
                          />
                          <span>Analyser les supports USB</span>
                        </label>
                      </div>

                      <div className="border-t border-white/[0.08] pt-4">
                        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                          Dossier de quarantaine local
                        </label>
                        <input
                          type="text"
                          value={quarantineDir}
                          onChange={(e) => setQuarantineDir(e.target.value)}
                          className="w-full rounded-xl border border-white/[0.1] bg-[#0B0D12] px-3 py-2 text-xs text-white outline-none focus:border-[#EAB308]/60"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'disk' && (
                  <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
                    <div className="md:col-span-5">
                      <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0B0D12]/90 p-4">
                        <div className="space-y-2 opacity-60">
                          <div className="flex items-center justify-between rounded-lg bg-white/[0.06] px-2.5 py-1.5">
                            <span className="text-[11px] font-medium text-white">Takkit</span>
                            <span className="h-3 w-6 rounded-full bg-sky-500/70" />
                          </div>
                          <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                            <span className="text-[11px] text-zinc-400">Takkit Protection</span>
                            <span className="h-3 w-6 rounded-full bg-sky-500/70" />
                          </div>
                          <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                            <span className="text-[11px] text-zinc-400">Takkit Menu</span>
                            <span className="h-3 w-6 rounded-full bg-sky-500/70" />
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={verifyDiskAccess}
                            className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-[10px] font-semibold text-sky-300 transition hover:bg-sky-500/30"
                          >
                            Confidentialité & Sécurité
                          </button>
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#10B981] text-white shadow-[0_0_20px_rgba(16,185,129,0.45)]">
                            <CheckCircle2 className="h-6 w-6" />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 md:col-span-7">
                      <h3 className="text-sm font-bold text-white">
                        Accès complet au disque activé pour Takkit
                      </h3>
                      <p className="leading-relaxed text-zinc-300">
                        La fonctionnalité Accès complet au disque permet de désigner les applications qui sont sans danger pour vos données.
                      </p>
                      <p className="leading-relaxed text-zinc-400">
                        Vous pouvez désormais profiter pleinement de l’analyse complète. De notre côté, nous garantissons la confidentialité et la protection de vos données.
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={verifyDiskAccess}
                          className="rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 py-2 font-semibold text-white hover:bg-white/[0.1]"
                        >
                          Vérifier l’accès au disque
                        </button>
                        {diskAccessStatus && (
                          <span className="text-[11px] text-[#10B981]">{diskAccessStatus}</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'stats' && (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    <div className="flex flex-col items-center pt-2 text-center md:col-span-3">
                      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500/80 to-purple-700/90 text-white shadow-[0_0_28px_rgba(192,38,211,0.3)]">
                        <BarChart3 className="h-11 w-11" />
                      </div>
                      <p className="mt-3 text-xs font-semibold text-white">
                        Collecte de statistiques
                      </p>
                      <label className="mt-3 flex items-center gap-2 text-[11px] text-zinc-300">
                        <input
                          type="checkbox"
                          checked={statsCollect}
                          onChange={(e) => setStatsCollect(e.target.checked)}
                          className="h-4 w-4 accent-[#F59E0B]"
                        />
                        <span>Activer la collecte</span>
                      </label>
                    </div>

                    <div className="space-y-4 md:col-span-9">
                      <p className="leading-relaxed text-zinc-300">
                        Takkit respecte votre vie privée et fonctionne sans télémétrie intrusive. Vous pouvez activer ou désactiver totalement les statistiques locales à tout moment.
                      </p>

                      <label className="flex items-start gap-2.5 pt-1">
                        <input
                          type="checkbox"
                          checked={statsShare}
                          onChange={(e) => setStatsShare(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <div>
                          <p className="font-medium text-white">Partager mes statistiques d’utilisation</p>
                          <p className="mt-0.5 text-[11px] text-zinc-400">
                            Aide Tonss Production à améliorer la précision de détection et les prochaines mises à jour.
                          </p>
                        </div>
                      </label>

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#0B0D12]/80 p-4">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            Données locales enregistrées
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-400">
                            {scanHistory.length} analyse(s) mémorisée(s) ·{' '}
                            {scanHistory.reduce((acc, h) => acc + h.scanned, 0)} fichiers vérifiés
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setScanHistory([]);
                            setBlockedCount(0);
                          }}
                          className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/10"
                        >
                          Réinitialiser les statistiques
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'exclusions' && (
                  <div className="space-y-4">
                    <p className="text-zinc-300">
                      Consultez et gérez les éléments précédemment exclus des résultats d’analyse :
                    </p>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                      {/* Liste des modules à gauche */}
                      <div className="space-y-1 rounded-xl border border-white/[0.1] bg-[#0B0D12]/80 p-2 md:col-span-4">
                        {(
                          [
                            { id: 'system', label: 'Système', icon: SlidersHorizontal, badge: 'bg-fuchsia-500/20 text-fuchsia-400' },
                            { id: 'attachments', label: 'Pièces jointes', icon: FileSearch, badge: 'bg-sky-500/20 text-sky-400' },
                            { id: 'malicious', label: 'Fichiers malveillants', icon: Bug, badge: 'bg-rose-500/20 text-rose-400' },
                            { id: 'updates', label: 'Mise à jour', icon: RefreshCw, badge: 'bg-emerald-500/20 text-emerald-400' },
                            { id: 'other', label: 'Autres fichiers', icon: FolderSearch, badge: 'bg-orange-500/20 text-orange-400' },
                            { id: 'uninstall', label: 'Désinstallateur', icon: PackageX, badge: 'bg-blue-500/20 text-blue-400' },
                          ] as const
                        ).map((mod) => {
                          const Icon = mod.icon;
                          const active = exclusionModule === mod.id;
                          return (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => {
                                setExclusionModule(mod.id);
                                setSelectedExclusion(null);
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                                active
                                  ? 'bg-white/[0.12] text-white'
                                  : 'text-zinc-300 hover:bg-white/[0.04]'
                              }`}
                            >
                              <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${mod.badge}`}>
                                <Icon className="h-3.5 w-3.5" />
                              </div>
                              <span className="truncate font-medium">{mod.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Liste d'éléments ignorés à droite */}
                      <div className="flex flex-col justify-between rounded-xl border border-white/[0.1] bg-[#0B0D12]/80 p-3 md:col-span-8">
                        <div>
                          <p className="mb-2 text-[11px] font-medium text-zinc-300">
                            Fichiers et applications à ignorer :
                          </p>
                          <div className="max-h-44 min-h-[140px] divide-y divide-white/[0.06] overflow-y-auto rounded-lg border border-white/[0.08] bg-[#13161F]/60">
                            {activeExclusions.length === 0 ? (
                              <p className="px-3 py-10 text-center text-zinc-500">
                                Aucun élément exclu pour ce module.
                              </p>
                            ) : (
                              activeExclusions.map((item) => (
                                <button
                                  key={item}
                                  type="button"
                                  onClick={() => setSelectedExclusion(item)}
                                  className={`flex w-full px-3 py-2 text-left transition ${
                                    selectedExclusion === item
                                      ? 'bg-[#EAB308]/20 text-white'
                                      : 'hover:bg-white/[0.04]'
                                  }`}
                                >
                                  <span className="truncate">{item}</span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={addExclusionFolder}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.06] px-2.5 py-1 text-zinc-200 hover:bg-white/[0.1]"
                            title="Ajouter un dossier"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedExclusion) {
                                setExclusionsByModule((prev) => ({
                                  ...prev,
                                  [exclusionModule]: (prev[exclusionModule] ?? []).filter(
                                    (x) => x !== selectedExclusion
                                  ),
                                }));
                                setSelectedExclusion(null);
                              }
                            }}
                            disabled={!selectedExclusion}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.06] px-2.5 py-1 text-zinc-300 hover:bg-white/[0.1] disabled:opacity-40"
                            title="Retirer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <p className="flex items-center gap-2 text-[11px] text-amber-400">
                      <FileWarning className="h-3.5 w-3.5 shrink-0" />
                      <span>Lancez une analyse pour que les modifications soient prises en compte.</span>
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
