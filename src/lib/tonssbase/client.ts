import { createBrowserClient } from '@supabase/ssr';
import { createTonssbaseClient } from '@tonssbase/tonssbase-js';

function getPublicTonssBaseEnv() {
  const url =
    process.env.NEXT_PUBLIC_TONSSBASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_TONSSBASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Variables TonssBase manquantes : NEXT_PUBLIC_TONSSBASE_URL et NEXT_PUBLIC_TONSSBASE_ANON_KEY.'
    );
  }

  return { url, anonKey };
}

/**
 * Client TonssBase côté navigateur compatible SSR cookies (Next.js App Router).
 */
export function createTonssBaseBrowserClient() {
  const { url, anonKey } = getPublicTonssBaseEnv();
  return createBrowserClient(url, anonKey, {
    global: {
      headers: {
        'x-client-info': 'tonssbase-js/1.0.0',
      },
    },
  });
}

/**
 * Client SDK direct @tonssbase/tonssbase-js pour appels côté client.
 */
export function createDirectTonssBaseClient() {
  const { url, anonKey } = getPublicTonssBaseEnv();
  return createTonssbaseClient(url, anonKey);
}
