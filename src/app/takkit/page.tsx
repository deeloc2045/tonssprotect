import Link from 'next/link';
import { ShieldAlert, Bug, Lock, GlobeLock, ArrowRight } from 'lucide-react';
import { TakkitDownloadClient } from '@/components/takkit/TakkitDownloadClient';

export const metadata = {
  title: 'Takkit Antivirus — Protection gratuite par Tonss Production',
  description:
    'Téléchargez gratuitement Takkit sur macOS, Windows et Android. Scan antivirus, quarantaine locale et protection anti-phishing connectée à TonssProtect.',
};

const FEATURES = [
  {
    icon: Bug,
    title: 'Scan Antivirus & Malwares',
    description:
      'Analyse rapide de vos dossiers, téléchargements et applications par empreinte SHA-256 et détection de signatures suspectes (webshells, trojans, adwares).',
  },
  {
    icon: Lock,
    title: 'Mise en Quarantaine Locale',
    description:
      'Tout fichier identifié comme dangereux est immédiatement isolé hors de votre système avec suppression des droits d’exécution, sans fuite de données.',
  },
  {
    icon: GlobeLock,
    title: 'Protection Anti-Phishing TonssProtect',
    description:
      'Vérification en temps réel des signatures et menaces connues via l’API sécurisée de notre centre SOC TonssProtect.',
  },
];

export default function TakkitPage() {
  return (
    <div className="min-h-screen bg-[#07080a] text-zinc-100 soc-grid-bg">
      {/* Barre de navigation publique */}
      <header className="border-b border-[#232834] bg-[#0b0d12]/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/10 text-red-500">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-wider text-white uppercase">
                Takkit
              </span>
              <span className="ml-2 font-mono text-[11px] text-amber-400">
                par TonssProtect
              </span>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#141720] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-500/40 hover:text-white"
          >
            Espace SOC Admin
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        {/* Hero */}
        <section className="mb-14 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3.5 py-1 font-mono text-xs font-semibold tracking-wider text-red-400 uppercase">
            Antivirus Grand Public · 100% Gratuit
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            Protégez vos appareils avec{' '}
            <span className="text-red-500">Takkit</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-zinc-400">
            Un antivirus léger, sans publicité ni télémétrie invasive, conçu par
            Tonss Production et propulsé par la base de renseignement sur les
            menaces <strong className="text-zinc-200">TonssProtect</strong>.
          </p>
        </section>

        {/* Détection OS + 3 cartes de téléchargement */}
        <section className="mb-20">
          <TakkitDownloadClient />
        </section>

        {/* Fonctionnalités */}
        <section>
          <div className="mb-8 text-center">
            <p className="font-mono text-xs tracking-widest text-amber-400 uppercase">
              Architecture de défense
            </p>
            <h2 className="mt-1 text-2xl font-bold text-white">
              Sécurité essentielle, zéro compromis
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-[#232834] bg-[#0f1116] p-6"
                >
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-white">{feat.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#232834] py-8 text-center font-mono text-xs text-zinc-500">
        © {new Date().getFullYear()} Tonss Production · Takkit Antivirus · Connecté à{' '}
        <span className="text-zinc-300">tonssprotect.tonssproduction.com</span>
      </footer>
    </div>
  );
}
