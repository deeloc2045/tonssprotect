import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

/**
 * Lit un document JSON persistant dans TonssBase (`public.audit_logs`, clé `event_type`),
 * avec cache local en `/tmp` uniquement en secours si TonssBase est inaccessible.
 */
export async function readTonssBaseDoc<T>(
  eventType: string,
  cacheFileName: string,
  defaultValue: T
): Promise<T> {
  const cachePath = path.join(os.tmpdir(), cacheFileName);

  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('audit_logs')
      .select('details')
      .eq('event_type', eventType)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data?.details && typeof data.details === 'object') {
      const value = data.details as T;
      await fs.writeFile(cachePath, JSON.stringify(value, null, 2), 'utf8').catch(() => {});
      return value;
    }
  } catch {
    // Fallback cache local si TonssBase indisponible
  }

  try {
    const raw = await fs.readFile(cachePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

/**
 * Enregistre immédiatement un document JSON dans TonssBase (`public.audit_logs`, clé `event_type`)
 * et met à jour le cache local.
 */
export async function writeTonssBaseDoc<T>(
  eventType: string,
  cacheFileName: string,
  value: T,
  email?: string | null
): Promise<void> {
  const cachePath = path.join(os.tmpdir(), cacheFileName);
  await fs.writeFile(cachePath, JSON.stringify(value, null, 2), 'utf8').catch(() => {});

  const admin = createTonssBaseAdminClient();
  const { data: existing } = await admin
    .from('audit_logs')
    .select('id')
    .eq('event_type', eventType)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const now = new Date().toISOString();
  if (existing?.id) {
    const { error } = await admin
      .from('audit_logs')
      .update({
        email: email ?? null,
        details: value,
        created_at: now,
      })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await admin.from('audit_logs').insert({
      event_type: eventType,
      email: email ?? null,
      details: value,
    });
    if (error) throw error;
  }
}
