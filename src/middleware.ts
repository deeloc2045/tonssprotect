import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const RAW_SECRET =
  process.env.ADMIN_SECRET_PATH ||
  process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH ||
  process.env.VITE_ADMIN_SECRET_PATH ||
  '/gestion-tonssbase-9k4x7m2q';

const ADMIN_SECRET_PATH = RAW_SECRET.startsWith('/') ? RAW_SECRET : `/${RAW_SECRET}`;

const TRAP_PREFIXES = [
  '/admin',
  '/wp-admin',
  '/wp-login.php',
  '/dashboard',
  '/login-admin',
  '/login',
];

const COPIER_BOT_SIGNATURES = [
  'httrack',
  'webcopier',
  'sitesucker',
  'offline explorer',
  'teleport',
  'archiver',
  'wget/',
];

function notFoundResponse() {
  return new NextResponse('404 Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ua = (request.headers.get('user-agent') ?? '').toLowerCase();

  // 0. Blocage des robots aspirateurs / copieurs de site
  if (COPIER_BOT_SIGNATURES.some((sig) => ua.includes(sig))) {
    return new NextResponse('403 Forbidden', { status: 403 });
  }

  // 1. Blocage immédiat (404 neutre) des routes prévisibles / scanners
  if (
    TRAP_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return notFoundResponse();
  }

  // 2. Routes publiques ou authentifiées par clé API / Paddle / Sécurité
  if (
    pathname.startsWith('/api/agent/') ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/takkit/') ||
    pathname.startsWith('/api/webhooks/') ||
    pathname.startsWith('/api/trap') ||
    pathname.startsWith('/api/security/lockdown') ||
    pathname.startsWith('/takkit') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/refunds') ||
    pathname.startsWith('/downloads/')
  ) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const url =
    process.env.NEXT_PUBLIC_TONSSBASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_TONSSBASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return notFoundResponse();
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 3. Accès via la route secrète d'administration
  if (pathname === ADMIN_SECRET_PATH || pathname.startsWith(`${ADMIN_SECRET_PATH}/`)) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = user ? '/' : '/login';
    const rewriteRes = NextResponse.rewrite(targetUrl);
    rewriteRes.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return rewriteRes;
  }

  // 4. Aucun accès admin sans session valide -> 404 neutre
  if (!user) {
    return notFoundResponse();
  }

  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
