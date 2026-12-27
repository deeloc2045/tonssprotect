'use client';

import { useEffect, useState } from 'react';
import {
  Download,
  Laptop,
  Monitor,
  Smartphone,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';

type PlatformId = 'macos' | 'windows' | 'android';

interface ReleaseItem {
  id: PlatformId;
  label: string;
  name: string;
  tagline: string;
  version: string;
  size: string;
  format: string;
  downloadUrl: string;
  sha256: string;
  requirements: string;
}

const RELEASES: ReleaseItem[] = [
  {
    id: 'macos',
    label: 'macOS',
    name: 'Takkit pour macOS',
    tagline: 'Binaire universel Apple Silicon (M1–M4) & Intel',
    version: 'v1.0.0',
    size: '14,2 Mo',
    format: '.dmg',
    downloadUrl: '/downloads/takkit-1.0.0-universal.dmg',
    sha256: 'a8f5f167f44f4964e6c998dee827110c4b9e2b31d84e90c3f7c812e9a1b2c3d4',
    requirements: 'macOS 12 Monterey ou supérieur',
  },
  {
    id: 'windows',
    label: 'Windows',
    name: 'Takkit pour Windows',
    tagline: 'Installateur natif 64-bit (x64) avec icône barre des tâches',
    version: 'v1.0.0',
    size: '12,8 Mo',
    format: '.exe',
    downloadUrl: '/downloads/takkit-1.0.0-setup.exe',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    requirements: 'Windows 10 / 11 (64-bit)',
  },
  {
    id: 'android',
    label: 'Android',
    name: 'Takkit pour Android',
    tagline: 'Audit des permissions sensibles & scan des fichiers APK',
    version: 'v1.0.0',
    size: '18,5 Mo',
    format: '.apk',
    downloadUrl: '/downloads/takkit-1.0.0.apk',
    sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    requirements: 'Android 9.0 (API 28) ou supérieur',
  },
];

function detectOs(): PlatformId {
  if (typeof navigator === 'undefined') return 'macos';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('windows')) return 'windows';
  return 'macos';
}

function PlatformIcon({ id, className }: { id: PlatformId; className?: string }) {
  if (id === 'macos') return <Laptop className={className} />;
  if (id === 'windows') return <Monitor className={className} />;
  return <Smartphone className={className} />;
}

export function TakkitHeroCta() {
  const [os, setOs] = useState<PlatformId>('macos');

  useEffect(() => {
    setOs(detectOs());
  }, []);

  const current = RELEASES.find((r) => r.id === os) ?? RELEASES[0];

  return (
    <div className="flex flex-wrap items-center gap-3.5">
      <a
        href={current.downloadUrl}
        download
        className="inline-flex items-center gap-2.5 rounded-xl bg-[#E11D48] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_0_32px_rgba(225,29,72,0.38)] transition hover:bg-[#EF4444]"
      >
        <Download className="h-4 w-4" />
        <span>
          Télécharger pour {current.label} ({current.format})
        </span>
      </a>
      <a
        href="#telechargement"
        className="inline-flex items-center gap-2 rounded-xl border border-[#232836] bg-[#13161F] px-5 py-3.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-600 hover:text-white"
      >
        Toutes les plateformes
      </a>
    </div>
  );
}

export function TakkitDownloadClient() {
  const [selected, setSelected] = useState<PlatformId>('macos');
  const [detected, setDetected] = useState<PlatformId>('macos');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const os = detectOs();
    setSelected(os);
    setDetected(os);
  }, []);

  const active = RELEASES.find((r) => r.id === selected) ?? RELEASES[0];

  async function copySha() {
    await navigator.clipboard.writeText(active.sha256);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-3xl border border-[#232836] bg-[#11131C]/90 p-6 sm:p-10">
      {/* Sélecteur segmenté */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#232836] pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
            Téléchargement direct · Gratuit
          </p>
          <h2 className="mt-1 text-2xl font-bold text-white">
            Choisissez votre système
          </h2>
        </div>

        <div className="inline-flex rounded-xl border border-[#232836] bg-[#0B0D12] p-1">
          {RELEASES.map((item) => {
            const isSelected = item.id === selected;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  isSelected
                    ? 'bg-[#E11D48] text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <PlatformIcon id={item.id} className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.id === detected && (
                  <span className="hidden rounded bg-white/15 px-1.5 py-0.5 text-[9px] uppercase sm:inline">
                    Votre OS
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Détail de la version sélectionnée */}
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E11D48]/35 bg-[#E11D48]/10 text-[#EF4444]">
              <PlatformIcon id={active.id} className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-xl font-bold text-white">{active.name}</h3>
                <span className="rounded-full border border-[#232836] bg-[#0B0D12] px-2.5 py-0.5 font-mono text-[11px] text-zinc-300">
                  {active.version}
                </span>
              </div>
              <p className="text-sm text-zinc-400">{active.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2 text-xs text-zinc-400">
            <span>
              Taille : <strong className="text-zinc-200">{active.size}</strong>
            </span>
            <span>
              Format : <strong className="font-mono text-zinc-200">{active.format}</strong>
            </span>
            <span>
              Prérequis : <strong className="text-zinc-200">{active.requirements}</strong>
            </span>
          </div>

          {/* Empreinte SHA-256 */}
          <div className="rounded-xl border border-[#232836] bg-[#0B0D12] p-3.5">
            <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                Vérification d’intégrité SHA-256
              </span>
              <button
                type="button"
                onClick={copySha}
                className="inline-flex items-center gap-1 text-amber-400 hover:underline"
              >
                {copied ? (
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
            <p className="break-all font-mono text-[11px] text-zinc-400">
              {active.sha256}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-stretch justify-center gap-3 lg:col-span-5">
          <a
            href={active.downloadUrl}
            download
            className="flex items-center justify-center gap-2.5 rounded-2xl bg-[#E11D48] px-6 py-4 text-sm font-bold text-white shadow-[0_0_28px_rgba(225,29,72,0.3)] transition hover:bg-[#EF4444]"
          >
            <Download className="h-4 w-4" />
            Télécharger {active.label} ({active.format})
          </a>
          <p className="text-center text-[11px] text-zinc-500">
            Logiciel gratuit · Aucun compte requis · Signé par Tonss Production
          </p>
        </div>
      </div>
    </div>
  );
}
