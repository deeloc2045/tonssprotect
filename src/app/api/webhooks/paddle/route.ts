import { NextResponse } from 'next/server';
import { Environment, Paddle } from '@paddle/paddle-node-sdk';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import { getServerPlanPricing } from '@/lib/takkit/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const apiKey = process.env.PADDLE_API_KEY?.trim();
  const secret = process.env.PADDLE_WEBHOOK_SECRET?.trim();

  if (!apiKey || !secret) {
    return NextResponse.json(
      { error: 'Configuration Paddle manquante.' },
      { status: 500 }
    );
  }

  const rawBody = await req.text();
  const signature = req.headers.get('paddle-signature') ?? '';

  if (!signature || !rawBody) {
    return NextResponse.json({ error: 'Requête invalide' }, { status: 400 });
  }

  try {
    const paddle = new Paddle(apiKey, {
      environment:
        process.env.NEXT_PUBLIC_PADDLE_ENV === 'production'
          ? Environment.production
          : Environment.sandbox,
    });

    const event = await paddle.webhooks.unmarshal(rawBody, secret, signature);
    const data = event.data as any;
    const userId = data?.customData?.user_id;
    const email = String(data?.customData?.email ?? '').trim().toLowerCase();
    const plan = data?.customData?.plan === 'yearly' ? 'yearly' : 'monthly';

    const tonssbaseAdmin = createTonssBaseAdminClient();

    if (
      userId &&
      (event.eventType === 'subscription.created' ||
        event.eventType === 'subscription.activated' ||
        event.eventType === 'subscription.updated' ||
        event.eventType === 'subscription.canceled' ||
        event.eventType === 'subscription.paused')
    ) {
      const { error } = await tonssbaseAdmin.from('subscriptions').upsert(
        {
          user_id: userId,
          provider: 'paddle',
          customer_id: data.customerId ?? null,
          subscription_id: data.id,
          variant_id: data.items?.[0]?.price?.id ?? null,
          status: data.status,
          current_period_end: data.currentBillingPeriod?.endsAt ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'subscription_id' }
      );

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    if (
      email &&
      (event.eventType === 'subscription.created' ||
        event.eventType === 'subscription.activated' ||
        event.eventType === 'subscription.updated' ||
        event.eventType === 'transaction.completed' ||
        event.eventType === 'subscription.canceled')
    ) {
      const isCancelled = event.eventType === 'subscription.canceled' || data?.status === 'canceled';

      // Vérification stricte du montant payé côté serveur avant de valider la commande
      if (!isCancelled && event.eventType === 'transaction.completed') {
        const serverPlan = await getServerPlanPricing(plan);
        const paidTotalRaw =
          data?.details?.totals?.grandTotal ??
          data?.details?.totals?.total ??
          data?.payments?.[0]?.amount ??
          null;
        const paidCurrency = String(
          data?.currencyCode ?? data?.details?.totals?.currencyCode ?? serverPlan.currency
        ).toUpperCase();

        if (paidTotalRaw !== null) {
          const paidCents = Number(paidTotalRaw);
          if (
            Number.isNaN(paidCents) ||
            paidCents < serverPlan.amount_cents ||
            paidCurrency !== serverPlan.currency
          ) {
            try {
              await tonssbaseAdmin.from('audit_logs').insert({
                event_type: 'payment_amount_mismatch',
                email,
                details: {
                  plan,
                  expected_cents: serverPlan.amount_cents,
                  expected_currency: serverPlan.currency,
                  paid_cents: paidCents,
                  paid_currency: paidCurrency,
                },
              });
            } catch {
              // ignore
            }
            return NextResponse.json(
              { error: 'Montant ou devise invalide : commande non validée.' },
              { status: 400 }
            );
          }
        }
      }

      const days = plan === 'yearly' ? 365 : 30;
      const expiresAt = isCancelled
        ? new Date(Date.now() - 86_400_000).toISOString()
        : data?.currentBillingPeriod?.endsAt ??
          new Date(Date.now() + days * 86_400_000).toISOString();

      try {
        await tonssbaseAdmin.from('takkit_subscriptions').upsert(
          {
            email,
            device_id: `web-${email}`,
            plan,
            status: isCancelled ? 'cancelled' : 'active',
            trial_used: true,
            trial_ends_at: null,
            expires_at: expiresAt,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'device_id' }
        );
      } catch {
        // ignore if takkit_subscriptions not yet migrated
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Signature Paddle invalide' },
      { status: 401 }
    );
  }
}
