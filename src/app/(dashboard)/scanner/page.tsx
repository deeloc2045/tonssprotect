import { redirect } from 'next/navigation';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { Sidebar } from '@/components/layout/Sidebar';
import { ScannerClient } from '@/components/scanner/ScannerClient';
import type { Asset, ScanRecord } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ScannerPage() {
  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [assetsRes, latestScanRes] = await Promise.all([
    supabase
      .from('assets')
      .select('*')
      .order('last_scanned_at', { ascending: false, nullsFirst: false }),
    supabase
      .from('scans')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <div className="flex min-h-screen bg-[#07080a] text-zinc-100 soc-grid-bg">
      <Sidebar />
      <main className="flex-1 overflow-y-auto px-6 py-7 lg:px-10">
        <header className="mb-8 border-b border-[#232834] pb-6">
          <p className="font-mono text-xs tracking-widest text-[#EAB308] uppercase">
            Audit de surface d’attaque
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Scanner de Sites & Applications
          </h1>
        </header>

        <ScannerClient
          initialAssets={(assetsRes.data as Asset[]) ?? []}
          initialLatestScan={(latestScanRes.data as ScanRecord) ?? null}
        />
      </main>
    </div>
  );
}
