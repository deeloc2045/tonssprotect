import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

export interface AuthenticatedAgent {
  id: string;
  hostname: string;
  ip_address: string;
}

/**
 * Authentifie un agent VPS via le header `x-tonss-api-key`
 * en comparant son empreinte SHA-256 avec `server_agents.api_key_hash`.
 */
export async function authenticateAgent(
  req: NextRequest
): Promise<AuthenticatedAgent | null> {
  const rawKey = req.headers.get('x-tonss-api-key')?.trim();
  if (!rawKey || rawKey.length < 32) {
    return null;
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const admin = createTonssBaseAdminClient();

  const { data: agent, error } = await admin
    .from('server_agents')
    .select('id, hostname, ip_address, api_key_hash')
    .eq('api_key_hash', keyHash)
    .single();

  if (error || !agent) {
    if (error) {
      console.error('[agent-auth] TonssBase query error:', error.message);
    } else {
      console.warn('[agent-auth] No agent found for hash prefix:', keyHash.slice(0, 8));
    }
    return null;
  }

  // Vérification en temps constant sur le hash hexadécimal
  const a = Buffer.from(agent.api_key_hash, 'utf8');
  const b = Buffer.from(keyHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  return {
    id: agent.id,
    hostname: agent.hostname,
    ip_address: agent.ip_address,
  };
}
