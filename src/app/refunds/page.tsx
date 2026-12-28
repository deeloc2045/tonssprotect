import Link from 'next/link';

export const metadata = {
  title: 'Politique de remboursement — Takkit par Tonss Production',
  description: 'Conditions de remboursement et d’annulation pour les abonnements Takkit Antivirus.',
};

export default function RefundsPage() {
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
          <h1 className="text-3xl font-bold text-white">Politique de remboursement (Refund Policy)</h1>
          <p className="text-xs text-zinc-400">Dernière mise à jour : 28 décembre 2026 — Éditeur : Tonss Production</p>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">1. Période d’essai gratuit</h2>
            <p>
              Takkit propose un essai gratuit de 7 jours sans engagement ni compte requis afin de tester l’ensemble des fonctionnalités avant toute souscription.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">2. Remboursements sous 14 jours</h2>
            <p>
              Pour tout abonnement Mensuel ou Annuel souscrit via Paddle, vous bénéficiez d’un droit de remboursement intégral sous 14 jours suivant la date de paiement initial, sans justification requise.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">3. Comment demander un remboursement</h2>
            <p>
              Écrivez-nous à support@tonssproduction.com en indiquant l’adresse e-mail utilisée lors de votre commande ou votre référence de transaction Paddle. Les demandes validées sont remboursées sous 5 à 10 jours ouvrés sur le moyen de paiement d’origine.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
