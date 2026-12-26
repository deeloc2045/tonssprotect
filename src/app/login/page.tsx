'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, Lock, Loader2, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(
          `Identifiants invalides ou accès administrateur non autorisé (${data.error ?? res.status}).`
        );
        setLoading(false);
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Impossible de joindre le serveur d’authentification TonssBase.');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#07080a] px-4 soc-grid-bg">
      <div className="w-full max-w-md rounded-2xl border border-[#232834] bg-[#0f1116] p-8 shadow-[0_0_50px_rgba(0,0,0,0.7)]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-red-500/40 bg-red-500/10 text-red-500 shadow-[0_0_25px_rgba(239,68,68,0.25)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-wider text-white uppercase">
            TonssProtect
          </h1>
          <p className="mt-1 font-mono text-xs tracking-widest text-amber-400 uppercase">
            Accès Administrateur · SOC
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-3 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-medium tracking-wide text-zinc-400 uppercase"
            >
              Email administrateur
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@tonssproduction.com"
              className="w-full rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-red-500/60"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium tracking-wide text-zinc-400 uppercase"
            >
              Mot de passe
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-red-500/60"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {loading ? 'Vérification...' : 'Connexion au Centre SOC'}
          </button>
        </form>

        <p className="mt-6 text-center font-mono text-[11px] text-zinc-600">
          Authentification sécurisée via TonssBase Auth
        </p>
      </div>
    </div>
  );
}
