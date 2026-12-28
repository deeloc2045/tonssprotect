import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export interface ServerPlanPricing {
  plan_key: 'monthly' | 'yearly';
  name: string;
  amount_cents: number;
  currency: string;
  paddle_price_id: string | null;
}

const DEFAULT_PLANS: Record<'monthly' | 'yearly', ServerPlanPricing> = {
  monthly: {
    plan_key: 'monthly',
    name: 'Takkit Abonnement Mensuel',
    amount_cents: 499,
    currency: 'EUR',
    paddle_price_id: process.env.NEXT_PUBLIC_PADDLE_PRICE_MONTHLY?.trim() || null,
  },
  yearly: {
    plan_key: 'yearly',
    name: 'Takkit Abonnement Annuel',
    amount_cents: 3999,
    currency: 'EUR',
    paddle_price_id: process.env.NEXT_PUBLIC_PADDLE_PRICE_YEARLY?.trim() || null,
  },
};

export async function getServerPlanPricing(
  planKey: 'monthly' | 'yearly'
): Promise<ServerPlanPricing> {
  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('takkit_plans')
      .select('plan_key, name, amount_cents, currency, paddle_price_id, active')
      .eq('plan_key', planKey)
      .eq('active', true)
      .maybeSingle();

    if (!error && data && typeof data.amount_cents === 'number' && data.amount_cents > 0) {
      return {
        plan_key: planKey,
        name: String(data.name || DEFAULT_PLANS[planKey].name),
        amount_cents: data.amount_cents,
        currency: String(data.currency || 'EUR').toUpperCase(),
        paddle_price_id:
          data.paddle_price_id || DEFAULT_PLANS[planKey].paddle_price_id,
      };
    }
  } catch {
    // fallback sécurisé côté serveur (jamais côté client)
  }

  return DEFAULT_PLANS[planKey];
}
