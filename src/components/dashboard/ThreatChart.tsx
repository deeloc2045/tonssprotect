'use client';

export interface ThreatPoint {
  date: string;
  threats: number;
  scans: number;
}

export function ThreatChart({ data }: { data: ThreatPoint[] }) {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.threats, d.scans])
  );

  return (
    <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">
            Évolution des menaces & audits (7 jours)
          </h2>
          <p className="text-xs text-zinc-500">
            Corrélation entre tentatives bloquées et audits de vulnérabilités
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
            Menaces / Alertes
          </span>
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
            Scans exécutés
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-[#232834] text-xs text-zinc-500">
          Aucune donnée d’activité sur les 7 derniers jours.
        </div>
      ) : (
        <div className="grid h-52 grid-cols-7 items-end gap-3 pt-4">
          {data.map((point) => {
            const threatH = Math.max(6, Math.round((point.threats / maxVal) * 100));
            const scanH = Math.max(6, Math.round((point.scans / maxVal) * 100));

            return (
              <div key={point.date} className="flex h-full flex-col items-center justify-end gap-2">
                <div className="flex h-40 w-full items-end justify-center gap-1.5">
                  <div
                    title={`${point.threats} menace(s)`}
                    style={{ height: `${threatH}%` }}
                    className="w-3.5 rounded-t bg-gradient-to-t from-red-600/80 to-red-400 transition-all"
                  />
                  <div
                    title={`${point.scans} scan(s)`}
                    style={{ height: `${scanH}%` }}
                    className="w-3.5 rounded-t bg-gradient-to-t from-amber-600/80 to-amber-300 transition-all"
                  />
                </div>
                <span className="font-mono text-[11px] text-zinc-500">
                  {point.date}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
