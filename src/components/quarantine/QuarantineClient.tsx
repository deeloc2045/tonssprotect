'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ShieldBan, FileWarning, CheckCircle2, Radar, Plus, Loader2 } from 'lucide-react';
import type { BannedIp, SecurityAlert } from '@/types/database';

interface QuarantineClientProps {
  initialBannedIps: BannedIp[];
  initialAlerts: SecurityAlert[];
}

export function QuarantineClient({
  initialBannedIps,
  initialAlerts,
}: QuarantineClientProps) {
  const [bannedIps, setBannedIps] = useState<BannedIp[]>(initialBannedIps);
  const [alerts, setAlerts] = useState<SecurityAlert[]>(initialAlerts);
  const [manualIp, setManualIp] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleUnban(id: string) {
    setBusyId(id);
    try {
      const res = await fetch('/api/quarantine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unban', id }),
      });
      if (res.ok) {
        setBannedIps((prev) =>
          prev.map((ip) => (ip.id === id ? { ...ip, is_active: false } : ip))
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleManualBan(e: React.FormEvent) {
    e.preventDefault();
    if (!manualIp.trim()) return;
    setBusyId('ban-form');
    try {
      const res = await fetch('/api/quarantine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ban',
          ip_address: manualIp.trim(),
          reason: manualReason.trim() || 'Bannissement manuel SOC',
        }),
      });
      const data = await res.json();
      if (res.ok && data.banned_ip) {
        setBannedIps((prev) => [data.banned_ip, ...prev]);
        setManualIp('');
        setManualReason('');
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolveAlert(id: string) {
    setBusyId(id);
    try {
      const res = await fetch('/api/quarantine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve_alert', id }),
      });
      if (res.ok) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: 'resolved' } : a))
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Actions rapides */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#232834] bg-[#0f1116] p-5">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">
            Actions rapides de défense
          </h2>
          <p className="text-xs text-zinc-500">
            Bannissement manuel d’IP ou déclenchement immédiat d’un audit complet
          </p>
        </div>
        <Link
          href="/scanner"
          className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
        >
          <Radar className="h-4 w-4" />
          Lancer une analyse complète
        </Link>
      </div>

      {/* Bannir une IP manuellement */}
      <form
        onSubmit={handleManualBan}
        className="rounded-xl border border-[#232834] bg-[#0f1116] p-5"
      >
        <h3 className="mb-3 text-xs font-semibold tracking-wide text-zinc-400 uppercase">
          Bannir une adresse IP manuellement
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            type="text"
            required
            value={manualIp}
            onChange={(e) => setManualIp(e.target.value)}
            placeholder="ex: 185.220.101.42"
            className="rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2 text-sm text-white placeholder-zinc-600 outline-none focus:border-red-500/60 md:col-span-4"
          />
          <input
            type="text"
            value={manualReason}
            onChange={(e) => setManualReason(e.target.value)}
            placeholder="Motif (ex: Scan agressif /api/login)"
            className="rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2 text-sm text-white placeholder-zinc-600 outline-none focus:border-red-500/60 md:col-span-6"
          />
          <button
            type="submit"
            disabled={busyId === 'ban-form'}
            className="flex items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25 md:col-span-2"
          >
            {busyId === 'ban-form' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Bannir IP
          </button>
        </div>
      </form>

      {/* Fichiers suspects & Alertes en quarantaine */}
      <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-5">
        <div className="mb-4 flex items-center gap-2">
          <FileWarning className="h-4 w-4 text-red-400" />
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">
            Fichiers suspects & Alertes critiques ({alerts.length})
          </h2>
        </div>

        {alerts.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Aucun fichier suspect ou alerte ouverte actuellement.
          </p>
        ) : (
          <div className="divide-y divide-[#1c202b]">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        alert.status === 'quarantined'
                          ? 'bg-red-500/15 text-red-400'
                          : alert.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {alert.status}
                    </span>
                    <p className="text-sm font-semibold text-white">{alert.title}</p>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{alert.description}</p>
                  {alert.file_path && (
                    <p className="mt-1 font-mono text-[11px] text-amber-400">
                      Chemin : {alert.file_path}
                    </p>
                  )}
                </div>

                {alert.status !== 'resolved' && (
                  <button
                    type="button"
                    disabled={busyId === alert.id}
                    onClick={() => handleResolveAlert(alert.id)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Marquer résolu
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Liste des IP bannies */}
      <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldBan className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">
            Adresses IP bannies ({bannedIps.filter((i) => i.is_active).length} actives)
          </h2>
        </div>

        {bannedIps.length === 0 ? (
          <p className="text-xs text-zinc-500">Aucune IP bannie enregistrée.</p>
        ) : (
          <div className="divide-y divide-[#1c202b]">
            {bannedIps.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-white">
                      {item.ip_address}
                    </span>
                    <span className="rounded border border-[#232834] bg-[#141720] px-2 py-0.5 font-mono text-[10px] text-zinc-400 uppercase">
                      {item.source}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        item.is_active ? 'text-red-400' : 'text-zinc-500'
                      }`}
                    >
                      {item.is_active ? 'Bloquée' : 'Débloquée'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{item.reason}</p>
                </div>

                {item.is_active && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleUnban(item.id)}
                    className="shrink-0 rounded-lg border border-[#2a3040] bg-[#181c26] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-50"
                  >
                    Débloquer l’IP
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
