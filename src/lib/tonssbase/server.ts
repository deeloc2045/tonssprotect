import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

function getTonssBaseConfig() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_TONSSBASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_TONSSBASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Variables TonssBase manquantes : NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  return { url, anonKey };
}

/**
 * Client TonssBase côté serveur (Server Components & Route Handlers).
 * Utilise l'instance TonssBase auto-hébergée et respecte les politiques RLS.
 */
export async function createTonssBaseServerClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getTonssBaseConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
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
 * Client Service Role TonssBase (uniquement côté serveur pour les agents VPS
 * /api/agent/heartbeat et /api/agent/alert après validation de clé API).
 */
export function createTonssBaseAdminClient() {
  const { url } = getTonssBaseConfig();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.TONSSBASE_SERVICE_ROLE_KEY;

  if (!serviceKey) {
    throw new Error(
      'Clé service_role TonssBase manquante (SUPABASE_SERVICE_ROLE_KEY).'
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
