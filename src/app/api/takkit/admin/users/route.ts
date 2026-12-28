import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient, createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { getLockdownState } from '@/lib/takkit/lockdown';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ACCOUNTS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-accounts.json');
const SUBS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');

async function requireAdmin() {
  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function GET() {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  }

  let accounts: Record<string, { email: string; created_at?: string }> = {};
  try {
    accounts = JSON.parse(await fs.readFile(ACCOUNTS_FILE, 'utf8'));
  } catch {
    accounts = {};
  }

  const subByEmail = new Map<string, any>();

  try {
    const rawSubs = JSON.parse(await fs.readFile(SUBS_FILE, 'utf8')) as Record<string, any>;
    for (const sub of Object.values(rawSubs)) {
      if (sub?.email) {
        subByEmail.set(String(sub.email).toLowerCase(), sub);
      }
    }
  } catch {
    // ignore
  }

  let dbWarning: string | null = null;

  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('takkit_subscriptions')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) {
      dbWarning =
        'Tables TonssBase manquantes (takkit_accounts / takkit_subscriptions) : exécutez tonssbase/schema.sql dans TonssBase Studio pour éviter la perte des utilisateurs au redéploiement.';
    } else if (Array.isArray(data)) {
      for (const row of data) {
        if (row?.email) {
          subByEmail.set(String(row.email).toLowerCase(), row);
        }
      }
    }
  } catch {
    dbWarning = 'Impossible de joindre la base TonssBase.';
  }

  const allEmails = new Set<string>([
    ...Object.keys(accounts),
    ...Array.from(subByEmail.keys()),
  ]);

  try {
    const admin = createTonssBaseAdminClient();
    const { data: dbAccounts, error: accErr } = await admin
      .from('takkit_accounts')
      .select('email');
    if (accErr) {
      dbWarning =
        'La table public.takkit_accounts n’existe pas encore dans TonssBase Studio : exécutez le script tonssbase/schema.sql pour conserver les inscriptions après chaque déploiement.';
    } else if (Array.isArray(dbAccounts)) {
      for (const row of dbAccounts) {
        if (row?.email) allEmails.add(String(row.email).toLowerCase());
      }
    }
  } catch {
    // ignore
  }

  const users = Array.from(allEmails).map((email) => {
    const sub = subByEmail.get(email);
    const expiresAt = sub?.expires_at ?? null;
    const daysRemaining = expiresAt
      ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000))
      : 0;
    const active = Boolean(sub && sub.status === 'active' && daysRemaining > 0);
    return {
      email,
      plan: sub?.plan ?? 'free_account',
      status: sub ? (active ? 'active' : 'expired') : 'no_subscription',
      days_remaining: daysRemaining,
      expires_at: expiresAt,
      device_id: sub?.device_id ?? null,
    };
  });

  return NextResponse.json({ users, db_warning: dbWarning });
}

export async function POST(req: NextRequest) {
  const lockState = await getLockdownState();
  if (lockState.locked) {
    return NextResponse.json(
      { error: 'Modifications refusées : mode verrouillage d’urgence actif.' },
      { status: 423 }
    );
  }

  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const action = String(body?.action ?? 'monthly');
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'E-mail invalide.' }, { status: 400 });
    }

    const isExpire = action === 'expire';
    const days = action === 'trial_7d' ? 7 : action === 'yearly' ? 365 : 30;
    const expiresAt = isExpire
      ? new Date(Date.now() - 86_400_000).toISOString()
      : new Date(Date.now() + days * 86_400_000).toISOString();

    const deviceId = `web-${email}`;
    const record = {
      email,
      device_id: deviceId,
      plan: isExpire ? 'monthly' : action,
      status: isExpire ? 'expired' : 'active',
      trial_used: true,
      trial_ends_at: action === 'trial_7d' ? expiresAt : null,
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    };

    try {
      const admin = createTonssBaseAdminClient();
      await admin.from('takkit_subscriptions').upsert(record, { onConflict: 'device_id' });
    } catch {
      // fallback JSON
    }

    let map: Record<string, any> = {};
    try {
      map = JSON.parse(await fs.readFile(SUBS_FILE, 'utf8'));
    } catch {
      map = {};
    }
    map[deviceId] = record;
    await fs.writeFile(SUBS_FILE, JSON.stringify(map, null, 2), 'utf8');

    return NextResponse.json({ ok: true, record });
  } catch {
    return NextResponse.json({ error: 'Action impossible.' }, { status: 400 });
  }
}
