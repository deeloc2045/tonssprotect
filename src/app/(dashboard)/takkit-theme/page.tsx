'use client';

import { useEffect, useRef, useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Sparkles, Check, Image as ImageIcon, RefreshCw, Upload, X } from 'lucide-react';

interface TakkitEventTheme {
  theme_id: string;
  event_name: string;
  title: string;
  subtitle: string;
  badge_text: string;
  wallpaper_url: string;
  gradient_from: string;
  gradient_to: string;
  accent_color: string;
}

const PRESETS: TakkitEventTheme[] = [
  {
    theme_id: 'default',
    event_name: 'Takkit Classique',
    title: 'Bienvenue dans Takkit',
    subtitle: 'Commençons par analyser votre appareil en profondeur.',
    badge_text: 'Protection active',
    wallpaper_url: '',
    gradient_from: '#1e1b4b',
    gradient_to: '#4c1d95',
    accent_color: '#38BDF8',
  },
  {
    theme_id: 'christmas',
    event_name: 'Fêtes de fin d’année',
    title: 'Joyeuses Fêtes avec Takkit',
    subtitle: 'Protégez vos appareils pendant toute la période des fêtes.',
    badge_text: 'Édition Fêtes',
    wallpaper_url: '',
    gradient_from: '#3b0764',
    gradient_to: '#9f1239',
    accent_color: '#F59E0B',
  },
  {
    theme_id: 'new_year',
    event_name: 'Nouvel An',
    title: 'Bonne Année en toute sécurité',
    subtitle: 'Démarrez l’année avec une analyse complète de votre système.',
    badge_text: 'Bonne Année',
    wallpaper_url: '',
    gradient_from: '#0f172a',
    gradient_to: '#1d4ed8',
    accent_color: '#FACC15',
  },
  {
    theme_id: 'eid',
    event_name: 'Ramadan & Aïd',
    title: 'Takkit vous accompagne',
    subtitle: 'Une protection sereine contre les virus, liens et documents piégés.',
    badge_text: 'Édition Spéciale',
    wallpaper_url: '',
    gradient_from: '#064e3b',
    gradient_to: '#1e293b',
    accent_color: '#10B981',
  },
  {
    theme_id: 'halloween',
    event_name: 'Halloween',
    title: 'Chassez les virus avec Takkit',
    subtitle: 'Ne laissez aucun fichier malveillant hanter votre ordinateur.',
    badge_text: 'Édition Automne',
    wallpaper_url: '',
    gradient_from: '#18181b',
    gradient_to: '#7c2d12',
    accent_color: '#FB923C',
  },
];

