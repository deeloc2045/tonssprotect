import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  takkitAccountExists,
  updateTakkitAccountPassword,
} from '@/lib/takkit/accounts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RESETS_FILE = path.join(os.tmpdir(), 'tonssprotect-takkit-resets.json');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

interface ResetRecord {
  code: string;
  expires_at: number;
}

async function readResets(): Promise<Record<string, ResetRecord>> {
  try {
    return JSON.parse(await fs.readFile(RESETS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function writeResets(map: Record<string, ResetRecord>) {
  await fs.writeFile(RESETS_FILE, JSON.stringify(map, null, 2), 'utf8');
}

async function sendResetEmail(email: string, code: string): Promise<boolean> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Takkit <noreply@tonssproduction.com>';
  if (!resendKey) return false;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: 'Code de réinitialisation Takkit',
        html: `<p>Votre code de réinitialisation Takkit est : <strong>${code}</strong> (valable 15 minutes).</p>`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action ?? 'request');
    const email = String(body?.email ?? '').trim().toLowerCase();

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Veuillez saisir une adresse e-mail valide.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const exists = await takkitAccountExists(email);
    if (!exists) {
      return NextResponse.json(
        { error: 'Aucun compte Takkit inscrit trouvé avec cet e-mail.' },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    if (action === 'request') {
      const code = String(crypto.randomInt(100000, 999999));
      const resets = await readResets();
      resets[email] = { code, expires_at: Date.now() + 15 * 60 * 1000 };
      await writeResets(resets);

      const emailed = await sendResetEmail(email, code);
      return NextResponse.json(
        {
          ok: true,
          emailed,
          message: emailed
            ? 'Un code à 6 chiffres vient d’être envoyé à votre adresse e-mail.'
            : 'Code de réinitialisation généré (configurez RESEND_API_KEY pour l’envoi automatique par e-mail).',
        },
        { headers: CORS_HEADERS }
      );
    }

    if (action === 'reset') {
      const code = String(body?.code ?? '').trim();
      const newPassword = String(body?.new_password ?? '');

      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const resets = await readResets();
      const record = resets[email];
      if (!record || record.expires_at < Date.now() || record.code !== code) {
        return NextResponse.json(
          { error: 'Code de vérification invalide ou expiré.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      await updateTakkitAccountPassword(email, newPassword);
      delete resets[email];
      await writeResets(resets);

      return NextResponse.json(
        {
          ok: true,
          message: 'Mot de passe mis à jour avec succès. Vous pouvez maintenant vous connecter.',
        },
        { headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Action inconnue.' },
      { status: 400, headers: CORS_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Impossible de traiter la demande de réinitialisation.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
