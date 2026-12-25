import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createTonssbaseClient } from '@tonssbase/tonssbase-js';
import { cookies } from 'next/headers';

function getTonssBaseConfig() {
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
 * Client TonssBase côté serveur (Server Components & Route Handlers).
 * Utilise l'instance TonssBase (https://api.tonssbase.lunetonss.com) et respecte les politiques RLS.
 */
export async function createTonssBaseServerClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getTonssBaseConfig();

  return createServerClient(url, anonKey, {
    global: {
      headers: {
        'x-client-info': 'tonssbase-js/1.0.0',
      },
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Ignoré dans les Server Components en lecture seule
        }
      },
    },
  });
}

/**
 * Client Service Role TonssBase via @tonssbase/tonssbase-js
 * (uniquement côté serveur pour /api/agent/* et /api/takkit/check-hash).
 */
export function createTonssBaseAdminClient() {
  const { url } = getTonssBaseConfig();
  const serviceKey =
    process.env.TONSSBASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceKey) {
    throw new Error(
      'Clé service_role TonssBase manquante (TONSSBASE_SERVICE_ROLE_KEY).'
    );
  }

  return createTonssbaseClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
