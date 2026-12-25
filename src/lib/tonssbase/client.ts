import { createBrowserClient } from '@supabase/ssr';

/**
 * Client TonssBase côté navigateur (Client Components).
 * Pointe vers votre instance TonssBase auto-hébergée.
 */
export function createTonssBaseBrowserClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_TONSSBASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_TONSSBASE_ANON_KEY;

  return createBrowserClient(url!, anonKey!);
}
