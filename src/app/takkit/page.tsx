import Link from 'next/link';
import {
  ShieldAlert,
  ShieldCheck,
  Radar,
  Lock,
  Flame,
  Telescope,
  ArrowUpRight,
  Cpu,
  Bug,
  EyeOff,
  SlidersHorizontal,
  Wrench,
  Trash,
  PackageX,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import {
  TakkitDownloadClient,
  TakkitHeroCta,
} from '@/components/takkit/TakkitDownloadClient';

export const metadata = {
  title: 'Takkit — Antivirus & Protection Système par Tonss Production',
  description:
    'Protégez votre Mac, PC Windows et smartphone Android gratuitement avec Takkit. Moteur natif rapide, quarantaine locale, destructeur sécurisé et signatures TonssProtect.',
};

export default function TakkitPage() {
  return (
    <div className="min-h-screen bg-[#07080C] text-zinc-100 selection:bg-[#E11D48]/30 selection:text-white">
      {/* Halo ambiant discret */}
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(225,29,72,0.14),transparent_65%)]" />

      {/* Navigation vitrine */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#07080C]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/takkit" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/15 text-[#EF4444]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="text-sm font-bold tracking-wide text-white">
                Takkit
              </span>
              <span className="block text-[11px] text-zinc-400">
                par Tonss Production
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-xs font-medium text-zinc-400 md:flex">
            <a href="#apercu" className="transition hover:text-white">
              Aperçu
            </a>
            <a href="#telechargement" className="transition hover:text-white">
              Télécharger
            </a>
            <a href="#capacites" className="transition hover:text-white">
              Fonctionnalités
            </a>
          </nav>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#232836] bg-[#11131C] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
          >
            Console SOC
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        {/* HERO ASYMÉTRIQUE + APERÇU RÉEL DE L'APPLICATION */}
        <section
          id="apercu"
          className="grid grid-cols-1 items-center gap-12 py-16 lg:grid-cols-12 lg:py-24"
        >
          <div className="space-y-6 lg:col-span-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#EF4444]">
              Takkit v1.0 · macOS, Windows & Android
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.08]">
              L’antivirus conçu pour protéger, pas pour ralentir.
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-zinc-400">
              Un centre de défense natif sans publicité ni télémétrie intrusive.
              Analysez vos appareils en quelques secondes, isolez les menaces
              localement et vérifiez chaque signature via TonssProtect Cloud.
            </p>

            <TakkitHeroCta />

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                100 % Gratuit
              </span>
              <span>Zéro publicité</span>
              <span>Quarantaine locale chiffrée</span>
            </div>
          </div>

          {/* Maquette réaliste de la fenêtre Takkit Desktop */}
          <div className="relative lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#232836] bg-[#0B0D12] shadow-[0_30px_90px_rgba(0,0,0,0.75)]">
              {/* Barre de titre macOS */}
              <div className="flex items-center justify-between border-b border-[#232836] bg-[#13161F] px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]/80" />
                </div>
                <span className="text-[11px] font-medium text-zinc-400">
                  Takkit Antivirus — TonssProtect
                </span>
                <span className="w-8" />
              </div>

              {/* Corps aperçu */}
              <div className="grid grid-cols-12">
                <div className="col-span-4 border-r border-[#232836] bg-[#13161F]/70 p-3 text-[11px]">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                    <span className="font-semibold text-[#10B981]">Protégé</span>
                  </div>
                  <div className="space-y-1 text-zinc-400">
                    <div className="rounded-md border-l-2 border-[#E11D48] bg-[#E11D48]/10 px-2 py-1.5 font-medium text-white">
                      Tableau de bord
                    </div>
                    <div className="px-2 py-1">Scan rapide</div>
                    <div className="px-2 py-1">Fichiers malveillants</div>
                    <div className="px-2 py-1">Quarantaine</div>
                    <div className="px-2 py-1">Optimisation</div>
                    <div className="px-2 py-1">Télescope</div>
                    <div className="px-2 py-1">Destructeur</div>
                  </div>
                </div>

                <div className="col-span-8 flex flex-col items-center justify-center p-6 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981] shadow-[0_0_24px_rgba(16,185,129,0.2)]">
                    <ShieldCheck className="h-7 w-7" />
                  </div>
                  <p className="text-sm font-bold text-white">
                    Votre appareil est protégé
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Signatures TonssBase synchronisées
                  </p>
                  <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#38BDF8]/60 bg-[#1B2232] text-[10px] font-bold text-white shadow-[0_0_18px_rgba(56,189,248,0.25)]">
                    Analyser
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION TÉLÉCHARGEMENT UNIFIÉE */}
        <section id="telechargement" className="pb-20">
          <TakkitDownloadClient />
        </section>

        {/* BENTO DES CAPACITÉS RÉELLES */}
        <section id="capacites" className="pb-24">
          <div className="mb-10">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              Toutes les fonctions de Takkit
            </p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-white">
              Une suite complète de défense et d’entretien.
            </h2>
          </div>

          {/* 2 cartes phares */}
          <div className="mb-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[#232836] bg-[#11131C] p-6">
              <Radar className="mb-4 h-6 w-6 text-[#EF4444]" />
              <h3 className="text-lg font-bold text-white">
                Analyse rapide & manuelle SHA-256
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Scanne en quelques secondes les zones critiques (Téléchargements,
                Bureau, Documents, agents de démarrage) ou cible un dossier /
                fichier précis avec vérification parallèle sur TonssBase Cloud.
              </p>
            </div>

            <div className="rounded-2xl border border-[#232836] bg-[#11131C] p-6">
              <Cpu className="mb-4 h-6 w-6 text-[#10B981]" />
              <h3 className="text-lg font-bold text-white">
                Widget barre rapide & Tableau de bord
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Surveillez en un clic depuis la barre de menu : état de protection,
                espace disque, mémoire disponible, charge CPU, batterie et réseau,
                avec accès direct aux actions d’urgence.
              </p>
            </div>
          </div>

          {/* Grille des 10 modules spécialisés */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                icon: Bug,
                color: 'text-[#EF4444]',
                title: 'Fichiers malveillants',
                desc: 'Détection EICAR, webshells et signatures connues.',
              },
              {
                icon: Lock,
                color: 'text-[#10B981]',
                title: 'Quarantaine locale',
                desc: 'Isolation sans droits (000), restauration ou suppression.',
              },
              {
                icon: EyeOff,
                color: 'text-sky-400',
                title: 'Confidentialité',
                desc: 'Audit et nettoyage des caches, logs et fichiers temporaires.',
              },
              {
                icon: SlidersHorizontal,
                color: 'text-purple-400',
                title: 'Optimisation',
                desc: 'Contrôle des LaunchAgents et des processus gourmands.',
              },
              {
                icon: Wrench,
                color: 'text-fuchsia-400',
                title: 'Entretien (8 tâches)',
                desc: 'Cache DNS, S.M.A.R.T., Spotlight, LaunchServices, RAM.',
              },
              {
                icon: Trash,
                color: 'text-emerald-400',
                title: 'Corbeilles système',
                desc: 'Analyse de taille et vidage complet sans erreur Finder.',
              },
              {
                icon: PackageX,
                color: 'text-amber-400',
                title: 'Désinstallateur',
                desc: 'Inventaire complet des apps et suppression propre.',
              },
              {
                icon: Telescope,
                color: 'text-violet-400',
                title: 'Télescope Système',
                desc: 'Inspection des ports TCP en écoute et processus actifs.',
              },
              {
                icon: Flame,
                color: 'text-rose-400',
                title: 'Destructeur 3 passes',
                desc: 'Écrasement binaire irréversible de fichiers sensibles.',
              },
              {
                icon: Smartphone,
                color: 'text-cyan-400',
                title: 'Protection Android',
                desc: 'Audit des permissions SMS/Overlay et scan des .apk.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#232836] bg-[#11131C] p-5 transition hover:border-zinc-700"
                >
                  <Icon className={`mb-3 h-5 w-5 ${item.color}`} />
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#232836] bg-[#11131C] px-6 py-4 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-2 text-zinc-200">
              <RefreshCw className="h-4 w-4 text-[#10B981]" />
              <strong>Mises à jour temps réel :</strong> Synchronisation continue des
              signatures SHA-256 avec TonssProtect Cloud.
            </span>
            <span className="font-mono text-zinc-500">macOS · Windows · Android</span>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-zinc-500 sm:flex-row">
          <span>
            © {new Date().getFullYear()} Tonss Production — Takkit Antivirus
          </span>
          <span className="font-mono text-zinc-400">
            tonssprotect.tonssproduction.com
          </span>
        </div>
      </footer>
    </div>
  );
}
