import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const LOCKDOWN_FILE = path.join(os.tmpdir(), 'tonssprotect-admin-lockdown.json');
const BANNED_BOTS_FILE = path.join(os.tmpdir(), 'tonssprotect-banned-bots.json');

export interface LockdownState {
  locked: boolean;
  locked_at: string | null;
  unlocked_at: string | null;
  reason: string | null;
}

export async function getLockdownState(): Promise<LockdownState> {
  try {
    const raw = await fs.readFile(LOCKDOWN_FILE, 'utf8');
    return JSON.parse(raw) as LockdownState;
  } catch {
    return { locked: false, locked_at: null, unlocked_at: null, reason: null };
  }
}

export async function setLockdownState(locked: boolean, reason?: string): Promise<LockdownState> {
  const prev = await getLockdownState();
  const next: LockdownState = {
    locked,
    locked_at: locked ? new Date().toISOString() : prev.locked_at,
    unlocked_at: locked ? prev.unlocked_at : new Date().toISOString(),
    reason: locked ? (reason ?? 'Verrouillage d’urgence activé') : null,
  };
  await fs.writeFile(LOCKDOWN_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export async function isBotIpBanned(ip: string): Promise<boolean> {
  if (!ip || ip === 'unknown') return false;
  try {
    const list = JSON.parse(await fs.readFile(BANNED_BOTS_FILE, 'utf8')) as string[];
    return Array.isArray(list) && list.includes(ip);
  } catch {
    return false;
  }
}

export async function banBotIp(ip: string): Promise<void> {
  if (!ip || ip === 'unknown') return;
  let list: string[] = [];
  try {
    list = JSON.parse(await fs.readFile(BANNED_BOTS_FILE, 'utf8')) as string[];
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  if (!list.includes(ip)) {
    list.push(ip);
    await fs.writeFile(BANNED_BOTS_FILE, JSON.stringify(list, null, 2), 'utf8');
  }
}
