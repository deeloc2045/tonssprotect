'use client';

import { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export function TakkitPricingSection() {
  const [email, setEmail] = useState('');
  const [loadingPlan, setLoadingPlan] = useState<'trial_7d' | 'monthly' | 'yearly' | null>(
    null
  );
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('paiement');
    const paidPlan = params.get('plan');
    const paidEmail = params.get('email');
    if (payment === 'succes') {
      setMessage({
        type: 'ok',
        text: `Paiement confirmé pour ${paidEmail ?? 'votre compte'} (${
          paidPlan === 'yearly' ? 'Abonnement Annuel' : 'Abonnement Mensuel'
        }). Ouvrez Takkit pour profiter de votre protection.`,
      });
    } else if (payment === 'annule') {
      setMessage({
        type: 'err',
        text: 'Le paiement par carte a été annulé. Vous pouvez réessayer à tout moment.',
      });
    }
  }, []);

  async function handleStartTrial() {
    if (!email.trim() || !email.includes('@')) {
      setMessage({ type: 'err', text: 'Veuillez saisir votre adresse e-mail.' });
      return;
    }
    setLoadingPlan('trial_7d');
    setMessage(null);
    try {
      const res = await fetch('/api/takkit/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: `web-${email.trim().toLowerCase()}`,
          email: email.trim().toLowerCase(),
          plan: 'trial_7d',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error ?? 'Activation impossible.' });
        return;
      }
      setMessage({
        type: 'ok',
        text: 'Essai gratuit de 7 jours activé ! Téléchargez Takkit et connectez-vous avec votre e-mail.',
      });
    } catch {
      setMessage({ type: 'err', text: 'Erreur réseau lors de l’activation.' });
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handleStripeCheckout(plan: 'monthly' | 'yearly') {
    if (!email.trim() || !email.includes('@')) {
      setMessage({
        type: 'err',
        text: 'Veuillez saisir votre adresse e-mail avant de payer par carte Visa.',
      });
      return;
    }
    setLoadingPlan(plan);
    setMessage(null);
    try {
      const res = await fetch('/api/takkit/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          plan,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        setMessage({
          type: 'err',
          text: data?.error ?? 'Impossible d’ouvrir la page de paiement Stripe.',
        });
        return;
      }
      window.location.href = data.url;
    } catch {
      setMessage({ type: 'err', text: 'Erreur réseau vers Stripe.' });
    } finally {
      setLoadingPlan(null);
    }
  }

  return (
    <section id="abonnements" className="pb-24">
      <div className="mb-8 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-amber-400">
          Accès & Abonnement Takkit
        </p>
        <h2 className="mt-1 text-3xl font-bold tracking-tight text-white">
          Commencez avec 7 jours gratuits.
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-400">
          Paiement sécurisé par carte Visa / Mastercard via Stripe. Un seul accès pour macOS, Windows et Android.
        </p>

        <div className="mx-auto mt-6 max-w-md">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Votre adresse e-mail pour activer Takkit..."
            className="w-full rounded-xl border border-white/[0.12] bg-[#0B0D12] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#E11D48]"
          />
        </div>

        {message && (
          <div
            className={`mx-auto mt-4 flex max-w-xl items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs ${
              message.type === 'ok'
                ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                : 'border-red-500/35 bg-red-500/10 text-red-300'
            }`}
          >
            {message.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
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
          </div>
          <button
            type="button"
            disabled={loadingPlan !== null}
            onClick={handleStartTrial}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12] disabled:opacity-50"
          >
            {loadingPlan === 'trial_7d' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Démarrer l’essai gratuit
          </button>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Souplesse · 7j gratuits inclus
            </p>
            <h3 className="mt-2 text-xl font-bold text-white">Abonnement Mensuel</h3>
            <p className="mt-2 text-3xl font-extrabold text-white">
              4,99 € <span className="text-xs font-normal text-zinc-400">/ mois</span>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
              Protection continue sans engagement, paiement sécurisé par carte Visa / Mastercard via Stripe.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPlan !== null}
            onClick={() => handleStripeCheckout('monthly')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12] disabled:opacity-50"
          >
            {loadingPlan === 'monthly' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Payer par carte Visa (Mensuel)
          </button>
        </div>

        <div className="glass-elevated relative flex flex-col justify-between rounded-2xl border border-[#E11D48]/50 p-6 shadow-[0_0_32px_rgba(225,29,72,0.18)]">
          <span className="absolute -top-3 right-5 rounded-full bg-[#E11D48] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            Économisez 33 %
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Recommandé · 7j gratuits inclus
            </p>
            <h3 className="mt-2 text-xl font-bold text-white">Abonnement Annuel</h3>
            <p className="mt-2 text-3xl font-extrabold text-white">
              39,99 € <span className="text-xs font-normal text-zinc-400">/ an</span>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
              Protection intégrale toute l’année sur macOS, Windows et Android par carte Visa / Mastercard via Stripe.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPlan !== null}
            onClick={() => handleStripeCheckout('yearly')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] py-2.5 text-xs font-semibold text-white transition hover:bg-[#BE123C] disabled:opacity-50"
          >
            {loadingPlan === 'yearly' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Payer par carte Visa (Annuel)
          </button>
        </div>
      </div>
    </section>
  );
}
