import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import { getLockdownState, setLockdownState } from '@/lib/takkit/lockdown';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function keysMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function POST(req: NextRequest) {
  const expectedKey = process.env.ADMIN_LOCKDOWN_KEY?.trim() ?? '';
  if (!expectedKey) {
    return NextResponse.json(
      { error: 'Clé de verrouillage d’urgence non configurée sur le serveur.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const headerKey = req.headers.get('x-lockdown-key')?.trim() ?? '';
    const bodyKey = String(body?.key ?? '').trim();
    const providedKey = headerKey || bodyKey;

    if (!keysMatch(providedKey, expectedKey)) {
      return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
    }

    const action = String(body?.action ?? 'lock').toLowerCase();
    const ip = getClientIp(req);

    if (action === 'status') {
      const state = await getLockdownState();
      return NextResponse.json(state);
    }

    const shouldLock = action !== 'unlock';
    const nextState = await setLockdownState(
      shouldLock,
      shouldLock ? String(body?.reason ?? 'Verrouillage d’urgence déclenché') : undefined
    );

    try {
      const admin = createTonssBaseAdminClient();
      await admin.from('audit_logs').insert({
        event_type: shouldLock ? 'admin_lockdown_enabled' : 'admin_lockdown_disabled',
        ip_address: ip,
        details: { reason: nextState.reason },
      });
    } catch {
      // ignore
    }

    const res = NextResponse.json({
      ok: true,
      ...nextState,
      message: shouldLock
        ? 'Administration verrouillée : tout le monde est déconnecté et toute modification est refusée jusqu’à votre réouverture.'
        : 'Administration réouverte avec succès.',
    });

    if (shouldLock) {
      for (const cookie of req.cookies.getAll()) {
        if (cookie.name.startsWith('sb-')) {
          res.cookies.delete(cookie.name);
        }
      }
    }

    return res;
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }
}
