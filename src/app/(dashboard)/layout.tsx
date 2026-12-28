import type { ReactNode } from 'react';
import { getLockdownState } from '@/lib/takkit/lockdown';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const lockState = await getLockdownState();

  if (lockState.locked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090B10] px-6 text-center text-[#F8FAFC]">
        <div className="glass-elevated max-w-md rounded-2xl border border-red-500/40 p-8">
          <h1 className="text-lg font-bold text-red-400">
            Administration verrouillée par sécurité
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-300">
            Toutes les sessions ont été déconnectées et toute modification est refusée jusqu’à la réouverture manuelle avec la clé d’urgence.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
