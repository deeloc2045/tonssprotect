export type TakkitPlanKey = 'trial_7d' | 'monthly' | 'yearly';
export type TakkitDeviceType = 'computer' | 'mobile';

export interface BoundTakkitDevice {
  device_id: string;
  device_type: TakkitDeviceType;
  platform: string;
  bound_at: string;
}

export const TAKKIT_PLAN_QUOTAS: Record<
  TakkitPlanKey,
  {
    label: string;
    computers: number;
    mobiles: number;
    total: number;
    summary: string;
  }
> = {
  trial_7d: {
    label: '7 jours gratuits',
    computers: 1,
    mobiles: 1,
    total: 1,
    summary: '1 terminal parmi ordinateur ou portable',
  },
  monthly: {
    label: 'Abonnement Mensuel',
    computers: 1,
    mobiles: 1,
    total: 2,
    summary: '1 ordinateur + 1 portable',
  },
  yearly: {
    label: 'Abonnement Annuel',
    computers: 2,
    mobiles: 1,
    total: 3,
    summary: '2 ordinateurs + 1 portable',
  },
};

export function checkDeviceQuota(
  plan: TakkitPlanKey,
  existing: BoundTakkitDevice[],
  deviceId: string,
  deviceType: TakkitDeviceType
): { allowed: boolean; reason?: string } {
  if (existing.some((d) => d.device_id === deviceId)) {
    return { allowed: true };
  }

  const quota = TAKKIT_PLAN_QUOTAS[plan];
  if (existing.length >= quota.total) {
    return {
      allowed: false,
      reason: `Limite d’appareils atteinte pour ${quota.label} (${quota.summary}).`,
    };
  }

  if (plan !== 'trial_7d') {
    const computersCount = existing.filter((d) => d.device_type === 'computer').length;
    const mobilesCount = existing.filter((d) => d.device_type === 'mobile').length;

    if (deviceType === 'computer' && computersCount >= quota.computers) {
      return {
        allowed: false,
        reason: `Limite atteinte : votre ${quota.label} autorise ${quota.computers} ordinateur(s) maximum.`,
      };
    }
    if (deviceType === 'mobile' && mobilesCount >= quota.mobiles) {
      return {
        allowed: false,
        reason: `Limite atteinte : votre ${quota.label} autorise ${quota.mobiles} portable maximum.`,
      };
    }
  }

  return { allowed: true };
}
