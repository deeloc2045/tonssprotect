import { NextRequest, NextResponse } from 'next/server';
import { authenticateTakkitAccount } from '@/lib/takkit/accounts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const clientToken = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN?.trim();
  const environment =
    process.env.NEXT_PUBLIC_PADDLE_ENV?.trim() === 'production'
      ? 'production'
      : 'sandbox';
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

    // Crée ou vérifie le compte Takkit directement en mémoire/disque (sans auto-fetch HTTP)
    const authResult = await authenticateTakkitAccount(email, password, 'register');
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error ?? 'Vérification du compte impossible.' },
        { status: authResult.status ?? 409 }
      );
    }

    return NextResponse.json({
      provider: 'paddle',
      environment,
      client_token: clientToken,
      price_id: plan === 'monthly' ? priceMonthly : priceYearly,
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
