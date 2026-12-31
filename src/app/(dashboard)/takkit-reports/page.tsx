'use client';

import { useEffect, useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { FileText, RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';

interface TakkitReport {
  id: string;
  device_id: string;
  email: string | null;
  platform: string;
  scan_mode: string;
  target: string;
  scanned_count: number;
  threats_count: number;
  findings: Array<{ name: string; path?: string; threat_name: string; risk?: string }>;
  created_at: string;
}

export default function TakkitReportsPage() {
  const [reports, setReports] = useState<TakkitReport[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadReports() {
    setLoading(true);
    try {
      const res = await fetch('/api/takkit/reports');
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, []);

  async function deleteReport(id: string) {
    await fetch(`/api/takkit/reports?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    setReports((prev) => prev.filter((r) => r.id !== id));
  }

  async function clearAllReports() {
    await fetch('/api/takkit/reports?all=1', { method: 'DELETE' });
    setReports([]);
  }

  const totalScanned = reports.reduce((acc, r) => acc + (r.scanned_count || 0), 0);
  const totalThreats = reports.reduce((acc, r) => acc + (r.threats_count || 0), 0);

  return (
    <div className="glass-canvas flex min-h-screen text-[#F8FAFC]">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white">
                <FileText className="h-6 w-6 text-[#EAB308]" />
                Rapports Takkit Antivirus
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Tous les rapports d’analyse envoyés par Takkit (macOS, Windows et Android) en temps réel.
              </p>
            </div>
            <div className="flex gap-2">
              {reports.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllReports}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Tout effacer
                </button>
              )}
              <button
                type="button"
                onClick={loadReports}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.1]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-zinc-400">Rapports reçus</p>
              <p className="mt-1.5 text-2xl font-bold text-white">{reports.length}</p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-zinc-400">Total fichiers analysés</p>
              <p className="mt-1.5 text-2xl font-bold text-white">{totalScanned}</p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-zinc-400">Menaces détectées</p>
              <p className="mt-1.5 text-2xl font-bold text-[#EF4444]">{totalThreats}</p>
            </div>
          </div>

          <div className="glass-panel overflow-hidden rounded-2xl">
            {loading ? (
              <p className="p-8 text-center text-sm text-zinc-400">
                Chargement des rapports Takkit...
              </p>
            ) : reports.length === 0 ? (
              <p className="p-8 text-center text-sm text-zinc-400">
                Aucun rapport d’analyse reçu pour le moment. Lancez une analyse dans Takkit pour le voir ici.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {reports.map((report) => (
                  <div key={report.id} className="space-y-2 p-5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {report.threats_count > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
                            <ShieldAlert className="h-3 w-3" /> {report.threats_count} menace(s)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                            <ShieldCheck className="h-3 w-3" /> Sain
                          </span>
                        )}
                        <span className="font-semibold text-white">
                          {report.platform} · Analyse {report.scan_mode}
                        </span>
                        <span className="text-zinc-400">
                          {report.email ?? report.device_id}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-zinc-500">
                          {new Date(report.created_at).toLocaleString('fr-FR')}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteReport(report.id)}
                          className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-400 hover:border-red-500/40 hover:text-red-400"
                        >
                          Supprimer
                        </button>
                      </div>
                    </div>
                    <p className="text-zinc-400">
                      Cible : <span className="text-zinc-200">{report.target}</span> ·{' '}
                      <span className="text-zinc-200">{report.scanned_count}</span> fichier(s) analysé(s)
                    </p>
                    {Array.isArray(report.findings) && report.findings.length > 0 && (
                      <div className="mt-2 space-y-1 rounded-xl border border-red-500/25 bg-red-500/5 p-3">
                        {report.findings.map((f, idx) => (
                          <p key={idx} className="text-[11px] text-red-300">
                            • <strong>{f.threat_name}</strong> — {f.name}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
