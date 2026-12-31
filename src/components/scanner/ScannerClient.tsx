'use client';

import { useState } from 'react';
import {
  Radar,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Copy,
  Check,
  Lock,
  Globe,
  Clock,
  Trash2,
} from 'lucide-react';
import type { Asset, ScanRecord } from '@/types/database';

interface ScannerClientProps {
  initialAssets: Asset[];
  initialLatestScan: ScanRecord | null;
}

function gradeBadgeStyle(grade: string | null) {
  switch (grade) {
    case 'A':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400';
    case 'B':
      return 'border-teal-500/40 bg-teal-500/15 text-teal-300';
    case 'C':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-400';
    case 'D':
    case 'E':
      return 'border-orange-500/40 bg-orange-500/15 text-orange-400';
    default:
      return 'border-red-500/40 bg-red-500/15 text-red-400';
  }
}

export function ScannerClient({
  initialAssets,
  initialLatestScan,
}: ScannerClientProps) {
  const [assets, setAssets] = useState<Asset[]>(initialAssets);
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<'web' | 'mobile_api' | 'vps_endpoint'>('web');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<ScanRecord | null>(initialLatestScan);
  const [activeAsset, setActiveAsset] = useState<Asset | null>(
    initialAssets[0] ?? null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function runAudit(targetUrl: string, targetName?: string, targetType?: 'web' | 'mobile_api' | 'vps_endpoint') {
    setScanning(true);
    setError(null);
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          name: targetName || undefined,
          type: targetType || type,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.details ? `${data.error} (${data.details})` : data.error || 'Échec de l’audit.'
        );
        return;
      }

      setActiveAsset(data.asset);
      setActiveScan(data.scan);
      setAssets((prev) => {
        const filtered = prev.filter((a) => a.id !== data.asset.id);
        return [data.asset, ...filtered];
      });
      setUrl('');
      setName('');
    } catch {
      setError('Erreur réseau lors de l’appel à /api/scan.');
    } finally {
      setScanning(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    runAudit(url.trim(), name.trim(), type);
  }

  async function copySnippet(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleDeleteAsset(asset: Asset) {
    if (!window.confirm(`Supprimer ${asset.hostname} et son historique d'audits ?`)) {
      return;
    }
    setDeletingId(asset.id);
    setError(null);
    try {
      const res = await fetch(`/api/scan?id=${encodeURIComponent(asset.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.details ? `${data.error} (${data.details})` : data.error || 'Suppression impossible.');
        return;
      }
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      if (activeAsset?.id === asset.id) {
        setActiveAsset(null);
        setActiveScan(null);
      }
    } catch {
      setError('Erreur réseau lors de la suppression.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Formulaire d'ajout et lancement d'audit */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#232834] bg-[#0f1116] p-5"
      >
        <h2 className="mb-4 text-sm font-semibold tracking-wide text-white uppercase">
          Nouvel audit de site ou API
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            type="text"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="ex: tonssproduction.com, waaxtu-immo.org, cam.tonssproduction.com"
            className="rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-red-500/60 md:col-span-5"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom (optionnel)"
            className="rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#EAB308]/60 md:col-span-3"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'web' | 'mobile_api' | 'vps_endpoint')}
            className="rounded-lg border border-[#232834] bg-[#07080a] px-3 py-2.5 text-sm text-zinc-200 outline-none focus:border-[#EAB308]/60 md:col-span-2"
          >
            <option value="web">Site Web</option>
            <option value="mobile_api">API Mobile</option>
            <option value="vps_endpoint">Endpoint VPS</option>
          </select>
          <button
            type="submit"
            disabled={scanning}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#EAB308]/40 bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-[#0B0D12] transition hover:bg-[#FACC15] disabled:opacity-60 md:col-span-2"
          >
            {scanning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Radar className="h-4 w-4" />
            )}
            {scanning ? 'Audit...' : 'Lancer un audit'}
          </button>
        </div>

        {error && (
          <p className="mt-3 text-xs text-red-400">{error}</p>
        )}
      </form>

      {/* Liste des actifs surveillés */}
      <div className="rounded-xl border border-[#232834] bg-[#0f1116] p-5">
        <h2 className="mb-4 text-sm font-semibold tracking-wide text-white uppercase">
          Actifs surveillés ({assets.length})
        </h2>
        {assets.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Aucun domaine enregistré. Saisissez une URL ci-dessus pour lancer votre premier audit.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {assets.map((asset) => (
              <div
                key={asset.id}
                className="flex items-center justify-between rounded-lg border border-[#232834] bg-[#141720] p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-zinc-400" />
                    <p className="truncate text-sm font-semibold text-white">
                      {asset.hostname}
                    </p>
                  </div>
                  <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                    {asset.url}
                  </p>
                </div>
                <div className="ml-3 flex items-center gap-2">
                  <span
                    className={`rounded-md border px-2.5 py-1 font-mono text-sm font-bold ${gradeBadgeStyle(
                      asset.last_grade
                    )}`}
                  >
                    {asset.last_grade ?? '-'}
                  </span>
                  <button
                    type="button"
                    disabled={scanning || deletingId === asset.id}
                    onClick={() => runAudit(asset.url, asset.name, asset.type)}
                    className="rounded-md border border-[#2a3040] bg-[#1b202c] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-red-500/40 hover:text-white disabled:opacity-50"
                  >
                    Re-scanner
                  </button>
                  <button
                    type="button"
                    title="Supprimer cet actif"
                    disabled={scanning || deletingId === asset.id}
                    onClick={() => handleDeleteAsset(asset)}
                    className="rounded-md border border-[#2a3040] bg-[#1b202c] p-1.5 text-zinc-400 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                  >
                    {deletingId === asset.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rapport détaillé du dernier audit */}
      {activeScan && (
        <div className="space-y-5 rounded-xl border border-[#232834] bg-[#0f1116] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#232834] pb-5">
            <div>
              <p className="font-mono text-xs text-amber-400 uppercase">
                Rapport d’audit détaillé
              </p>
              <h3 className="mt-1 text-lg font-bold text-white">
                {activeAsset?.hostname ?? 'Cible auditée'}
              </h3>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-xs text-zinc-500">Score global</p>
                <p className="font-mono text-2xl font-bold text-white">
                  {activeScan.score}
                  <span className="text-sm text-zinc-500">/100</span>
                </p>
              </div>
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-xl border font-mono text-2xl font-extrabold ${gradeBadgeStyle(
                  activeScan.grade
                )}`}
              >
                {activeScan.grade}
              </div>
            </div>
          </div>

          {/* Métriques SSL & Latence */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-[#232834] bg-[#141720] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Lock className="h-3.5 w-3.5" />
                Certificat SSL/TLS
              </div>
              <p
                className={`mt-2 text-sm font-semibold ${
                  activeScan.ssl_valid ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {activeScan.ssl_valid ? 'Valide' : 'Invalide ou absent'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-500">
                {activeScan.ssl_issuer
                  ? `${activeScan.ssl_issuer} (${activeScan.ssl_days_remaining ?? '?'}j restants)`
                  : 'Aucun émetteur détecté'}
              </p>
            </div>

            <div className="rounded-lg border border-[#232834] bg-[#141720] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Clock className="h-3.5 w-3.5" />
                Latence HTTP
              </div>
              <p className="mt-2 font-mono text-sm font-semibold text-white">
                {activeScan.latency_ms !== null ? `${activeScan.latency_ms} ms` : 'Timeout'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-500">
                Statut HTTP : {activeScan.http_status ?? 'N/A'}
              </p>
            </div>

            <div className="rounded-lg border border-[#232834] bg-[#141720] p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <ShieldAlert className="h-3.5 w-3.5" />
                Ports critiques ouverts
              </div>
              <p className="mt-2 font-mono text-sm font-semibold text-white">
                {activeScan.open_ports.filter((p) => p.open).length} /{' '}
                {activeScan.open_ports.length} sondés
              </p>
              <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                {activeScan.open_ports
                  .filter((p) => p.open)
                  .map((p) => `${p.port}(${p.service})`)
                  .join(', ') || 'Aucun port ouvert'}
              </p>
            </div>
          </div>

          {/* En-têtes HTTP */}
          <div>
            <h4 className="mb-3 text-xs font-semibold tracking-wide text-zinc-400 uppercase">
              En-têtes de sécurité HTTP
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.entries(activeScan.headers_audit).map(([key, h]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg border border-[#232834] bg-[#141720] px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono text-zinc-200">{h.name}</span>
                  {h.present ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" /> OK
                    </span>
                  ) : (
                    <span className="text-red-400">Manquant</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Correctifs concrets Nginx / Traefik */}
          {activeScan.recommendations.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">
                Correctifs recommandés (prêts à copier-coller)
              </h4>
              {activeScan.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-lg border border-amber-500/30 bg-[#141720] p-4"
                >
                  <p className="text-sm font-semibold text-white">{rec.title}</p>
                  <p className="mt-1 text-xs text-zinc-400">{rec.description}</p>

                  {rec.nginxSnippet && (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Configuration Nginx / UFW</span>
                        <button
                          type="button"
                          onClick={() => copySnippet(`${rec.id}-nginx`, rec.nginxSnippet!)}
                          className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                        >
                          {copiedId === `${rec.id}-nginx` ? (
                            <>
                              <Check className="h-3 w-3" /> Copié
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copier
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded border border-[#232834] bg-[#07080a] p-3 font-mono text-[11px] text-zinc-300">
                        {rec.nginxSnippet}
                      </pre>
                    </div>
                  )}

                  {rec.traefikSnippet && (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Configuration Traefik (Coolify)</span>
                        <button
                          type="button"
                          onClick={() => copySnippet(`${rec.id}-traefik`, rec.traefikSnippet!)}
                          className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                        >
                          {copiedId === `${rec.id}-traefik` ? (
                            <>
                              <Check className="h-3 w-3" /> Copié
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copier
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded border border-[#232834] bg-[#07080a] p-3 font-mono text-[11px] text-zinc-300">
                        {rec.traefikSnippet}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
