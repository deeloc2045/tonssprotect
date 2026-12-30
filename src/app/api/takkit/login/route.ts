import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import { authenticateTakkitAccount } from '@/lib/takkit/accounts';
import { readTonssBaseDoc, writeTonssBaseDoc } from '@/lib/takkit/store';
import {
  checkDeviceQuota,
  TAKKIT_PLAN_QUOTAS,
  type BoundTakkitDevice,
  type TakkitDeviceType,
  type TakkitPlanKey,
} from '@/lib/takkit/plans';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SUBS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');
const BINDINGS_CACHE = 'tonssprotect-takkit-device-bindings.json';
const BINDINGS_EVENT = 'takkit_device_bindings';

async function readBindings(): Promise<Record<string, BoundTakkitDevice[]>> {
  return readTonssBaseDoc<Record<string, BoundTakkitDevice[]>>(
    BINDINGS_EVENT,
    BINDINGS_CACHE,
    {}
  );
}

async function writeBindings(map: Record<string, BoundTakkitDevice[]>) {
  await writeTonssBaseDoc(BINDINGS_EVENT, BINDINGS_CACHE, map).catch(() => {});
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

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

    const authResult = await authenticateTakkitAccount(email, password, mode);
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status ?? 401, headers: CORS_HEADERS }
      );
    }

    const subscription = await findSubscriptionByEmail(email);
    let devicesUsed: BoundTakkitDevice[] = [];

    if (deviceId && subscription.active && subscription.plan) {
      const planKey = (subscription.plan as TakkitPlanKey) || 'trial_7d';
      const bindingsMap = await readBindings();
      let existingDevices = bindingsMap[email] ?? [];

      if (!existingDevices.some((d) => d.device_id === deviceId)) {
        const check = checkDeviceQuota(planKey, existingDevices, deviceId, deviceType);
        if (!check.allowed) {
          if (mode === 'login') {
            // Lors d'une reconnexion après désinstallation/réinstallation, on remplace l'ancien slot du même type
            const sameTypeIdx = existingDevices.findIndex((d) => d.device_type === deviceType);
            if (sameTypeIdx >= 0) {
              existingDevices.splice(sameTypeIdx, 1);
            } else if (existingDevices.length > 0) {
              existingDevices.shift();
            }
          } else {
            return NextResponse.json(
              { error: check.reason },
              { status: 403, headers: CORS_HEADERS }
            );
          }
        }

        existingDevices = [
          ...existingDevices,
          {
            device_id: deviceId,
            device_type: deviceType,
            platform,
            bound_at: new Date().toISOString(),
          },
        ];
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
