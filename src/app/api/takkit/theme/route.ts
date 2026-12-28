import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient, createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { getLockdownState } from '@/lib/takkit/lockdown';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface TakkitEventTheme {
  theme_id: string;
  event_name: string;
  title: string;
  subtitle: string;
  badge_text: string;
  wallpaper_url: string;
  gradient_from: string;
  gradient_to: string;
  accent_color: string;
  updated_at: string;
}

const DEFAULT_THEME: TakkitEventTheme = {
  theme_id: 'default',
  event_name: 'Takkit Classique',
  title: 'Bienvenue dans Takkit',
  subtitle: 'Commençons par analyser votre appareil en profondeur.',
  badge_text: 'Protection active',
  wallpaper_url: '',
  gradient_from: '#1e1b4b',
  gradient_to: '#4c1d95',
  accent_color: '#38BDF8',
  updated_at: new Date().toISOString(),
};

const THEME_FILE_PATH = path.join(os.tmpdir(), 'tonssprotect-takkit-theme.json');
const THEME_EVENT_TYPE = 'takkit_theme_config';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

async function readStoredTheme(): Promise<TakkitEventTheme> {
  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('audit_logs')
      .select('details')
      .eq('event_type', THEME_EVENT_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data?.details && typeof data.details === 'object') {
      const merged = { ...DEFAULT_THEME, ...(data.details as Partial<TakkitEventTheme>) };
      await fs.writeFile(THEME_FILE_PATH, JSON.stringify(merged, null, 2), 'utf8').catch(() => {});
      return merged;
    }
  } catch {
    // Fallback fichier local si TonssBase indisponible
  }

  try {
    const raw = await fs.readFile(THEME_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_THEME, ...parsed };
  } catch {
    return DEFAULT_THEME;
  }
}

async function writeStoredTheme(nextTheme: TakkitEventTheme, userEmail?: string | null): Promise<void> {
  await fs.writeFile(THEME_FILE_PATH, JSON.stringify(nextTheme, null, 2), 'utf8').catch(() => {});

  const admin = createTonssBaseAdminClient();
  const { data: existing } = await admin
    .from('audit_logs')
    .select('id')
    .eq('event_type', THEME_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await admin
      .from('audit_logs')
      .update({
        email: userEmail ?? null,
        details: nextTheme,
        created_at: nextTheme.updated_at,
      })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await admin.from('audit_logs').insert({
      event_type: THEME_EVENT_TYPE,
      email: userEmail ?? null,
      details: nextTheme,
    });
    if (error) throw error;
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  const theme = await readStoredTheme();
  return NextResponse.json(theme, { headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const lockState = await getLockdownState();
  if (lockState.locked) {
    return NextResponse.json(
      { error: 'Modifications refusées : mode verrouillage d’urgence actif.' },
      { status: 423 }
    );
  }

  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Authentification administrateur requise.' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const nextTheme: TakkitEventTheme = {
      theme_id: String(body?.theme_id ?? 'custom').slice(0, 40),
      event_name: String(body?.event_name ?? 'Événement Takkit').slice(0, 80),
      title: String(body?.title ?? DEFAULT_THEME.title).slice(0, 120),
      subtitle: String(body?.subtitle ?? DEFAULT_THEME.subtitle).slice(0, 200),
      badge_text: String(body?.badge_text ?? DEFAULT_THEME.badge_text).slice(0, 60),
      wallpaper_url: String(body?.wallpaper_url ?? '').trim().slice(0, 1_500_000),
      gradient_from: String(body?.gradient_from ?? DEFAULT_THEME.gradient_from).slice(0, 20),
      gradient_to: String(body?.gradient_to ?? DEFAULT_THEME.gradient_to).slice(0, 20),
      accent_color: String(body?.accent_color ?? DEFAULT_THEME.accent_color).slice(0, 20),
      updated_at: new Date().toISOString(),
    };

    await writeStoredTheme(nextTheme, user.email);
    return NextResponse.json(nextTheme, { headers: CORS_HEADERS });
  } catch {
    return NextResponse.json(
      { error: 'Impossible d’enregistrer le thème Takkit.' },
      { status: 400 }
    );
  }
}
