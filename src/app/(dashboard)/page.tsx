import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Radar, Server, ArrowUpRight } from 'lucide-react';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { Sidebar } from '@/components/layout/Sidebar';
import { KpiCards } from '@/components/dashboard/KpiCards';
import { ThreatChart, type ThreatPoint } from '@/components/dashboard/ThreatChart';
import { SecurityLogs, type LogEntry } from '@/components/dashboard/SecurityLogs';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const now = new Date();
  const yesterdayIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const sevenDaysAgoIso = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  // Requêtes parallèles vers TonssBase
  const [
    assetsRes,
    banned24hRes,
    criticalAlertsRes,
    recentAlertsRes,
    recentBansRes,
    recentScansRes,
    agentsRes,
  ] = await Promise.all([
    supabase.from('assets').select('id, name, url, last_score, last_grade, status'),
    supabase
      .from('banned_ips')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', yesterdayIso),
    supabase
      .from('security_alerts')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'open')
      .eq('severity', 'critical'),
    supabase
      .from('security_alerts')
      .select('id, severity, title, description, created_at')
      .gte('created_at', sevenDaysAgoIso)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('banned_ips')
      .select('id, ip_address, reason, source, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('scans')
      .select('id, score, grade, created_at, assets(hostname)')
      .gte('created_at', sevenDaysAgoIso)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('server_agents')
      .select('id, hostname, status, cpu_usage, ram_usage, fail2ban_banned_count, clamav_status')
      .limit(5),
  ]);

  const assets = assetsRes.data ?? [];
  const scoredAssets = assets.filter((a) => typeof a.last_score === 'number');
  const globalScore =
    scoredAssets.length > 0
      ? Math.round(
          scoredAssets.reduce((acc, a) => acc + (a.last_score ?? 0), 0) /
            scoredAssets.length
        )
      : 100;

  // Agrégation sur 7 jours pour le graphique
  const chartMap = new Map<string, ThreatPoint>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    chartMap.set(key, { date: key, threats: 0, scans: 0 });
  }

  for (const alert of recentAlertsRes.data ?? []) {
    const key = new Date(alert.created_at).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
    });
    const entry = chartMap.get(key);
    if (entry) entry.threats += 1;
  }

  for (const scan of recentScansRes.data ?? []) {
    const key = new Date(scan.created_at).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
    });
    const entry = chartMap.get(key);
    if (entry) entry.scans += 1;
  }

  // Fusion du journal d'événements récent
  const logs: LogEntry[] = [
    ...(recentAlertsRes.data ?? []).slice(0, 5).map((a) => ({
      id: `alert-${a.id}`,
      type: 'alert' as const,
      severity: a.severity as LogEntry['severity'],
      title: a.title,
      detail: a.description,
      timestamp: a.created_at,
    })),
    ...(recentBansRes.data ?? []).slice(0, 5).map((b) => ({
      id: `ban-${b.id}`,
      type: 'ban' as const,
      severity: 'medium' as const,
      title: `IP bloquée : ${b.ip_address}`,
      detail: `${b.reason} (Source : ${b.source})`,
      timestamp: b.created_at,
    })),
    ...(recentScansRes.data ?? []).slice(0, 5).map((s) => {
      const assetRel = Array.isArray(s.assets) ? s.assets[0] : s.assets;
      const host = assetRel?.hostname ?? 'Actif';
      return {
        id: `scan-${s.id}`,
        type: 'scan' as const,
        severity: 'info' as const,
        title: `Audit terminé sur ${host}`,
        detail: `Score obtenu : ${s.score}/100 (Note ${s.grade})`,
        timestamp: s.created_at,
      };
    }),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  const agents = agentsRes.data ?? [];

  return (
    <div className="flex min-h-screen bg-[#07080a] text-zinc-100 soc-grid-bg">
      <Sidebar />

      <main className="flex-1 overflow-y-auto px-6 py-7 lg:px-10">
        {/* Barre supérieure */}
        <header className="mb-8 flex flex-col gap-4 border-b border-[#232834] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-xs tracking-widest text-red-400 uppercase">
              Centre Opérationnel de Sécurité
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              Vue d’ensemble TonssProtect
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(239,68,68,0.25)] transition hover:bg-red-500"
            >
              <Radar className="h-4 w-4" />
              Lancer un audit
            </Link>
          </div>
        </header>

        {/* Cartes KPI */}
        <section className="mb-6">
          <KpiCards
            globalScore={globalScore}
            monitoredAssets={assets.length}
            blockedThreats24h={banned24hRes.count ?? 0}
            criticalAlerts={criticalAlertsRes.count ?? 0}
          />
        </section>

        {/* Graphique + État rapide des VPS */}
        <section className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <ThreatChart data={Array.from(chartMap.values())} />
          </div>

          <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-white uppercase">
                Agents VPS connectés
              </h2>
              <Link
                href="/agents"
                className="inline-flex items-center gap-1 text-xs text-amber-400 hover:underline"
              >
                Voir tout
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {agents.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-[#232834] p-4 text-center text-xs text-zinc-500">
                <Server className="mb-2 h-5 w-5 text-zinc-600" />
                Aucun agent VPS enregistré. Déployez l’agent Docker sur votre VPS Ubuntu.
              </div>
            ) : (
              <div className="space-y-3">
                {agents.map((agent) => (
                  <div
                    key={agent.id}
                    className="rounded-lg border border-[#232834] bg-[#141720] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-white">
                        {agent.hostname}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          agent.status === 'online'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {agent.status === 'online' ? 'En ligne' : 'Hors ligne'}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] text-zinc-400">
                      <span>CPU: {agent.cpu_usage}%</span>
                      <span>RAM: {agent.ram_usage}%</span>
                      <span>F2B: {agent.fail2ban_banned_count} IP</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Journal d'événements récent */}
        <section>
          <SecurityLogs logs={logs} />
        </section>
      </main>
    </div>
  );
}
