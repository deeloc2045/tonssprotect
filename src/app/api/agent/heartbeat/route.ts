import { NextRequest, NextResponse } from 'next/server';
import { authenticateAgent } from '@/lib/auth/agent-auth';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import type { ClamAvStatus } from '@/types/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_CLAMAV_STATUSES = new Set<ClamAvStatus>([
  'clean',
  'infected',
  'scanning',
  'error',
  'unknown',
]);

function clampPercent(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num * 100) / 100));
}

export async function POST(req: NextRequest) {
  try {
    const agent = await authenticateAgent(req);
    if (!agent) {
      return NextResponse.json(
        { error: 'Clé API agent invalide ou manquante.' },
        { status: 401 }
      );
    }

    const body = await req.json();

    const cpuUsage = clampPercent(body?.cpu_usage);
    const ramUsage = clampPercent(body?.ram_usage);
    const diskUsage = clampPercent(body?.disk_usage);
    const fail2banBannedCount = Math.max(
      0,
      Math.floor(Number(body?.fail2ban_banned_count ?? 0) || 0)
    );

    const rawClamStatus = String(body?.clamav_status ?? 'unknown') as ClamAvStatus;
    const clamavStatus: ClamAvStatus = VALID_CLAMAV_STATUSES.has(rawClamStatus)
      ? rawClamStatus
      : 'unknown';

    const status =
      clamavStatus === 'infected' ||
      cpuUsage >= 90 ||
      ramUsage >= 90 ||
      diskUsage >= 90
        ? 'warning'
        : 'online';

    const nowIso = new Date().toISOString();
    const admin = createTonssBaseAdminClient();

    const updatePayload: Record<string, unknown> = {
      status,
      cpu_usage: cpuUsage,
      ram_usage: ramUsage,
      disk_usage: diskUsage,
      fail2ban_banned_count: fail2banBannedCount,
      clamav_status: clamavStatus,
      last_heartbeat_at: nowIso,
      updated_at: nowIso,
    };

    if (typeof body?.os_info === 'string' && body.os_info.trim()) {
      updatePayload.os_info = body.os_info.trim().slice(0, 120);
    }
    if (typeof body?.clamav_last_scan === 'string' && body.clamav_last_scan) {
      updatePayload.clamav_last_scan = body.clamav_last_scan;
    }
    if (body?.metadata && typeof body.metadata === 'object') {
      updatePayload.metadata = body.metadata;
    }

    const { error } = await admin
      .from('server_agents')
      .update(updatePayload)
      .eq('id', agent.id);

    if (error) {
      return NextResponse.json(
        { error: 'Impossible de mettre à jour le statut de l’agent.', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      agent_id: agent.id,
      hostname: agent.hostname,
      status,
      received_at: nowIso,
    });
  } catch (err) {
    console.error('Erreur /api/agent/heartbeat:', err);
    return NextResponse.json(
      { error: 'Requête JSON invalide ou erreur interne.' },
      { status: 400 }
    );
  }
}
