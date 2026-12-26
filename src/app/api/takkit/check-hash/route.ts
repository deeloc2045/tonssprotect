import { NextRequest, NextResponse } from 'next/server';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SHA256_REGEX = /^[a-f0-9]{64}$/;

// Signature standard de test antivirus EICAR (SHA-256)
const EICAR_SHA256 =
  '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

async function checkSha256(rawHash: string) {
  const sha256 = rawHash.trim().toLowerCase();

  if (!SHA256_REGEX.test(sha256)) {
    return NextResponse.json(
      { error: 'Format SHA-256 invalide (64 caractères hexadécimaux requis).' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  // Vérification rapide locale EICAR
  if (sha256 === EICAR_SHA256) {
    return NextResponse.json(
      {
        status: 'malicious',
        threat_name: 'EICAR-Test-File (Signature de test)',
        severity: 'medium',
      },
      { headers: CORS_HEADERS }
    );
  }

  const admin = createTonssBaseAdminClient();
  const { data: threat, error } = await admin
    .from('known_threats')
    .select('threat_name, severity, category')
    .eq('sha256_hash', sha256)
    .maybeSingle();

  if (error) {
    console.error('Erreur lecture known_threats:', error.message);
    return NextResponse.json(
      { error: 'Erreur lors de la vérification de la signature.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  if (threat) {
    return NextResponse.json(
      {
        status: 'malicious',
        threat_name: threat.threat_name,
        severity: threat.severity,
        category: threat.category,
      },
      { headers: CORS_HEADERS }
    );
  }

  return NextResponse.json({ status: 'clean' }, { headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const hash = String(body?.sha256 ?? body?.hash ?? '');
    return await checkSha256(hash);
  } catch {
    return NextResponse.json(
      { error: 'Corps JSON invalide.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}

export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get('sha256') ?? '';
  return await checkSha256(hash);
}
