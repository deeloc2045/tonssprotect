import { redirect } from 'next/navigation';
import { Server, Cpu, HardDrive, ShieldBan, Bug, Clock } from 'lucide-react';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { Sidebar } from '@/components/layout/Sidebar';
import type { ServerAgent } from '@/types/database';

export const dynamic = 'force-dynamic';

function isAgentOnline(lastHeartbeat: string | null): boolean {
  if (!lastHeartbeat) return false;
  const diffMs = Date.now() - new Date(lastHeartbeat).getTime();
  // Considéré hors ligne si aucun heartbeat depuis plus de 12 minutes
  return diffMs <= 12 * 60 * 1000;
}

function clamavBadge(status: ServerAgent['clamav_status']) {
  switch (status) {
    case 'clean':
      return { label: 'Sain (Clean)', cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' };
    case 'infected':
      return { label: 'Menace détectée', cls: 'border-red-500/40 bg-red-500/15 text-red-400' };
    case 'scanning':
      return { label: 'Analyse en cours', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-400' };
    default:
      return { label: 'Inconnu / Erreur', cls: 'border-zinc-700 bg-zinc-800 text-zinc-400' };
  }
}

export default async function AgentsPage() {
  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data } = await supabase
    .from('server_agents')
    .select('*')
    .order('last_heartbeat_at', { ascending: false, nullsFirst: false });

  const agents = (data as ServerAgent[]) ?? [];

  return (
    <div className="flex min-h-screen bg-[#07080a] text-zinc-100 soc-grid-bg">
      <Sidebar />
      <main className="flex-1 overflow-y-auto px-6 py-7 lg:px-10">
        <header className="mb-8 border-b border-[#232834] pb-6">
          <p className="font-mono text-xs tracking-widest text-red-400 uppercase">
            Supervision infrastructure
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Agents Serveurs (VPS)
          </h1>
        </header>

        {agents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#232834] bg-[#0f1116] p-12 text-center">
            <Server className="mx-auto mb-3 h-8 w-8 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">
              Aucun serveur VPS enregistré dans TonssBase.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Déployez le dossier <code className="text-amber-400">agent/</code> sur votre VPS Ubuntu et insérez son <code className="text-amber-400">api_key_hash</code> dans la table <code className="text-amber-400">server_agents</code>.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {agents.map((agent) => {
              const online = isAgentOnline(agent.last_heartbeat_at);
              const clam = clamavBadge(agent.clamav_status);

              return (
                <div
                  key={agent.id}
                  className="rounded-xl border border-[#232834] bg-[#0f1116] p-6"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-[#232834] pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            online
                              ? 'bg-emerald-400 shadow-[0_0_10px_#10b981]'
                              : 'bg-red-500'
                          }`}
                        />
                        <h2 className="font-mono text-base font-bold text-white">
                          {agent.hostname}
                        </h2>
                      </div>
                      <p className="mt-1 font-mono text-xs text-zinc-500">
                        {agent.ip_address} · {agent.provider ?? 'VPS'} · {agent.os_info}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                        online
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                          : 'border-red-500/40 bg-red-500/10 text-red-400'
                      }`}
                    >
                      {online ? 'En ligne' : 'Hors ligne'}
                    </span>
                  </div>

                  {/* Barres CPU / RAM / Disque */}
                  <div className="mt-4 grid grid-cols-3 gap-4">
                    {[
                      { label: 'CPU', val: agent.cpu_usage, icon: Cpu },
                      { label: 'RAM', val: agent.ram_usage, icon: Server },
                      { label: 'Disque', val: agent.disk_usage, icon: HardDrive },
                    ].map((metric) => {
                      const Icon = metric.icon;
                      const barColor =
                        metric.val >= 90
                          ? 'bg-red-500'
                          : metric.val >= 70
                            ? 'bg-amber-400'
                            : 'bg-emerald-400';

                      return (
                        <div key={metric.label}>
                          <div className="mb-1 flex items-center justify-between text-xs text-zinc-400">
                            <span className="flex items-center gap-1">
                              <Icon className="h-3 w-3" /> {metric.label}
                            </span>
                            <span className="font-mono text-white">{metric.val}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1c202b]">
                            <div
                              style={{ width: `${Math.min(100, metric.val)}%` }}
                              className={`h-full ${barColor}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Fail2Ban & ClamAV */}
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-lg border border-[#232834] bg-[#141720] px-3.5 py-2.5">
                      <span className="flex items-center gap-2 text-xs text-zinc-400">
                        <ShieldBan className="h-4 w-4 text-amber-400" />
                        Fail2Ban
                      </span>
                      <span className="font-mono text-sm font-bold text-amber-400">
                        {agent.fail2ban_banned_count} IP bloquées
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-[#232834] bg-[#141720] px-3.5 py-2.5">
                      <span className="flex items-center gap-2 text-xs text-zinc-400">
                        <Bug className="h-4 w-4 text-zinc-400" />
                        ClamAV
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${clam.cls}`}
                      >
                        {clam.label}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                    <Clock className="h-3.5 w-3.5" />
                    Dernier heartbeat :{' '}
                    {agent.last_heartbeat_at
                      ? new Date(agent.last_heartbeat_at).toLocaleString('fr-FR')
                      : 'Jamais reçu'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
