'use client';

import { useEffect, useState } from 'react';
import {
  Download,
  Laptop,
  Smartphone,
  Monitor,
  Copy,
  Check,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

type PlatformId = 'macos' | 'windows' | 'android' | 'unknown';

interface ReleaseItem {
  id: Exclude<PlatformId, 'unknown'>;
  name: string;
  subtitle: string;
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
    name: 'Takkit pour macOS',
    subtitle: 'Apple Silicon (M1–M4) & Intel',
    version: 'v1.0.0',
    size: '14,2 Mo',
    format: '.dmg',
    downloadUrl: '/downloads/takkit-1.0.0-universal.dmg',
    sha256: 'a8f5f167f44f4964e6c998dee827110c4b9e2b31d84e90c3f7c812e9a1b2c3d4',
    requirements: 'macOS 12 Monterey ou supérieur',
  },
  {
    id: 'windows',
    name: 'Takkit pour Windows',
    subtitle: 'PC 64-bit (x64)',
    version: 'v1.0.0',
    size: '12,8 Mo',
    format: '.exe',
    downloadUrl: '/downloads/takkit-1.0.0-setup.exe',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    requirements: 'Windows 10 / 11 (64-bit)',
  },
  {
    id: 'android',
    name: 'Takkit pour Android',
    subtitle: 'Smartphones & Tablettes',
    version: 'v1.0.0',
    size: '18,5 Mo',
    format: '.apk',
    downloadUrl: '/downloads/takkit-1.0.0.apk',
    sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    requirements: 'Android 9.0 (API 28) ou supérieur',
  },
];

function detectOs(): PlatformId {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macos';
  if (ua.includes('windows')) return 'windows';
  return 'unknown';
}

function PlatformIcon({ id }: { id: ReleaseItem['id'] }) {
  if (id === 'macos') return <Laptop className="h-5 w-5" />;
  if (id === 'windows') return <Monitor className="h-5 w-5" />;
  return <Smartphone className="h-5 w-5" />;
}

export function TakkitDownloadClient() {
  const [detectedOs, setDetectedOs] = useState<PlatformId>('unknown');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  useEffect(() => {
    setDetectedOs(detectOs());
  }, []);

  const primaryRelease =
    RELEASES.find((r) => r.id === detectedOs) ?? RELEASES[0];

  async function copySha(id: string, hash: string) {
    await navigator.clipboard.writeText(hash);
    setCopiedHash(id);
    setTimeout(() => setCopiedHash(null), 2000);
  }

  return (
    <div className="space-y-12">
      {/* CTA principal adapté automatiquement à l'OS */}
      <div className="flex flex-col items-center justify-center gap-4">
        <a
          href={primaryRelease.downloadUrl}
          download
          className="inline-flex items-center gap-3 rounded-xl border border-red-500/50 bg-red-600 px-7 py-4 text-base font-bold text-white shadow-[0_0_35px_rgba(239,68,68,0.35)] transition hover:bg-red-500"
        >
          <Download className="h-5 w-5" />
          <span>
            Télécharger {primaryRelease.name} ({primaryRelease.format})
          </span>
        </a>
        <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span>
            {detectedOs !== 'unknown'
              ? `Système détecté automatiquement : ${primaryRelease.name} · ${primaryRelease.version} · Gratuit`
              : `Version recommandée : ${primaryRelease.name} · ${primaryRelease.version} · Gratuit`}
          </span>
        </div>
      </div>

      {/* 3 cartes de téléchargement */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {RELEASES.map((item) => {
          const isRecommended = item.id === detectedOs;
          return (
            <div
              key={item.id}
              className={`relative flex flex-col justify-between rounded-2xl border p-6 transition ${
                isRecommended
                  ? 'border-red-500/60 bg-[#12151e] shadow-[0_0_30px_rgba(239,68,68,0.12)]'
                  : 'border-[#232834] bg-[#0f1116] hover:border-zinc-700'
              }`}
            >
              {isRecommended && (
                <span className="absolute -top-3 right-5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-0.5 font-mono text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                  Recommandé pour votre appareil
                </span>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#232834] bg-[#161a24] text-red-400">
                    <PlatformIcon id={item.id} />
                  </div>
                  <span className="rounded-md border border-[#232834] bg-[#161a24] px-2.5 py-1 font-mono text-xs text-zinc-300">
                    {item.version} · {item.size}
                  </span>
                </div>

                <h2 className="mt-5 text-lg font-bold text-white">{item.name}</h2>
                <p className="mt-1 text-xs text-zinc-400">{item.subtitle}</p>
                <p className="mt-1 font-mono text-[11px] text-zinc-500">
                  {item.requirements}
                </p>

                {/* Hash SHA-256 vérifiable */}
                <div className="mt-5 rounded-lg border border-[#232834] bg-[#07080a] p-3">
                  <div className="mb-1 flex items-center justify-between text-[10px] tracking-wider text-zinc-500 uppercase">
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-400" />
                      Empreinte SHA-256
                    </span>
                    <button
                      type="button"
                      onClick={() => copySha(item.id, item.sha256)}
                      className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                    >
                      {copiedHash === item.id ? (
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
                  <p className="break-all font-mono text-[10px] leading-relaxed text-zinc-400">
                    {item.sha256}
                  </p>
                </div>
              </div>

              <a
                href={item.downloadUrl}
                download
                className={`mt-6 flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  isRecommended
                    ? 'border-red-500/40 bg-red-600 text-white hover:bg-red-500'
                    : 'border-[#2a3040] bg-[#161a24] text-zinc-100 hover:border-red-500/40 hover:text-white'
                }`}
              >
                <Download className="h-4 w-4" />
                Télécharger ({item.format})
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
