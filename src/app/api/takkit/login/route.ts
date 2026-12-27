import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import {
  checkDeviceQuota,
  TAKKIT_PLAN_QUOTAS,
  type BoundTakkitDevice,
  type TakkitDeviceType,
  type TakkitPlanKey,
} from '@/lib/takkit/plans';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ACCOUNTS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-accounts.json');
const SUBS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');
const BINDINGS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-device-bindings.json');

async function readBindings(): Promise<Record<string, BoundTakkitDevice[]>> {
  try {
    return JSON.parse(await fs.readFile(BINDINGS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function writeBindings(map: Record<string, BoundTakkitDevice[]>) {
  await fs.writeFile(BINDINGS_FILE, JSON.stringify(map, null, 2), 'utf8');
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

async function readAccounts(): Promise<Record<string, { email: string; salt: string; hash: string }>> {
  try {
    return JSON.parse(await fs.readFile(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function writeAccounts(map: Record<string, { email: string; salt: string; hash: string }>) {
  await fs.writeFile(ACCOUNTS_FILE, JSON.stringify(map, null, 2), 'utf8');
}

async function findSubscriptionByEmail(email: string) {
  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('takkit_subscriptions')
      .select('*')
      .eq('email', email)
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!error && data) {
      const diff = new Date(data.expires_at).getTime() - Date.now();
      const daysRemaining = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
      const active = data.status === 'active' && daysRemaining > 0;
      return {
        active,
        plan: data.plan,
        status: active ? 'active' : 'expired',
        days_remaining: daysRemaining,
        email: data.email,
      };
    }
  } catch {
    // fallback
  }

  try {
    const raw = JSON.parse(await fs.readFile(SUBS_FILE, 'utf8')) as Record<string, any>;
    const match = Object.values(raw).find((r) => r.email === email);
    if (match) {
      const diff = new Date(match.expires_at).getTime() - Date.now();
      const daysRemaining = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
      const active = match.status === 'active' && daysRemaining > 0;
      return {
        active,
        plan: match.plan,
        status: active ? 'active' : 'expired',
        days_remaining: daysRemaining,
        email: match.email,
      };
    }
  } catch {
    // ignore
  }

  return { active: false, plan: null, status: 'none', days_remaining: 0, email };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const mode = body?.mode === 'register' ? 'register' : 'login';
    const deviceId = String(body?.device_id ?? '').trim().slice(0, 120);
    const deviceType: TakkitDeviceType =
      body?.device_type === 'mobile' ? 'mobile' : 'computer';
    const platform = String(body?.platform ?? 'desktop').slice(0, 30);

    if (!email || !email.includes('@') || password.length < 6) {
      return NextResponse.json(
        { error: 'E-mail valide et mot de passe (6 caractères min.) requis.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const accounts = await readAccounts();
    const existing = accounts[email];

    if (mode === 'register') {
      if (existing) {
        const expected = hashPassword(password, existing.salt);
        if (expected !== existing.hash) {
          return NextResponse.json(
            { error: 'Un compte existe déjà avec cet e-mail (mot de passe incorrect).' },
            { status: 409, headers: CORS_HEADERS }
          );
        }
      } else {
        const salt = crypto.randomBytes(16).toString('hex');
        accounts[email] = { email, salt, hash: hashPassword(password, salt) };
        await writeAccounts(accounts);
      }
    } else {
      if (!existing) {
        return NextResponse.json(
          { error: 'Aucun compte Takkit trouvé avec cet e-mail.' },
          { status: 401, headers: CORS_HEADERS }
        );
      }
      if (hashPassword(password, existing.salt) !== existing.hash) {
        return NextResponse.json(
          { error: 'Mot de passe incorrect.' },
          { status: 401, headers: CORS_HEADERS }
        );
      }
    }

    const subscription = await findSubscriptionByEmail(email);
    let devicesUsed: BoundTakkitDevice[] = [];

    if (deviceId && subscription.active && subscription.plan) {
      const planKey = (subscription.plan as TakkitPlanKey) || 'trial_7d';
      const bindingsMap = await readBindings();
      const existingDevices = bindingsMap[email] ?? [];
      const check = checkDeviceQuota(planKey, existingDevices, deviceId, deviceType);
      if (!check.allowed) {
        return NextResponse.json(
          { error: check.reason },
          { status: 403, headers: CORS_HEADERS }
        );
      }
      if (!existingDevices.some((d) => d.device_id === deviceId)) {
        existingDevices.push({
          device_id: deviceId,
          device_type: deviceType,
          platform,
          bound_at: new Date().toISOString(),
        });
        bindingsMap[email] = existingDevices;
        await writeBindings(bindingsMap);
      }
      devicesUsed = existingDevices;
    }

    const quota =
      subscription.plan && subscription.plan in TAKKIT_PLAN_QUOTAS
        ? TAKKIT_PLAN_QUOTAS[subscription.plan as TakkitPlanKey]
        : TAKKIT_PLAN_QUOTAS.trial_7d;

    return NextResponse.json(
      { email, subscription, quota, devices_used: devicesUsed },
      { headers: CORS_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Impossible de vérifier le compte pour le moment.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
