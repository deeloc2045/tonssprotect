import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey) {
    return NextResponse.json(
      {
        error:
          'Le paiement par carte bancaire est en cours de configuration (clé Stripe manquante sur le serveur).',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const plan = String(body?.plan ?? 'monthly');
    const deviceId = String(body?.device_id ?? '').trim();

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Veuillez saisir une adresse e-mail valide.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Veuillez créer ou saisir un mot de passe (6 caractères min.) pour votre compte Takkit.' },
        { status: 400 }
      );
    }

    // Crée ou vérifie le compte Takkit avant le paiement Stripe
    const loginUrl = new URL('/api/takkit/login', req.url);
    const accRes = await fetch(loginUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, mode: 'register' }),
    });
    if (!accRes.ok) {
      const errData = await accRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: errData.error ?? 'Vérification du compte impossible.' },
        { status: accRes.status }
      );
    }

    if (plan !== 'monthly' && plan !== 'yearly') {
      return NextResponse.json(
        { error: 'Formule de paiement invalide.' },
        { status: 400 }
      );
    }

    const origin =
      req.headers.get('origin') ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'https://tonssprotect.tonssproduction.com';

    const params = new URLSearchParams();
    params.set('mode', 'subscription');
    params.set('payment_method_types[0]', 'card');
    params.set('customer_email', email);
    params.set(
      'success_url',
      `${origin}/takkit?paiement=succes&plan=${plan}&email=${encodeURIComponent(email)}#abonnements`
    );
    params.set('cancel_url', `${origin}/takkit?paiement=annule#abonnements`);
    params.set('subscription_data[trial_period_days]', '7');
    params.set('metadata[email]', email);
    params.set('metadata[plan]', plan);
    if (deviceId) {
      params.set('metadata[device_id]', deviceId);
    }

    const configuredPriceId =
      plan === 'monthly'
        ? process.env.STRIPE_PRICE_MONTHLY?.trim()
        : process.env.STRIPE_PRICE_YEARLY?.trim();

    if (configuredPriceId) {
      params.set('line_items[0][price]', configuredPriceId);
      params.set('line_items[0][quantity]', '1');
    } else {
      params.set('line_items[0][price_data][currency]', 'eur');
      params.set(
        'line_items[0][price_data][unit_amount]',
        plan === 'monthly' ? '499' : '3999'
      );
      params.set(
        'line_items[0][price_data][recurring][interval]',
        plan === 'monthly' ? 'month' : 'year'
      );
      params.set(
        'line_items[0][price_data][product_data][name]',
        plan === 'monthly'
          ? 'Takkit Antivirus — Abonnement Mensuel'
          : 'Takkit Antivirus — Abonnement Annuel'
      );
      params.set('line_items[0][quantity]', '1');
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = await stripeRes.json();
    if (!stripeRes.ok || !data?.url) {
      return NextResponse.json(
        {
          error:
            data?.error?.message ??
            'Impossible de créer la session de paiement Stripe.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ url: data.url, session_id: data.id });
  } catch {
    return NextResponse.json(
      { error: 'Erreur lors de la préparation du paiement par carte.' },
      { status: 400 }
    );
  }
}