export default function TakkitThemeAdminPage() {
  const [theme, setTheme] = useState<TakkitEventTheme>(PRESETS[0]);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function persistTheme(nextTheme: TakkitEventTheme, message?: string) {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/takkit/theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextTheme),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setStatus(err.error ?? 'Erreur lors de la publication.');
        return;
      }
      const saved = await res.json().catch(() => nextTheme);
      if (saved?.title) setTheme(saved);
      setStatus(message ?? 'Thème enregistré : il reste actif jusqu’à votre prochaine modification.');
    } catch {
      setStatus('Erreur réseau lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  }

  function handleLocalImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxW = 1440;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          const nextTheme = { ...theme, wallpaper_url: dataUrl };
          setTheme(nextTheme);
          void persistTheme(nextTheme, 'Image enregistrée : elle reste active jusqu’à modification.');
        }
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }
  const [syncedDevices, setSyncedDevices] = useState<
    Array<{
      device_id: string;
      email: string | null;
      platform: string;
      app_version: string;
      scanned_count: number;
      threats_found: number;
      strict_firewall: boolean;
      last_sync_at: string;
    }>
  >([]);

  useEffect(() => {
    fetch('/api/takkit/theme')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.title) setTheme(data);
      })
      .catch(() => {});
    fetch('/api/takkit/sync?admin=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.devices)) setSyncedDevices(data.devices);
      })
      .catch(() => {});
  }, []);

  async function handleSave() {
    await persistTheme(theme, 'Thème publié : Takkit affichera ce fond d’écran à l’ouverture.');
  }

  return (
    <div className="glass-canvas flex min-h-screen text-[#F8FAFC]">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Écran d’accueil Takkit & Événements
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Personnalisez le premier écran et le fond d’écran de Takkit pour les fêtes et événements.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#EAB308] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(234, 179, 8,0.3)] transition hover:bg-[#CA8A04] disabled:opacity-50"
            >
              {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Publier sur Takkit
            </button>
          </div>

          {status && (
            <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 text-sm text-[#10B981]">
              {status}
            </div>
          )}

          {/* Modèles d'événements */}
          <div className="glass-panel rounded-2xl p-5">
            <p className="mb-3 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
              Modèles prêts pour les fêtes & événements
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {PRESETS.map((preset) => {
                const active = theme.theme_id === preset.theme_id;
                return (
                  <button
                    key={preset.theme_id}
                    type="button"
                    onClick={() => {
                      const nextTheme = { ...preset, wallpaper_url: theme.wallpaper_url };
                      setTheme(nextTheme);
                      void persistTheme(
                        nextTheme,
                        `Modèle « ${preset.event_name} » enregistré jusqu’à modification.`
                      );
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-[#EAB308] bg-[#EAB308]/15 text-white'
                        : 'border-white/[0.08] bg-[#0B0D12]/60 text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <div
                      className="mb-2 h-8 w-full rounded-lg border border-white/10"
                      style={{
                        background: `linear-gradient(135deg, ${preset.gradient_from}, ${preset.gradient_to})`,
                      }}
                    />
                    <p className="truncate text-xs font-semibold">{preset.event_name}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Formulaire */}
            <div className="glass-panel space-y-4 rounded-2xl p-6 lg:col-span-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                  Titre de bienvenue
                </label>
                <input
                  type="text"
                  value={theme.title}
                  onChange={(e) => setTheme((t) => ({ ...t, title: e.target.value, theme_id: 'custom' }))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#EAB308]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                  Sous-titre
                </label>
                <input
                  type="text"
                  value={theme.subtitle}
                  onChange={(e) => setTheme((t) => ({ ...t, subtitle: e.target.value, theme_id: 'custom' }))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#EAB308]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                  Badge événement
                </label>
                <input
                  type="text"
                  value={theme.badge_text}
                  onChange={(e) => setTheme((t) => ({ ...t, badge_text: e.target.value, theme_id: 'custom' }))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#EAB308]"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Image de fond d’écran (URL ou fichier local)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={theme.wallpaper_url.startsWith('data:') ? '' : theme.wallpaper_url}
                    onChange={(e) => setTheme((t) => ({ ...t, wallpaper_url: e.target.value }))}
                    placeholder={
                      theme.wallpaper_url.startsWith('data:')
                        ? 'Image locale chargée'
                        : 'https://.../fond-evenement.jpg'
                    }
                    className="flex-1 rounded-xl border border-white/[0.1] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#EAB308]"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLocalImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.12]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Téléverser
                  </button>
                  {theme.wallpaper_url && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextTheme = { ...theme, wallpaper_url: '' };
                        setTheme(nextTheme);
                        void persistTheme(nextTheme, 'Image de fond supprimée.');
                      }}
                      title="Supprimer l’image"
                      className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-[#0B0D12] px-2.5 text-zinc-400 hover:text-red-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Début dégradé</label>
                  <input
                    type="color"
                    value={theme.gradient_from}
                    onChange={(e) => setTheme((t) => ({ ...t, gradient_from: e.target.value }))}
                    className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-[#0B0D12]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Fin dégradé</label>
                  <input
                    type="color"
                    value={theme.gradient_to}
                    onChange={(e) => setTheme((t) => ({ ...t, gradient_to: e.target.value }))}
                    className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-[#0B0D12]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Couleur bouton</label>
                  <input
                    type="color"
                    value={theme.accent_color}
                    onChange={(e) => setTheme((t) => ({ ...t, accent_color: e.target.value }))}
                    className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-[#0B0D12]"
                  />
                </div>
              </div>
            </div>

            {/* Aperçu en direct */}
            <div className="glass-panel flex flex-col justify-between overflow-hidden rounded-2xl p-5 lg:col-span-6">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-zinc-400 uppercase">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Aperçu à l’ouverture de Takkit
              </p>

              <div
                className="relative flex min-h-[340px] flex-col items-center justify-between overflow-hidden rounded-2xl border border-white/[0.12] p-6 text-center"
                style={{
                  background: theme.wallpaper_url
                    ? `linear-gradient(rgba(9,11,16,0.45), rgba(9,11,16,0.65)), url(${theme.wallpaper_url}) center/cover no-repeat`
                    : `linear-gradient(145deg, ${theme.gradient_from}, ${theme.gradient_to})`,
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                    {theme.badge_text}
                  </span>
                  <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] text-white backdrop-blur-md">
                    Assistant
                  </span>
                </div>

                <div className="my-6 space-y-3">
                  <img
                    src="/logo-takkit.svg"
                    alt="Logo Takkit"
                    className="mx-auto h-20 w-20 object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
                  />
                  <h2 className="text-2xl font-bold text-white">{theme.title}</h2>
                  <p className="text-xs text-zinc-200/90">{theme.subtitle}</p>
                </div>

                <div
                  className="flex h-20 w-20 items-center justify-center rounded-full border-2 bg-black/30 text-xs font-bold text-white backdrop-blur-md"
                  style={{
                    borderColor: theme.accent_color,
                    boxShadow: `0 0 28px ${theme.accent_color}55`,
                  }}
                >
                  Analyser
                </div>
              </div>
            </div>
          </div>

          {/* Appareils Takkit synchronisés avec TonssProtect Cloud */}
          <div className="glass-panel rounded-2xl p-6">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Appareils Takkit synchronisés ({syncedDevices.length})
                </h2>
                <p className="text-xs text-zinc-400">
                  Synchronisation en temps réel entre le site vitrine, l’app Takkit et TonssProtect Cloud.
                </p>
              </div>
            </div>
            {syncedDevices.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">
                Aucun appareil Takkit connecté pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0B0D12]/60">
                {syncedDevices.map((dev) => (
                  <div
                    key={dev.device_id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {dev.platform} · {dev.email ?? 'Accès gratuit (sans compte)'}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {dev.scanned_count} fichier(s) analysé(s) · {dev.threats_found} menace(s) · Pare-feu {dev.strict_firewall ? 'Strict' : 'Pause'}
                      </p>
                    </div>
                    <span className="text-[11px] text-[#10B981]">
                      Synchronisé
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
