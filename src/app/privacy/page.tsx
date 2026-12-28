import Link from 'next/link';

export const metadata = {
  title: 'Politique de confidentialité — Takkit par Tonss Production',
  description: 'Politique de confidentialité et protection des données personnelles de Takkit.',
};

export default function PrivacyPage() {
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
          <h1 className="text-3xl font-bold text-white">Politique de confidentialité (Privacy Policy)</h1>
          <p className="text-xs text-zinc-400">Dernière mise à jour : 28 décembre 2026 — Éditeur : Tonss Production</p>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">1. Données collectées</h2>
            <p>
              Takkit fonctionne sans publicité ni télémétrie intrusive. Lors de l’inscription à un abonnement payant, seules votre adresse e-mail, votre empreinte de mot de passe chiffrée et les informations liées à votre formule d’abonnement sont enregistrées.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">2. Analyse des fichiers & confidentialité</h2>
            <p>
              Les fichiers analysés et mis en quarantaine restent localement sur votre appareil. Seules les signatures de menaces connues sont vérifiées auprès de nos serveurs de protection.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">3. Paiements</h2>
            <p>
              Les paiements par carte bancaire sont traités directement et de manière sécurisée par Paddle. Tonss Production ne stocke jamais vos numéros de carte bancaire.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
            <h2 className="text-base font-semibold text-white">4. Vos droits</h2>
            <p>
              Vous pouvez demander l’accès, la modification ou la suppression de votre compte et de vos données à tout moment via support@tonssproduction.com.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
