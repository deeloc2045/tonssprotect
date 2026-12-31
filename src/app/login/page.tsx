'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow, noarchive');
  }, []);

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
          website_url: websiteUrl,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? 'Identifiants invalides ou accès non autorisé.');
        setLoading(false);
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Impossible de joindre le serveur d’authentification.');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 soc-grid-bg">
      <div className="glass-elevated w-full max-w-md rounded-2xl p-8">
        <div className="mb-7 flex flex-col items-center text-center">
          <img
            src="/logo-tonssprotect.svg"
            alt="Logo TonssProtect"
            className="mb-4 h-16 w-16 object-contain"
          />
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
          {/* Champ piège Honeypot invisible pour bloquer les robots */}
          <div style={{ display: 'none' }} aria-hidden="true">
            <label htmlFor="website_url">Website URL</label>
            <input
              id="website_url"
              name="website_url"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </div>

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
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-[#232834] bg-[#07080a] px-3.5 py-2.5 pr-10 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-red-500/60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#EAB308] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(234, 179, 8,0.22)] transition hover:bg-[#CA8A04] disabled:opacity-60"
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
