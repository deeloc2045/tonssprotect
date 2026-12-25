import { AlertOctagon, ShieldBan, CheckCircle2, Info } from 'lucide-react';

export interface LogEntry {
  id: string;
  type: 'alert' | 'ban' | 'scan';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  title: string;
  detail: string;
  timestamp: string;
}

function getBadge(entry: LogEntry) {
  if (entry.type === 'ban') {
    return {
      icon: ShieldBan,
      classes: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
      label: 'IP BANNIE',
    };
  }
  if (entry.type === 'scan') {
    return {
      icon: CheckCircle2,
      classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
      label: 'AUDIT',
    };
  }
  if (entry.severity === 'critical' || entry.severity === 'high') {
    return {
      icon: AlertOctagon,
      classes: 'border-red-500/40 bg-red-500/10 text-red-400',
      label: entry.severity === 'critical' ? 'CRITIQUE' : 'ÉLEVÉE',
    };
  }
  return {
    icon: Info,
    classes: 'border-zinc-700 bg-zinc-800/60 text-zinc-300',
    label: 'INFO',
  };
}

export function SecurityLogs({ logs }: { logs: LogEntry[] }) {
  return (
    <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">
            Journal d’événements récent
          </h2>
          <p className="text-xs text-zinc-500">
            Flux temps réel : alertes de sécurité, bannissements Fail2Ban et audits
          </p>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-400">
          LIVE SOC
        </span>
      </div>

      {logs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#232834] p-8 text-center text-xs text-zinc-500">
          Aucun événement enregistré pour le moment. Lancez un premier audit ou connectez un agent VPS.
        </div>
      ) : (
        <div className="divide-y divide-[#1c202b]">
          {logs.map((log) => {
            const badge = getBadge(log);
            const Icon = badge.icon;
            return (
              <div
                key={log.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${badge.classes}`}
                  >
                    <Icon className="h-3 w-3" />
                    {badge.label}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-zinc-100">{log.title}</p>
                    <p className="text-xs text-zinc-500">{log.detail}</p>
                  </div>
                </div>
                <time className="shrink-0 font-mono text-[11px] text-zinc-500">
                  {new Date(log.timestamp).toLocaleString('fr-FR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
