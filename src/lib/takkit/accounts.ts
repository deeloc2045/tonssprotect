import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const ACCOUNTS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-accounts.json');

export interface TakkitAccountRecord {
  email: string;
  salt: string;
  hash: string;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

export async function readTakkitAccounts(): Promise<Record<string, TakkitAccountRecord>> {
  try {
    return JSON.parse(await fs.readFile(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function writeTakkitAccounts(map: Record<string, TakkitAccountRecord>) {
  await fs.writeFile(ACCOUNTS_FILE, JSON.stringify(map, null, 2), 'utf8');
}

export async function authenticateTakkitAccount(
  email: string,
  password: string,
  mode: 'login' | 'register'
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const accounts = await readTakkitAccounts();
  const existing = accounts[email];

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
    accounts[email] = { email, salt, hash: hashPassword(password, salt) };
    await writeTakkitAccounts(accounts);
    return { ok: true };
  }

  if (!existing) {
    return {
      ok: false,
      status: 401,
      error: 'Aucun compte Takkit trouvé avec cet e-mail.',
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
