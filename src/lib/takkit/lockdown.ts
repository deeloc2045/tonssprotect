import { readTonssBaseDoc, writeTonssBaseDoc } from '@/lib/takkit/store';

const LOCKDOWN_EVENT = 'takkit_admin_lockdown';
const LOCKDOWN_CACHE = 'tonssprotect-admin-lockdown.json';
const BANNED_BOTS_EVENT = 'takkit_banned_bots';
const BANNED_BOTS_CACHE = 'tonssprotect-banned-bots.json';

export interface LockdownState {
  locked: boolean;
  locked_at: string | null;
  unlocked_at: string | null;
  reason: string | null;
}

const DEFAULT_LOCKDOWN: LockdownState = {
  locked: false,
  locked_at: null,
  unlocked_at: null,
  reason: null,
};

export async function getLockdownState(): Promise<LockdownState> {
  const state = await readTonssBaseDoc<LockdownState>(
    LOCKDOWN_EVENT,
    LOCKDOWN_CACHE,
    DEFAULT_LOCKDOWN
  );
  return { ...DEFAULT_LOCKDOWN, ...state };
}

export async function setLockdownState(locked: boolean, reason?: string): Promise<LockdownState> {
  const prev = await getLockdownState();
  const next: LockdownState = {
    locked,
    locked_at: locked ? new Date().toISOString() : prev.locked_at,
    unlocked_at: locked ? prev.unlocked_at : new Date().toISOString(),
    reason: locked ? (reason ?? 'Verrouillage d’urgence activé') : null,
  };
  await writeTonssBaseDoc(LOCKDOWN_EVENT, LOCKDOWN_CACHE, next).catch(() => {});
  return next;
}

export async function isBotIpBanned(ip: string): Promise<boolean> {
  if (!ip || ip === 'unknown') return false;
  const doc = await readTonssBaseDoc<{ ips: string[] }>(
    BANNED_BOTS_EVENT,
    BANNED_BOTS_CACHE,
    { ips: [] }
  );
  return Array.isArray(doc?.ips) && doc.ips.includes(ip);
}

export async function banBotIp(ip: string): Promise<void> {
  if (!ip || ip === 'unknown') return;
  const doc = await readTonssBaseDoc<{ ips: string[] }>(
    BANNED_BOTS_EVENT,
    BANNED_BOTS_CACHE,
    { ips: [] }
  );
  const ips = Array.isArray(doc?.ips) ? [...doc.ips] : [];
  if (!ips.includes(ip)) {
    ips.push(ip);
    await writeTonssBaseDoc(BANNED_BOTS_EVENT, BANNED_BOTS_CACHE, { ips }).catch(() => {});
  }
}
