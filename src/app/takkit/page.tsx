import Link from 'next/link';
import {
  ShieldAlert,
  ShieldCheck,
  Radar,
  Lock,
  Flame,
  Telescope,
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
  icons: {
    icon: '/logo-takkit.svg',
    shortcut: '/logo-takkit.svg',
    apple: '/logo-takkit.svg',
  },
};

export default function TakkitPage() {
  return (
    <div className="soc-grid-bg min-h-screen text-[#F8FAFC] selection:bg-[#E11D48]/30 selection:text-white">
      {/* Halo ambiant discret */}
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(225,29,72,0.14),transparent_65%)]" />

      {/* Navigation vitrine */}
      <header className="glass-elevated sticky top-0 z-30 border-b border-white/[0.08]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/takkit" className="flex items-center gap-3">
            <img
              src="/logo-takkit.svg"
              alt="Logo Takkit Antivirus"
              className="h-9 w-9 shrink-0 object-contain"
            />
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

          <a
            href="#telechargement"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#BE123C]"
          >
            Télécharger
          </a>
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
                  <div className="mb-2.5 flex items-center gap-2">
                    <img
                      src="/logo-takkit.svg"
                      alt="Logo Takkit Antivirus"
                      className="h-6 w-6 shrink-0 object-contain"
                    />
                    <span className="font-bold text-white">Takkit</span>
                  </div>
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
                    Protection en ligne active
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
                Analyse rapide & ciblée
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Vérifiez en quelques secondes vos dossiers importants (Téléchargements,
                Bureau, Documents) ou choisissez un fichier précis à contrôler.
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
                desc: 'Détecte et bloque les virus et fichiers suspects.',
              },
              {
                icon: Lock,
                color: 'text-[#10B981]',
                title: 'Quarantaine locale',
                desc: 'Isole les menaces sur votre appareil en toute sécurité.',
              },
              {
                icon: EyeOff,
                color: 'text-sky-400',
                title: 'Confidentialité',
                desc: 'Nettoie les caches, traces et fichiers temporaires.',
              },
              {
                icon: SlidersHorizontal,
                color: 'text-purple-400',
                title: 'Optimisation',
                desc: 'Allège le démarrage et ferme les tâches inutiles.',
              },
              {
                icon: Wrench,
                color: 'text-fuchsia-400',
                title: 'Entretien (8 tâches)',
                desc: 'Répare les lenteurs et maintient votre système fluide.',
              },
              {
                icon: Trash,
                color: 'text-emerald-400',
                title: 'Corbeilles système',
                desc: 'Libère de l’espace en vidant toutes les corbeilles.',
              },
              {
                icon: PackageX,
                color: 'text-amber-400',
                title: 'Désinstallateur',
                desc: 'Supprime proprement les applications inutiles.',
              },
              {
                icon: Telescope,
                color: 'text-violet-400',
                title: 'Télescope Système',
                desc: 'Surveille l’activité de votre appareil en direct.',
              },
              {
                icon: Flame,
                color: 'text-rose-400',
                title: 'Destructeur sécurisé',
                desc: 'Efface vos fichiers sensibles de façon irréversible.',
              },
              {
                icon: Smartphone,
                color: 'text-cyan-400',
                title: 'Protection Android',
                desc: 'Vérifie vos applications et fichiers téléchargés.',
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
              <strong>Mises à jour automatiques :</strong> Protection toujours à jour
              grâce à TonssProtect.
            </span>
            <span className="font-mono text-zinc-500">macOS · Windows · Android</span>
          </div>
        </section>

        {/* FORMULES & ABONNEMENTS */}
        <section id="abonnements" className="pb-24">
          <div className="mb-10 text-center">
            <p className="font-mono text-xs uppercase tracking-widest text-amber-400">
              Accès & Abonnement Takkit
            </p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-white">
              Commencez avec 7 jours gratuits.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-400">
              Un seul accès pour protéger votre Mac, votre PC Windows et votre appareil Android.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="glass-panel rounded-2xl p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#10B981]">
                Découverte
              </p>
              <h3 className="mt-2 text-xl font-bold text-white">7 jours gratuits</h3>
              <p className="mt-2 text-3xl font-extrabold text-white">
                0 € <span className="text-xs font-normal text-zinc-400">/ 7 jours</span>
              </p>
              <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                Accès complet à toutes les protections : analyse en temps réel, pare-feu strict, quarantaine et entretien.
              </p>
              <a
                href="#telechargement"
                className="mt-6 block rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-center text-xs font-semibold text-white transition hover:bg-white/[0.12]"
              >
                Démarrer l’essai gratuit
              </a>
            </div>

            <div className="glass-panel rounded-2xl p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                Souplesse
              </p>
              <h3 className="mt-2 text-xl font-bold text-white">Abonnement Mensuel</h3>
              <p className="mt-2 text-3xl font-extrabold text-white">
                4,99 € <span className="text-xs font-normal text-zinc-400">/ mois</span>
              </p>
              <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                Protection continue sans engagement, mises à jour automatiques et pare-feu anti-pistage inclus.
              </p>
              <a
                href="#telechargement"
                className="mt-6 block rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-center text-xs font-semibold text-white transition hover:bg-white/[0.12]"
              >
                Choisir Mensuel
              </a>
            </div>

            <div className="glass-elevated relative rounded-2xl border border-[#E11D48]/50 p-6 shadow-[0_0_32px_rgba(225,29,72,0.18)]">
              <span className="absolute -top-3 right-5 rounded-full bg-[#E11D48] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Économisez 33 %
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Recommandé
              </p>
              <h3 className="mt-2 text-xl font-bold text-white">Abonnement Annuel</h3>
              <p className="mt-2 text-3xl font-extrabold text-white">
                39,99 € <span className="text-xs font-normal text-zinc-400">/ an</span>
              </p>
              <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                Protection intégrale toute l’année sur macOS, Windows et Android avec support prioritaire.
              </p>
              <a
                href="#telechargement"
                className="mt-6 block rounded-xl bg-[#E11D48] py-2.5 text-center text-xs font-semibold text-white transition hover:bg-[#BE123C]"
              >
                Choisir Annuel
              </a>
            </div>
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
