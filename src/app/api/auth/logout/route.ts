import { NextResponse } from 'next/server';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';

export async function POST(request: Request) {
  const supabase = await createTonssBaseServerClient();
  await supabase.auth.signOut();
  const origin = new URL(request.url).origin;
  return NextResponse.redirect(`${origin}/login`, { status: 303 });
}
