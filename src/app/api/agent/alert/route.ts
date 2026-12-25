import { NextRequest, NextResponse } from 'next/server';
import { authenticateAgent } from '@/lib/auth/agent-auth';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';
import type { AlertSeverity } from '@/types/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_SEVERITIES = new Set<AlertSeverity>([
  'critical',
  'high',
  'medium',
  'low',
  'info',
]);

const VALID_CATEGORIES = new Set([
  'ssl',
  'headers',
  'port',
  'malware',
  'intrusion',
  'auth',
  'system',
]);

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

    const severity: AlertSeverity = VALID_SEVERITIES.has(body?.severity)
      ? body.severity
      : 'high';
    const category = VALID_CATEGORIES.has(body?.category)
      ? String(body.category)
      : 'system';

    const title = String(body?.title ?? '').trim().slice(0, 200);
    const description = String(body?.description ?? '').trim().slice(0, 2000);
    const sourceIp =
      typeof body?.source_ip === 'string' && body.source_ip.trim()
        ? body.source_ip.trim()
        : null;
    const filePath =
      typeof body?.file_path === 'string' && body.file_path.trim()
        ? body.file_path.trim().slice(0, 500)
        : null;

    if (!title || !description) {
      return NextResponse.json(
        { error: 'Les champs title et description sont obligatoires.' },
        { status: 400 }
      );
    }

    const admin = createTonssBaseAdminClient();
    const alertStatus = category === 'malware' ? 'quarantined' : 'open';

    const { data: alert, error: alertError } = await admin
      .from('security_alerts')
      .insert({
        agent_id: agent.id,
        severity,
        category,
        title: `[${agent.hostname}] ${title}`,
        description,
        source_ip: sourceIp,
        file_path: filePath,
        status: alertStatus,
      })
      .select('id, status, created_at')
      .single();

    if (alertError) {
      return NextResponse.json(
        { error: 'Erreur lors de l’enregistrement de l’alerte.', details: alertError.message },
        { status: 500 }
      );
    }

    // Met à jour l'état de l'agent en cas de malware détecté
    if (category === 'malware') {
      await admin
        .from('server_agents')
        .update({
          clamav_status: 'infected',
          status: 'warning',
          updated_at: new Date().toISOString(),
        })
        .eq('id', agent.id);
    }

    // Enregistre l'IP attaquante dans banned_ips si remontée par Fail2Ban
    if (sourceIp && category === 'intrusion') {
      await admin.from('banned_ips').upsert(
        {
          ip_address: sourceIp,
          reason: title,
          source: 'fail2ban',
          agent_id: agent.id,
          is_active: true,
        },
        { onConflict: 'ip_address', ignoreDuplicates: true }
      );
    }

    return NextResponse.json({
      ok: true,
      alert,
    });
  } catch (err) {
    console.error('Erreur /api/agent/alert:', err);
    return NextResponse.json(
      { error: 'Requête JSON invalide ou erreur interne.' },
      { status: 400 }
    );
  }
}
