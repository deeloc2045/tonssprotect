import { NextRequest, NextResponse } from 'next/server';
import { createTonssBaseAdminClient, createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { getLockdownState, isBotIpBanned } from '@/lib/takkit/lockdown';

export const dynamic = 'force-dynamic';

const MAX_ATTEMPTS = 3;
const BLOCK_DURATION_MS = 15 * 60 * 1000;

const attemptStore = new Map<string, { count: number; blockedUntil: number }>();
const bannedIps = new Set<string>();

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

async function writeAuditLog(eventType: string, ip: string, email: string, details: Record<string, unknown>) {
  try {
    const admin = createTonssBaseAdminClient();
    await admin.from('audit_logs').insert({
      event_type: eventType,
      ip_address: ip,
      email: email || null,
      details,
    });
  } catch {
    // ne jamais exposer d'erreur DB
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  const lockState = await getLockdownState();
  if (lockState.locked) {
    return NextResponse.json(
      { error: 'Administration verrouillée par sécurité jusqu’à réouverture manuelle.' },
      { status: 423 }
    );
  }

  if (bannedIps.has(ip) || (await isBotIpBanned(ip))) {
    return NextResponse.json(
      { error: 'Accès bloqué.' },
      { status: 403 }
    );
  }

  const record = attemptStore.get(ip);
  if (record && record.blockedUntil > Date.now()) {
    const mins = Math.ceil((record.blockedUntil - Date.now()) / 60_000);
    return NextResponse.json(
      {
        error: `Trop de tentatives échouées. Réessayez dans ${mins} minute(s).`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
    }

    // 1. Vérification Honeypot (champ piège invisible website_url)
    const honeypot = String((body as Record<string, unknown>).website_url ?? '').trim();
    if (honeypot.length > 0) {
      bannedIps.add(ip);
      await writeAuditLog('honeypot_triggered', ip, String((body as Record<string, unknown>).email ?? ''), {
        honeypot_value: honeypot.slice(0, 100),
      });
      return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
    }

    // 2. Validation stricte du payload JSON
    const email = String((body as Record<string, unknown>).email ?? '').trim().toLowerCase();
    const password = String((body as Record<string, unknown>).password ?? '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 4 || password.length > 200) {
      return NextResponse.json(
        { error: 'Identifiants invalides.' },
        { status: 400 }
      );
    }

    const supabase = await createTonssBaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.user) {
      const nextCount = (record?.count ?? 0) + 1;
      const blockedUntil = nextCount >= MAX_ATTEMPTS ? Date.now() + BLOCK_DURATION_MS : 0;
      attemptStore.set(ip, { count: nextCount, blockedUntil });

      await writeAuditLog(
        blockedUntil > 0 ? 'login_rate_limited' : 'login_failed',
        ip,
        email,
        { attempts: nextCount }
      );

      if (blockedUntil > 0) {
        return NextResponse.json(
          { error: 'Trop de tentatives échouées. Formulaire bloqué pendant 15 minutes.' },
          { status: 429 }
        );
      }

      return NextResponse.json(
        { error: 'Identifiants invalides ou accès non autorisé.' },
        { status: 401 }
      );
    }

    attemptStore.delete(ip);
    await writeAuditLog('login_success', ip, email, { user_id: data.user.id });

    return NextResponse.json({
      ok: true,
      user: { id: data.user.id, email: data.user.email },
    });
  } catch {
    return NextResponse.json(
      { error: 'Impossible de traiter la demande.' },
      { status: 400 }
    );
  }
}
