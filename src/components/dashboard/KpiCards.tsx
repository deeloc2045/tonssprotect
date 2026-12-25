import { ShieldCheck, Globe, ShieldBan, AlertTriangle } from 'lucide-react';

interface KpiCardsProps {
  globalScore: number;
  monitoredAssets: number;
  blockedThreats24h: number;
  criticalAlerts: number;
}

export function KpiCards({
  globalScore,
  monitoredAssets,
  blockedThreats24h,
  criticalAlerts,
}: KpiCardsProps) {
  const scoreColor =
    globalScore >= 80
      ? 'text-emerald-400'
      : globalScore >= 55
        ? 'text-amber-400'
        : 'text-red-500';

  const cards = [
    {
      label: 'Score de sécurité global',
      value: `${globalScore}`,
      suffix: '/ 100',
      subtext: globalScore >= 80 ? 'Posture défensive optimale' : 'Correctifs recommandés',
      icon: ShieldCheck,
      accent: scoreColor,
      border: 'border-[#232834]',
    },
    {
      label: 'Sites & Apps surveillés',
      value: `${monitoredAssets}`,
      suffix: 'actifs',
      subtext: 'Web, API mobiles & VPS',
      icon: Globe,
      accent: 'text-white',
      border: 'border-[#232834]',
    },
    {
      label: 'Menaces bloquées (24h)',
      value: `${blockedThreats24h}`,
      suffix: 'IP',
      subtext: 'Fail2Ban & WAF automatisés',
      icon: ShieldBan,
      accent: 'text-amber-400',
      border: 'border-amber-500/20',
    },
    {
      label: 'Alertes critiques',
      value: `${criticalAlerts}`,
      suffix: 'ouvertes',
      subtext: criticalAlerts > 0 ? 'Intervention requise' : 'Aucune alerte critique',
      icon: AlertTriangle,
      accent: criticalAlerts > 0 ? 'text-red-500' : 'text-emerald-400',
      border: criticalAlerts > 0 ? 'border-red-500/40 bg-red-950/10' : 'border-[#232834]',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`rounded-xl border bg-[#0f1116] p-5 transition hover:border-zinc-700 ${card.border}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium tracking-wide text-zinc-400 uppercase">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className={`font-mono text-3xl font-bold tracking-tight ${card.accent}`}>
                {card.value}
              </span>
              <span className="text-xs font-medium text-zinc-500">{card.suffix}</span>
            </div>
            <p className="mt-2 text-xs text-zinc-500">{card.subtext}</p>
          </div>
        );
      })}
    </div>
  );
}
