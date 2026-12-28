import { NextRequest, NextResponse } from 'next/server';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import { banBotIp } from '@/lib/takkit/lockdown';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const ua = req.headers.get('user-agent') ?? 'unknown';

  await banBotIp(ip);

  try {
    const admin = createTonssBaseAdminClient();
    await admin.from('audit_logs').insert({
      event_type: 'bot_trap_triggered',
      ip_address: ip,
      details: { user_agent: ua.slice(0, 200), path: req.nextUrl.pathname },
    });
  } catch {
    // ignore
  }

  return new NextResponse('403 Forbidden', {
    status: 403,
    headers: { 'X-Robots-Tag': 'noindex, nofollow, noarchive' },
  });
}
