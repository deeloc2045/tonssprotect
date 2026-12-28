import { NextRequest, NextResponse } from 'next/server';
import { Environment, Paddle } from '@paddle/paddle-node-sdk';
import { authenticateTakkitAccount } from '@/lib/takkit/accounts';
import { getServerPlanPricing } from '@/lib/takkit/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const clientToken = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN?.trim();
  const apiKey = process.env.PADDLE_API_KEY?.trim();
  const priceMonthly = process.env.NEXT_PUBLIC_PADDLE_PRICE_MONTHLY?.trim();
  const priceYearly = process.env.NEXT_PUBLIC_PADDLE_PRICE_YEARLY?.trim();

  if (!clientToken || !priceMonthly || !priceYearly) {
    return NextResponse.json(
      {
        error:
          'Le paiement Paddle est en cours de configuration (client token ou price ID manquant).',
      },
      { status: 503 }
    );
  }

  // Détection automatique sandbox/production selon le token Paddle (live_ = production, test_ = sandbox)
  const environment = clientToken.startsWith('live_')
    ? 'production'
    : clientToken.startsWith('test_')
      ? 'sandbox'
      : process.env.NEXT_PUBLIC_PADDLE_ENV?.trim() === 'production'
        ? 'production'
        : 'sandbox';

  try {
    const body = await req.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const plan = String(body?.plan ?? 'monthly');

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Veuillez saisir une adresse e-mail valide.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        {
          error:
            'Veuillez créer ou saisir un mot de passe (6 caractères min.) pour votre compte Takkit.',
        },
        { status: 400 }
      );
    }

    if (plan !== 'monthly' && plan !== 'yearly') {
      return NextResponse.json(
        { error: 'Formule de paiement invalide.' },
        { status: 400 }
      );
    }

    const authResult = await authenticateTakkitAccount(email, password, 'register');
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error ?? 'Vérification du compte impossible.' },
        { status: authResult.status ?? 409 }
      );
    }

    // Calcul du prix et de l'ID tarifaire uniquement sur le serveur depuis la base de données
    const serverPlan = await getServerPlanPricing(plan);
    const priceId = (
      serverPlan.paddle_price_id || (plan === 'monthly' ? priceMonthly : priceYearly)
    ).trim();
    if (!/^pri_[a-z0-9]{26}$/.test(priceId)) {
      return NextResponse.json(
        {
          error: `Paddle : le Price ID configuré ("${priceId}") est invalide. Copiez le vrai Price ID (pri_ suivi de 26 caractères) depuis Paddle Sandbox → Catalog → Products → Prices.`,
        },
        { status: 400 }
      );
    }

    let transactionId: string | undefined;

    if (apiKey) {
      try {
        const paddle = new Paddle(apiKey, {
          environment:
            environment === 'production'
              ? Environment.production
              : Environment.sandbox,
        });
        const txn = await paddle.transactions.create({
          items: [{ priceId, quantity: 1 }],
          customData: {
            email,
            plan,
            expected_amount_cents: serverPlan.amount_cents,
            expected_currency: serverPlan.currency,
          },
        });
        transactionId = txn.id;
      } catch (err: any) {
        const fieldErrors = Array.isArray(err?.errors)
          ? err.errors
              .map((e: any) => `${e.field ?? 'champ'}: ${e.message ?? ''}`)
              .join(' · ')
          : '';
        const detail =
          fieldErrors ||
          err?.detail ||
          err?.message ||
          'Erreur API Paddle lors de la création de transaction.';
        return NextResponse.json(
          { error: `Paddle (${environment}) : ${detail}` },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({
      provider: 'paddle',
      environment,
      client_token: clientToken,
      price_id: priceId,
      transaction_id: transactionId,
      email,
      plan,
    });
  } catch {
    return NextResponse.json(
      { error: 'Erreur lors de la préparation du paiement Paddle.' },
      { status: 400 }
    );
  }
}
