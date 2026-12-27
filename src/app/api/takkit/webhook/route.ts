import { NextRequest, NextResponse } from 'next/server';
import { Environment, EventName, Paddle } from '@paddle/paddle-node-sdk';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FALLBACK_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-subscriptions.json');

async function saveSubscription(
  email: string,
  plan: 'monthly' | 'yearly',
  status: 'active' | 'cancelled'
) {
  const days = plan === 'yearly' ? 365 : 30;
  const expiresAt =
    status === 'active'
      ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
      : new Date(Date.now() - 86_400_000).toISOString();
  const deviceId = `web-${email}`;

  const record = {
    email,
    device_id: deviceId,
    plan,
    status,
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

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const apiKey = process.env.PADDLE_API_KEY?.trim() || 'paddle_placeholder';
  const webhookSecret = process.env.PADDLE_WEBHOOK_SECRET?.trim() ?? '';
  const sigHeader = req.headers.get('paddle-signature') ?? '';

  try {
    const env =
      process.env.NEXT_PUBLIC_PADDLE_ENV?.trim() === 'production'
        ? Environment.production
        : Environment.sandbox;
    const paddle = new Paddle(apiKey, { environment: env });

    let eventData: any;
    if (webhookSecret && sigHeader) {
      eventData = await paddle.webhooks.unmarshal(rawBody, webhookSecret, sigHeader);
    } else if (!webhookSecret) {
      eventData = JSON.parse(rawBody);
    } else {
      return NextResponse.json({ error: 'Signature Paddle manquante.' }, { status: 400 });
    }

    const eventType = eventData?.eventType ?? eventData?.event_type;
    const data = eventData?.data ?? {};
    const customData = data?.customData ?? data?.custom_data ?? {};
    const email = String(customData?.email ?? '').trim().toLowerCase();
    const plan = customData?.plan === 'yearly' ? 'yearly' : 'monthly';

    if (
      email &&
      (eventType === EventName.TransactionCompleted ||
        eventType === EventName.SubscriptionActivated ||
        eventType === EventName.SubscriptionUpdated ||
        eventType === 'transaction.completed' ||
        eventType === 'subscription.activated')
    ) {
      await saveSubscription(email, plan, 'active');
    } else if (
      email &&
      (eventType === EventName.SubscriptionCanceled || eventType === 'subscription.canceled')
    ) {
      await saveSubscription(email, plan, 'cancelled');
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: 'Webhook Paddle invalide.' }, { status: 400 });
  }
}
