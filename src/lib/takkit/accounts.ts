import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTonssBaseAdminClient } from '@/lib/tonssbase/server';

const ACCOUNTS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-accounts.json');

export interface TakkitAccountRecord {
  email: string;
  salt: string;
  hash: string;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

export async function readTakkitAccountsFallback(): Promise<Record<string, TakkitAccountRecord>> {
  try {
    return JSON.parse(await fs.readFile(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function writeTakkitAccountsFallback(map: Record<string, TakkitAccountRecord>) {
  await fs.writeFile(ACCOUNTS_FILE, JSON.stringify(map, null, 2), 'utf8');
}

async function findAccountInDb(email: string): Promise<TakkitAccountRecord | null> {
  try {
    const admin = createTonssBaseAdminClient();
    const { data, error } = await admin
      .from('takkit_accounts')
      .select('email, password_salt, password_hash')
      .eq('email', email)
      .maybeSingle();
    if (!error && data) {
      return {
        email: data.email,
        salt: data.password_salt,
        hash: data.password_hash,
      };
    }
  } catch {
    // ignore if table not migrated yet
  }
  return null;
}

async function insertAccountInDb(record: TakkitAccountRecord): Promise<boolean> {
  try {
    const admin = createTonssBaseAdminClient();
    const { error } = await admin.from('takkit_accounts').insert({
      email: record.email,
      password_salt: record.salt,
      password_hash: record.hash,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function authenticateTakkitAccount(
  email: string,
  password: string,
  mode: 'login' | 'register'
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const normalized = email.trim().toLowerCase();

  // 1. Vérifier d'abord dans la base de données TonssBase, puis fallback local
  let existing = await findAccountInDb(normalized);
  const fallbackMap = await readTakkitAccountsFallback();
  if (!existing && fallbackMap[normalized]) {
    existing = fallbackMap[normalized];
  }

  if (mode === 'register') {
    if (existing) {
      const expected = hashPassword(password, existing.salt);
      if (expected !== existing.hash) {
        return {
          ok: false,
          status: 409,
          error: 'Un compte existe déjà avec cet e-mail (mot de passe incorrect).',
        };
      }
      return { ok: true };
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const newRecord: TakkitAccountRecord = {
      email: normalized,
      salt,
      hash: hashPassword(password, salt),
    };

    await insertAccountInDb(newRecord);
    fallbackMap[normalized] = newRecord;
    await writeTakkitAccountsFallback(fallbackMap);
    return { ok: true };
  }

  if (!existing) {
    return {
      ok: false,
      status: 401,
      error: 'Aucun compte inscrit trouvé avec cet e-mail.',
    };
  }

  if (hashPassword(password, existing.salt) !== existing.hash) {
    return {
      ok: false,
      status: 401,
      error: 'Mot de passe incorrect.',
    };
  }

  return { ok: true };
}

export async function takkitAccountExists(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const inDb = await findAccountInDb(normalized);
  if (inDb) return true;
  const fallbackMap = await readTakkitAccountsFallback();
  return Boolean(fallbackMap[normalized]);
}

export async function updateTakkitAccountPassword(
  email: string,
  newPassword: string
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPassword, salt);

  try {
    const admin = createTonssBaseAdminClient();
    await admin
      .from('takkit_accounts')
      .update({
        password_salt: salt,
        password_hash: hash,
        updated_at: new Date().toISOString(),
      })
      .eq('email', normalized);
  } catch {
    // fallback
  }

  const fallbackMap = await readTakkitAccountsFallback();
  fallbackMap[normalized] = { email: normalized, salt, hash };
  await writeTakkitAccountsFallback(fallbackMap);
  return true;
}
