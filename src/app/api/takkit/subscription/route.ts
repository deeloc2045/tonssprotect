import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TakkitPlan = 'trial_7d' | 'monthly' | 'yearly';

interface SubscriptionRecord {
  email: string;
  device_id: string;
  plan: TakkitPlan;
  status: 'active' | 'expired' | 'cancelled';
  trial_used: boolean;
  trial_ends_at: string | null;
  expires_at: string;
  updated_at: string;
}

const FALLBACK_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function computeDaysRemaining(expiresAt: string): number {
  const diff = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function buildDates(plan: TakkitPlan) {
  const now = Date.now();
  const days = plan === 'trial_7d' ? 7 : plan === 'monthly' ? 30 : 365;
  const expiresAt = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
  return {
    expiresAt,
    trialEndsAt: plan === 'trial_7d' ? expiresAt : null,
  };
}

async function readFallbackMap(): Promise<Record<string, SubscriptionRecord>> {
  try {
    const raw = await fs.readFile(FALLBACK_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeFallbackRecord(record: SubscriptionRecord) {
  const map = await readFallbackMap();
  map[record.device_id] = record;
  await fs.writeFile(FALLBACK_FILE, JSON.stringify(map, null, 2), 'utf8');
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const deviceId = req.nextUrl.searchParams.get('device_id')?.trim() ?? '';
  const email = req.nextUrl.searchParams.get('email')?.trim().toLowerCase() ?? '';
  if (!deviceId && !email) {
    return NextResponse.json(
      { active: false, status: 'none', plan: null, days_remaining: 0 },
      { headers: CORS_HEADERS }
    );
  }

  let record: SubscriptionRecord | null = null;
  try {
    const admin = createTonssBaseAdminClient();
    const query = admin.from('takkit_subscriptions').select('*');
    const { data, error } = email
      ? await query.eq('email', email).order('expires_at', { ascending: false }).limit(1).maybeSingle()
      : await query.eq('device_id', deviceId).maybeSingle();
    if (!error && data) {
      record = data as SubscriptionRecord;
    }
  } catch {
    // fallback local
  }

  if (!record) {
    const map = await readFallbackMap();
    if (email) {
      record = Object.values(map).find((r) => r.email === email) ?? null;
    } else {
      record = map[deviceId] ?? null;
    }
  }

  if (!record) {
    return NextResponse.json(
      { active: false, status: 'none', plan: null, days_remaining: 0 },
      { headers: CORS_HEADERS }
    );
  }

  const daysRemaining = computeDaysRemaining(record.expires_at);
  const active = record.status === 'active' && daysRemaining > 0;

  return NextResponse.json(
    {
      active,
      plan: record.plan,
      status: active ? 'active' : 'expired',
      days_remaining: daysRemaining,
      trial_ends_at: record.trial_ends_at,
      expires_at: record.expires_at,
      email: record.email,
      trial_used: record.trial_used,
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const deviceId = String(body?.device_id ?? '').trim().slice(0, 120);
    const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 160);
    const plan = String(body?.plan ?? 'trial_7d') as TakkitPlan;

    if (!deviceId || !email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Veuillez saisir une adresse e-mail valide.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    if (!['trial_7d', 'monthly', 'yearly'].includes(plan)) {
      return NextResponse.json(
        { error: 'Formule invalide.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const fallbackMap = await readFallbackMap();
    const existingFallback = fallbackMap[deviceId];

    if (plan === 'trial_7d' && existingFallback?.trial_used) {
      return NextResponse.json(
        {
          error:
            'L’essai gratuit de 7 jours a déjà été utilisé sur cet appareil. Choisissez la formule Mensuelle ou Annuelle.',
        },
        { status: 409, headers: CORS_HEADERS }
      );
    }

    const { expiresAt, trialEndsAt } = buildDates(plan);
    const record: SubscriptionRecord = {
      email,
      device_id: deviceId,
      plan,
      status: 'active',
      trial_used: plan === 'trial_7d' ? true : Boolean(existingFallback?.trial_used),
      trial_ends_at: trialEndsAt,
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    };

    try {
      const admin = createTonssBaseAdminClient();
      const { data: existingDb } = await admin
        .from('takkit_subscriptions')
        .select('trial_used')
        .eq('device_id', deviceId)
        .maybeSingle();

      if (plan === 'trial_7d' && existingDb?.trial_used) {
        return NextResponse.json(
          {
            error:
              'L’essai gratuit de 7 jours a déjà été utilisé sur cet appareil. Choisissez la formule Mensuelle ou Annuelle.',
          },
          { status: 409, headers: CORS_HEADERS }
        );
      }

      await admin.from('takkit_subscriptions').upsert(
        {
          ...record,
          trial_used: plan === 'trial_7d' ? true : Boolean(existingDb?.trial_used),
        },
        { onConflict: 'device_id' }
      );
    } catch {
      // fallback JSON stocke l'état même si la migration SQL n'est pas encore appliquée
    }

    await writeFallbackRecord(record);

    return NextResponse.json(
      {
        active: true,
        plan: record.plan,
        status: 'active',
        days_remaining: computeDaysRemaining(record.expires_at),
        trial_ends_at: record.trial_ends_at,
        expires_at: record.expires_at,
        email: record.email,
        trial_used: record.trial_used,
      },
      { headers: CORS_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Impossible d’activer l’abonnement pour le moment.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
