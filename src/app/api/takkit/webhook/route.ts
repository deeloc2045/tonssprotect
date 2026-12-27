import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FALLBACK_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');

function verifyStripeSignature(payload: string, sigHeader: string, secret: string): boolean {
  const parts = sigHeader.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`, 'utf8')
    .digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const sigHeader = req.headers.get('stripe-signature') ?? '';

  if (webhookSecret && !verifyStripeSignature(rawBody, sigHeader, webhookSecret)) {
    return NextResponse.json({ error: 'Signature Stripe invalide.' }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody);
    if (event?.type === 'checkout.session.completed') {
      const session = event.data?.object ?? {};
      const email = String(
        session?.metadata?.email ?? session?.customer_details?.email ?? ''
      )
        .trim()
        .toLowerCase();
      const plan = session?.metadata?.plan === 'yearly' ? 'yearly' : 'monthly';
      const deviceId = String(session?.metadata?.device_id ?? `web-${email}`).trim();

      if (email) {
        const days = plan === 'yearly' ? 365 : 30;
        const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
        const record = {
          email,
          device_id: deviceId,
          plan,
          status: 'active',
          trial_used: true,
          trial_ends_at: null,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        };

        try {
          const admin = createTonssBaseAdminClient();
          await admin
            .from('takkit_subscriptions')
            .upsert(record, { onConflict: 'device_id' });
        } catch {
          // fallback JSON
        }

        try {
          const existing = JSON.parse(await fs.readFile(FALLBACK_FILE, 'utf8'));
          existing[deviceId] = record;
          await fs.writeFile(FALLBACK_FILE, JSON.stringify(existing, null, 2), 'utf8');
        } catch {
          await fs.writeFile(
            FALLBACK_FILE,
            JSON.stringify({ [deviceId]: record }, null, 2),
            'utf8'
          );
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: 'Webhook invalide.' }, { status: 400 });
  }
}
