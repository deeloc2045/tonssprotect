import { NextRequest, NextResponse } from 'next/server';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email ?? '').trim();
    const password = String(body?.password ?? '');

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email et mot de passe requis.' },
        { status: 400 }
      );
    }

    const supabase = await createTonssBaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 401 }
      );
    }

    return NextResponse.json({
      ok: true,
      user: { id: data.user?.id, email: data.user?.email },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur serveur inconnue';
    return NextResponse.json(
      { error: `Connexion TonssBase impossible (${message}).` },
      { status: 500 }
    );
  }
}
