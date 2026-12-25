import { redirect } from 'next/navigation';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { Sidebar } from '@/components/layout/Sidebar';
import { QuarantineClient } from '@/components/quarantine/QuarantineClient';
import type { BannedIp, SecurityAlert } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function QuarantinePage() {
  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [bannedRes, alertsRes] = await Promise.all([
    supabase
      .from('banned_ips')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('security_alerts')
      .select('*')
      .in('status', ['open', 'quarantined', 'resolved'])
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  return (
    <div className="flex min-h-screen bg-[#07080a] text-zinc-100 soc-grid-bg">
      <Sidebar />
      <main className="flex-1 overflow-y-auto px-6 py-7 lg:px-10">
        <header className="mb-8 border-b border-[#232834] pb-6">
          <p className="font-mono text-xs tracking-widest text-red-400 uppercase">
            Réponse aux incidents
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Quarantaine & Actions rapides
          </h1>
        </header>

        <QuarantineClient
          initialBannedIps={(bannedRes.data as BannedIp[]) ?? []}
          initialAlerts={(alertsRes.data as SecurityAlert[]) ?? []}
        />
      </main>
    </div>
  );
}
