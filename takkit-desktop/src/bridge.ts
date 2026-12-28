import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen as tauriListen, type UnlistenFn } from '@tauri-apps/api/event';
import { open as tauriOpen } from '@tauri-apps/plugin-dialog';

interface AndroidBridge {
  callAsync: (callId: number, cmd: string, argsJson: string) => void;
}

declare global {
  interface Window {
    TakkitAndroid?: AndroidBridge;
    __takkitAndroidResolve?: (callId: number, ok: boolean, payloadJson: string) => void;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function isAndroidRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.TakkitAndroid);
}

export function getClientDeviceType(): 'mobile' | 'computer' {
  return isAndroidRuntime() ? 'mobile' : 'computer';
}

export function getClientPlatform(): 'android' | 'windows' | 'macos' {
  if (isAndroidRuntime()) return 'android';
  if (typeof navigator !== 'undefined' && navigator.platform.toLowerCase().includes('win')) {
    return 'windows';
  }
  return 'macos';
}

let nextAndroidCallId = 1;
const pendingAndroidCalls = new Map<
  number,
  { resolve: (val: unknown) => void; reject: (err: Error) => void }
>();

if (typeof window !== 'undefined') {
  window.__takkitAndroidResolve = (callId: number, ok: boolean, payloadJson: string) => {
    const entry = pendingAndroidCalls.get(callId);
    if (!entry) return;
    pendingAndroidCalls.delete(callId);
    try {
      const parsed = payloadJson ? JSON.parse(payloadJson) : null;
      if (ok) {
        entry.resolve(parsed);
      } else {
        entry.reject(new Error(typeof parsed === 'string' ? parsed : parsed?.error ?? 'Erreur Android'));
      }
    } catch {
      if (ok) {
        entry.resolve(payloadJson);
      } else {
        entry.reject(new Error(payloadJson || 'Erreur Android'));
      }
    }
  };
}

export async function invoke<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (isAndroidRuntime() && window.TakkitAndroid) {
    return new Promise<T>((resolve, reject) => {
      const callId = nextAndroidCallId++;
      pendingAndroidCalls.set(callId, {
        resolve: resolve as (val: unknown) => void,
        reject,
      });
      try {
        window.TakkitAndroid!.callAsync(callId, cmd, JSON.stringify(args ?? {}));
      } catch (err) {
        pendingAndroidCalls.delete(callId);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
  return tauriInvoke<T>(cmd, args);
}

export async function listen<T = unknown>(
  event: string,
  handler: (event: { payload: T }) => void
): Promise<UnlistenFn> {
  if (isTauriRuntime()) {
    return tauriListen<T>(event, handler);
  }
  return () => {};
}

export async function openDialog(options?: Record<string, unknown>): Promise<string | string[] | null> {
  if (isTauriRuntime()) {
    return tauriOpen(options as Parameters<typeof tauriOpen>[0]);
  }
  return null;
}
