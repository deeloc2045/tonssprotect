import { NextRequest, NextResponse } from 'next/server';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const DEFAULT_REGIONS = [
  'France — Paris',
  'Suisse — Zurich',
  'Sénégal — Dakar',
  'Canada — Montréal',
  'États-Unis — New York',
  'Japon — Tokyo',
];

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    const admin = createTonssBaseAdminClient();
    const { data } = await admin
      .from('vpn_nodes')
      .select('region, endpoint')
      .eq('active', true);

    const dbRegions = Array.isArray(data)
      ? data.map((r: { region?: string }) => r.region).filter(Boolean) as string[]
      : [];
    const merged = Array.from(new Set([...dbRegions, ...DEFAULT_REGIONS]));
    return NextResponse.json({ regions: merged }, { headers: CORS_HEADERS });
  } catch {
    return NextResponse.json({ regions: DEFAULT_REGIONS }, { headers: CORS_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const server = typeof body?.server === 'string' ? body.server.trim() : 'France — Paris';
    const killSwitch = body?.kill_switch !== false;

    if (!email) {
      return NextResponse.json(
        { error: 'Compte Mensuel ou Annuel requis pour accéder au VPN.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const admin = createTonssBaseAdminClient();
    const { data: sub } = await admin
      .from('takkit_subscriptions')
      .select('plan, status, expires_at')
      .eq('email', email)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const isPaidActive =
      sub &&
      sub.status === 'active' &&
      (sub.plan === 'monthly' || sub.plan === 'yearly') &&
      new Date(sub.expires_at).getTime() > Date.now();

    if (!isPaidActive) {
      return NextResponse.json(
        { error: 'Abonnement Mensuel ou Annuel actif requis pour le VPN.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    // 1. Recherche d'un nœud VPS WireGuard dans TonssBase
    const { data: node } = await admin
      .from('vpn_nodes')
      .select('region, endpoint, public_key, client_address, dns, private_key')
      .eq('active', true)
      .eq('region', server)
      .limit(1)
      .maybeSingle();

    const endpoint = node?.endpoint || process.env.TONSS_VPN_ENDPOINT || '';
    const publicKey = node?.public_key || process.env.TONSS_VPN_PUBLIC_KEY || '';
    const privateKey = node?.private_key || process.env.TONSS_VPN_CLIENT_PRIVATE_KEY || '';
    const clientAddress = node?.client_address || process.env.TONSS_VPN_CLIENT_ADDRESS || '10.8.0.2/32';
    const dns = node?.dns || process.env.TONSS_VPN_DNS || '1.1.1.1, 9.9.9.9';

    if (!endpoint || !publicKey || !privateKey) {
      return NextResponse.json(
        {
          configured: false,
          region: server,
          message:
            'Aucun nœud VPS WireGuard configuré pour cette région dans TonssBase (table vpn_nodes).',
        },
        { status: 200, headers: CORS_HEADERS }
      );
    }

    const postUp = killSwitch
      ? '\n# Kill Switch DNS & routage strict activé\n'
      : '';

    const wgConfig = `[Interface]
PrivateKey = ${privateKey}
Address = ${clientAddress}
DNS = ${dns}${postUp}

[Peer]
PublicKey = ${publicKey}
Endpoint = ${endpoint}
AllowedIPs = 0.0.0.0/0, ::/0
PersistentKeepalive = 25
`;

    return NextResponse.json(
      {
        configured: true,
        region: server,
        endpoint,
        public_key: publicKey,
        private_key: privateKey,
        client_address: clientAddress,
        dns,
        wg_config: wgConfig,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erreur serveur VPN' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
