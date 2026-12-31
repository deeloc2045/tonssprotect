'use client';

import { useEffect, useState } from 'react';
import { initializePaddle } from '@paddle/paddle-js';
import { CreditCard, CheckCircle2, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';

export function TakkitPricingSection() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState<'none' | 'request' | 'verify'>('none');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState<'register' | 'monthly' | 'yearly' | null>(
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
        }). Ouvrez Takkit et cliquez sur "Se connecter" pour charger votre abonnement.`,
      });
    } else if (payment === 'annule') {
      setMessage({
        type: 'err',
        text: 'Le paiement a été annulé. Vous pouvez réessayer à tout moment.',
      });
    }
  }, []);

  async function handleRegisterAccount() {
    if (!email.trim() || !email.includes('@') || password.length < 6) {
      setMessage({
        type: 'err',
        text: 'Veuillez saisir un e-mail valide et un mot de passe (6 caractères min.) pour vous inscrire.',
      });
      return;
    }
    setLoadingPlan('register');
    setMessage(null);
    try {
      const res = await fetch('/api/takkit/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          mode: 'register',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error ?? 'Inscription impossible.' });
        return;
      }
      setMessage({
        type: 'ok',
        text: `Compte créé pour ${data.email} ! Vous pouvez maintenant choisir votre abonnement Mensuel ou Annuel.`,
      });
    } catch {
      setMessage({ type: 'err', text: 'Erreur réseau lors de l’inscription.' });
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handlePaddleCheckout(plan: 'monthly' | 'yearly') {
    if (!email.trim() || !email.includes('@')) {
      setMessage({
        type: 'err',
        text: 'Veuillez saisir votre adresse e-mail avant de payer.',
      });
      return;
    }
    if (password.length < 6) {
      setMessage({
        type: 'err',
        text: 'Veuillez saisir un mot de passe (6 caractères min.) pour créer ou connecter votre compte Takkit.',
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
          password,
          plan,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.client_token || !data?.price_id) {
        setMessage({
          type: 'err',
          text: data?.error ?? 'Impossible d’ouvrir le paiement Paddle.',
        });
        return;
      }

      const paddle = await initializePaddle({
        environment: data.environment === 'production' ? 'production' : 'sandbox',
        token: data.client_token,
        eventCallback: (event) => {
          if (event.name === 'checkout.completed') {
            setMessage({
              type: 'ok',
              text: `Paiement confirmé pour ${data.email} ! Ouvrez Takkit et cliquez sur "Se connecter" pour charger votre abonnement.`,
            });
          } else if (event.name === 'checkout.error') {
            setMessage({
              type: 'err',
              text: 'Paddle a refusé l’ouverture : vérifiez que le domaine tonssprotect.tonssproduction.com est autorisé dans Paddle → Checkout → Approved domains.',
            });
          }
        },
      });

      if (!paddle) {
        setMessage({ type: 'err', text: 'Impossible d’initialiser Paddle Checkout.' });
        return;
      }

      paddle.Checkout.open({
        ...(data.transaction_id
          ? { transactionId: data.transaction_id }
          : {
              items: [{ priceId: data.price_id, quantity: 1 }],
              customer: { email: data.email },
              customData: { email: data.email, plan: data.plan },
            }),
        settings: {
          displayMode: 'overlay',
          theme: 'dark',
          locale: 'fr',
          successUrl: `${window.location.origin}/takkit?paiement=succes&plan=${data.plan}&email=${encodeURIComponent(data.email)}#abonnements`,
        },
      });
    } catch {
      setMessage({ type: 'err', text: 'Erreur réseau vers Paddle.' });
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handleRequestResetCode() {
    if (!email.trim() || !email.includes('@')) {
      setMessage({ type: 'err', text: 'Veuillez saisir votre adresse e-mail.' });
      return;
    }
    setLoadingPlan('register');
    setMessage(null);
    try {
      const res = await fetch('/api/takkit/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request', email: email.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error ?? 'Demande impossible.' });
        return;
      }
      setForgotMode('verify');
      setMessage({ type: 'ok', text: data.message });
    } catch {
      setMessage({ type: 'err', text: 'Erreur réseau.' });
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handleConfirmResetPassword() {
    if (!resetCode.trim() || newPassword.length < 6) {
      setMessage({
        type: 'err',
        text: 'Code à 6 chiffres et nouveau mot de passe (6+ car.) requis.',
      });
      return;
    }
    setLoadingPlan('register');
    setMessage(null);
    try {
      const res = await fetch('/api/takkit/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset',
          email: email.trim().toLowerCase(),
          code: resetCode.trim(),
          new_password: newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'err', text: data.error ?? 'Réinitialisation impossible.' });
        return;
      }
      setForgotMode('none');
      setPassword(newPassword);
      setResetCode('');
      setNewPassword('');
      setMessage({ type: 'ok', text: data.message });
    } catch {
      setMessage({ type: 'err', text: 'Erreur réseau.' });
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
          7 jours gratuits sans compte, ou passez en Mensuel / Annuel.
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-400">
          Le téléchargement et l’accès gratuit de 7 jours ne nécessitent aucun compte. Pour un abonnement Mensuel ou Annuel par carte bancaire (Paddle), créez votre compte ci-dessous.
        </p>

        <div className="mx-auto mt-6 flex max-w-xl flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail (pour inscription / abonnement)"
              className="w-full rounded-xl border border-white/[0.12] bg-[#0B0D12] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]"
            />
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mot de passe (6+ car.)"
                className="w-full rounded-xl border border-white/[0.12] bg-[#0B0D12] px-4 py-3 pr-11 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute inset-y-0 right-0 flex items-center px-3.5 text-zinc-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={handleRegisterAccount}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12] disabled:opacity-50"
            >
              {loadingPlan === 'register' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              S’inscrire (Créer un compte Takkit)
            </button>
            <button
              type="button"
              onClick={() =>
                setForgotMode((m) => (m === 'none' ? 'request' : 'none'))
              }
              className="text-xs font-medium text-zinc-400 underline-offset-4 hover:text-white hover:underline"
            >
              Mot de passe oublié ?
            </button>
          </div>

          {forgotMode !== 'none' && (
            <div className="glass-panel mt-2 space-y-3 rounded-2xl p-4 text-left">
              <p className="text-xs font-semibold text-white">
                Réinitialisation du mot de passe
              </p>
              {forgotMode === 'request' ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={loadingPlan !== null}
                    onClick={handleRequestResetCode}
                    className="rounded-xl bg-[#EAB308] px-4 py-2 text-xs font-semibold text-white hover:bg-[#CA8A04] disabled:opacity-50"
                  >
                    Envoyer un code de vérification
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Code à 6 chiffres"
                    className="rounded-xl border border-white/[0.12] bg-[#0B0D12] px-3 py-2 text-xs text-white outline-none focus:border-[#EAB308]"
                  />
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Nouveau mot de passe"
                      className="w-full rounded-xl border border-white/[0.12] bg-[#0B0D12] px-3 py-2 pr-9 text-xs text-white outline-none focus:border-[#EAB308]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 flex items-center px-2.5 text-zinc-400 hover:text-white"
                    >
                      {showNewPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={loadingPlan !== null}
                    onClick={handleConfirmResetPassword}
                    className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                  >
                    Valider
                  </button>
                </div>
              )}
            </div>
          )}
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
              Sans compte requis
            </p>
            <h3 className="mt-2 text-xl font-bold text-white">7 jours gratuits</h3>
            <p className="mt-2 text-3xl font-extrabold text-white">
              0 € <span className="text-xs font-normal text-zinc-400">/ 7 jours</span>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
              Téléchargez Takkit et profitez immédiatement de 7 jours gratuits sans créer de compte.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-[#10B981]">
              • 1 terminal au choix (1 ordinateur ou 1 portable)
            </p>
          </div>
          <a
            href="#telechargement"
            className="mt-6 flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12]"
          >
            Télécharger gratuitement
          </a>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Compte requis · Paddle
            </p>
            <h3 className="mt-2 text-xl font-bold text-white">Abonnement Mensuel</h3>
            <p className="mt-2 text-3xl font-extrabold text-white">
              4,99 € <span className="text-xs font-normal text-zinc-400">/ mois</span>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
              Protection continue sans engagement, synchronisée avec votre compte Takkit.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-sky-400">
              • 1 ordinateur + 1 portable inclus
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPlan !== null}
            onClick={() => handlePaddleCheckout('monthly')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12] disabled:opacity-50"
          >
            {loadingPlan === 'monthly' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Payer par carte (Mensuel)
          </button>
        </div>

        <div className="glass-elevated relative flex flex-col justify-between rounded-2xl border border-[#EAB308]/50 p-6 shadow-[0_0_32px_rgba(234, 179, 8,0.18)]">
          <span className="absolute -top-3 right-5 rounded-full bg-[#EAB308] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            Économisez 33 %
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Compte requis · Paddle
            </p>
            <h3 className="mt-2 text-xl font-bold text-white">Abonnement Annuel</h3>
            <p className="mt-2 text-3xl font-extrabold text-white">
              39,99 € <span className="text-xs font-normal text-zinc-400">/ an</span>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
              Protection intégrale toute l’année sur macOS, Windows et Android avec votre compte Takkit.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-amber-400">
              • 2 ordinateurs + 1 portable inclus
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPlan !== null}
            onClick={() => handlePaddleCheckout('yearly')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#EAB308] py-2.5 text-xs font-semibold text-white transition hover:bg-[#CA8A04] disabled:opacity-50"
          >
            {loadingPlan === 'yearly' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Payer par carte (Annuel)
          </button>
        </div>
      </div>
    </section>
  );
}
