import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient, createTonssBaseServerClient } from '@/lib/tonssbase/server';
import { getLockdownState } from '@/lib/takkit/lockdown';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REPORTS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-reports.json');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

interface TakkitReportRecord {
  id: string;
  device_id: string;
  email: string | null;
  platform: string;
  scan_mode: string;
  target: string;
  scanned_count: number;
  threats_count: number;
  findings: Array<{ name: string; path?: string; threat_name: string; risk?: string }>;
  created_at: string;
}

async function readFallbackReports(): Promise<TakkitReportRecord[]> {
  try {
    return JSON.parse(await fs.readFile(REPORTS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

async function writeFallbackReports(list: TakkitReportRecord[]) {
  await fs.writeFile(REPORTS_FILE, JSON.stringify(list.slice(0, 200), null, 2), 'utf8');
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  const lockState = await getLockdownState();
  if (lockState.locked) {
    return NextResponse.json({ error: 'Administration verrouillée.' }, { status: 423 });
  }

  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  }

  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('takkit_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (!error && Array.isArray(data)) {
      return NextResponse.json({ reports: data });
    }
  } catch {
    // fallback
  }

  const reports = await readFallbackReports();
  return NextResponse.json({ reports });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const deviceId = String(body?.device_id ?? '').trim().slice(0, 120);
    if (!deviceId) {
      return NextResponse.json(
        { error: 'Identifiant appareil requis.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const record: TakkitReportRecord = {
      id: crypto.randomUUID(),
      device_id: deviceId,
      email: body?.email ? String(body.email).trim().toLowerCase().slice(0, 160) : null,
      platform: String(body?.platform ?? 'macos').slice(0, 30),
      scan_mode: String(body?.scan_mode ?? 'Rapide').slice(0, 30),
      target: String(body?.target ?? 'Système').slice(0, 200),
      scanned_count: Math.max(0, Number(body?.scanned_count ?? 0)),
      threats_count: Math.max(0, Number(body?.threats_count ?? 0)),
      findings: Array.isArray(body?.findings) ? body.findings.slice(0, 50) : [],
      created_at: new Date().toISOString(),
    };

    try {
      const admin = createTonssBaseAdminClient();
      await admin.from('takkit_reports').insert({
        device_id: record.device_id,
        email: record.email,
        platform: record.platform,
        scan_mode: record.scan_mode,
        target: record.target,
        scanned_count: record.scanned_count,
        threats_count: record.threats_count,
        findings: record.findings,
      });
    } catch {
      // fallback
    }

    const fallback = await readFallbackReports();
    await writeFallbackReports([record, ...fallback]);

    return NextResponse.json({ ok: true, id: record.id }, { headers: CORS_HEADERS });
  } catch {
    return NextResponse.json(
      { error: 'Impossible d’enregistrer le rapport.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const lockState = await getLockdownState();
  if (lockState.locked) {
    return NextResponse.json({ error: 'Administration verrouillée.' }, { status: 423 });
  }

  const supabase = await createTonssBaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id');
  const clearAll = req.nextUrl.searchParams.get('all') === '1';

  try {
    const admin = createTonssBaseAdminClient();
    if (clearAll) {
      await admin.from('takkit_reports').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    } else if (id) {
      await admin.from('takkit_reports').delete().eq('id', id);
    }
  } catch {
    // ignore
  }

  const fallback = await readFallbackReports();
  if (clearAll) {
    await writeFallbackReports([]);
  } else if (id) {
    await writeFallbackReports(fallback.filter((r) => r.id !== id));
  }

  return NextResponse.json({ ok: true });
}
