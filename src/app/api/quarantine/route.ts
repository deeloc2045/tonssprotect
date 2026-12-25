import { NextRequest, NextResponse } from 'next/server';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createTonssBaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Accès administrateur requis.' }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body?.action ?? '');

    if (action === 'unban') {
      const id = String(body?.id ?? '');
      if (!id) {
        return NextResponse.json({ error: 'ID requis.' }, { status: 400 });
      }
      const { error } = await supabase
        .from('banned_ips')
        .update({ is_active: false, unbanned_at: new Date().toISOString() })
        .eq('id', id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'ban') {
      const ip = String(body?.ip_address ?? '').trim();
      const reason = String(body?.reason ?? 'Bannissement manuel SOC').trim();
      if (!ip) {
        return NextResponse.json({ error: 'Adresse IP requise.' }, { status: 400 });
      }

      const { data, error } = await supabase
        .from('banned_ips')
        .insert({
          ip_address: ip,
          reason,
          source: 'manual',
          is_active: true,
          banned_by: user.id,
        })
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, banned_ip: data });
    }

    if (action === 'resolve_alert') {
      const id = String(body?.id ?? '');
      if (!id) {
        return NextResponse.json({ error: 'ID alerte requis.' }, { status: 400 });
      }

      const { error } = await supabase
        .from('security_alerts')
        .update({
          status: 'resolved',
          resolved_by: user.id,
          resolved_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
  } catch (err) {
    console.error('Erreur /api/quarantine:', err);
    return NextResponse.json({ error: 'Erreur interne.' }, { status: 500 });
  }
}
