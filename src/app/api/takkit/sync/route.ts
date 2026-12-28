import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient, createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { getLockdownState } from '@/lib/takkit/lockdown';
import { readTonssBaseDoc, writeTonssBaseDoc } from '@/lib/takkit/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const THEME_CACHE = 'tonssprotect-takkit-theme.json';
const SUBS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');
const DEVICES_CACHE = 'tonssprotect-takkit-devices.json';
const DEVICES_EVENT = 'takkit_synced_devices';

const DEFAULT_THEME = {
  theme_id: 'default',
  event_name: 'Takkit Classique',
  title: 'Bienvenue dans Takkit',
  subtitle: 'Commençons par analyser votre appareil en profondeur.',
  badge_text: 'Protection active',
  wallpaper_url: '',
  gradient_from: '#1e1b4b',
  gradient_to: '#4c1d95',
  accent_color: '#38BDF8',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

async function readTheme() {
  const stored = await readTonssBaseDoc<Record<string, any>>(
    'takkit_theme_config',
    THEME_CACHE,
    DEFAULT_THEME
  );
  return { ...DEFAULT_THEME, ...stored };
}

async function readSubscription(deviceId: string, email: string) {
  try {
    const admin = createTonssBaseAdminClient();
    if (email) {
      const { data } = await admin
        .from('takkit_subscriptions')
        .select('*')
        .eq('email', email)
        .order('expires_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        const days = Math.max(
          0,
          Math.ceil((new Date(data.expires_at).getTime() - Date.now()) / 86_400_000)
        );
        return {
          active: data.status === 'active' && days > 0,
          plan: data.plan,
          days_remaining: days,
          email: data.email,
        };
      }
    }
  } catch {
    // fallback
  }

  try {
    const map = JSON.parse(await fs.readFile(SUBS_FILE, 'utf8')) as Record<string, any>;
    const rec = email
      ? Object.values(map).find((r) => r.email === email)
      : map[deviceId];
    if (rec) {
      const days = Math.max(
        0,
        Math.ceil((new Date(rec.expires_at).getTime() - Date.now()) / 86_400_000)
      );
      return {
        active: rec.status === 'active' && days > 0,
        plan: rec.plan,
        days_remaining: days,
        email: rec.email,
      };
    }
  } catch {
    // ignore
  }

  return { active: false, plan: null, days_remaining: 0, email: email || undefined };
}

async function readThreatsCount(): Promise<number> {
  try {
    const admin = createTonssBaseAdminClient();
    const { count } = await admin
      .from('known_threats')
      .select('id', { count: 'exact', head: true });
    return count ?? 1;
  } catch {
    return 1;
  }
}

async function readDevices(): Promise<Record<string, any>> {
  return readTonssBaseDoc<Record<string, any>>(DEVICES_EVENT, DEVICES_CACHE, {});
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const deviceId = req.nextUrl.searchParams.get('device_id')?.trim() ?? '';
  const email = req.nextUrl.searchParams.get('email')?.trim().toLowerCase() ?? '';
  const includeDevices = req.nextUrl.searchParams.get('admin') === '1';

  const [theme, subscription, threatsCount] = await Promise.all([
    readTheme(),
    readSubscription(deviceId, email),
    readThreatsCount(),
  ]);

  let devices: any[] | undefined;
  if (includeDevices) {
    const lockState = await getLockdownState();
    const supabase = await createTonssBaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && !lockState.locked) {
      devices = Object.values(await readDevices()).sort((a, b) =>
        String(b.last_sync_at ?? '').localeCompare(String(a.last_sync_at ?? ''))
      );
    }
  }

  return NextResponse.json(
    {
      cloud_status: 'connected',
      synced_at: new Date().toISOString(),
      version: '1.0.0',
      threats_count: threatsCount,
      theme,
      subscription,
      ...(devices ? { devices } : {}),
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const deviceId = String(body?.device_id ?? '').trim().slice(0, 120);
    const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 160);
    const platform = String(body?.platform ?? 'desktop').slice(0, 30);
    const appVersion = String(body?.app_version ?? '1.0.0').slice(0, 20);
    const scannedCount = Number(body?.scanned_count ?? 0);
    const threatsFound = Number(body?.threats_found ?? 0);
    const strictFirewall = Boolean(body?.strict_firewall ?? true);
    const backgroundMode = Boolean(body?.background_mode ?? true);

    if (deviceId) {
      const devices = await readDevices();
      devices[deviceId] = {
        device_id: deviceId,
        email: email || null,
        platform,
        app_version: appVersion,
        scanned_count: scannedCount,
        threats_found: threatsFound,
        strict_firewall: strictFirewall,
        background_mode: backgroundMode,
        last_sync_at: new Date().toISOString(),
      };
      await writeTonssBaseDoc(DEVICES_EVENT, DEVICES_CACHE, devices, email || null).catch(() => {});
    }

    const [theme, subscription, threatsCount] = await Promise.all([
      readTheme(),
      readSubscription(deviceId, email),
      readThreatsCount(),
    ]);

    return NextResponse.json(
      {
        cloud_status: 'connected',
        synced_at: new Date().toISOString(),
        version: '1.0.0',
        threats_count: threatsCount,
        theme,
        subscription,
      },
      { headers: CORS_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Erreur lors de la synchronisation Takkit.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
