import Link from 'next/link';

export const metadata = {
  title: 'Conditions d’utilisation — Takkit par Tonss Production',
  description: 'Conditions générales d’utilisation de Takkit Antivirus et des services Tonss Production.',
};

export default function TermsPage() {
  return (
    <div className="glass-canvas min-h-screen px-6 py-16 text-[#F8FAFC]">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex items-center justify-between">
          <Link href="/takkit" className="text-xs font-semibold text-zinc-400 hover:text-white">
            ← Retour à Takkit
          </Link>
          <span className="font-mono text-xs text-zinc-500">tonssprotect.tonssproduction.com</span>
        </div>

        <div className="glass-panel space-y-6 rounded-2xl p-8">
          <h1 className="text-3xl font-bold text-white">Conditions d’utilisation (Terms of Service)</h1>
          <p className="text-xs text-zinc-400">Dernière mise à jour : 28 décembre 2026 — Éditeur : Tonss Production</p>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">1. Objet du service</h2>
            <p>
              Takkit Antivirus est une suite de protection système et de sécurité informatique éditée par Tonss Production pour macOS, Windows et Android.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">2. Essai gratuit & Abonnements</h2>
            <p>
              L’essai gratuit de 7 jours est accessible sans création de compte pour 1 terminal. Les abonnements payants (Mensuel : 1 ordinateur + 1 portable ; Annuel : 2 ordinateurs + 1 portable) nécessitent la création d’un compte Takkit et sont facturés via notre partenaire de paiement agréé Paddle.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">3. Résiliation</h2>
            <p>
              Vous pouvez annuler votre abonnement à tout moment avant la date de renouvellement. À l’expiration de l’essai ou de l’abonnement, les fonctions avancées sont automatiquement restreintes.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">4. Contact</h2>
            <p>
              Pour toute question relative aux présentes conditions : support@tonssproduction.com.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
