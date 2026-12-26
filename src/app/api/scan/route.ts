import { NextRequest, NextResponse } from 'next/server';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { createTonssBaseServerClient } from '@/lib/tonssbase/server';
import type {
  HeaderCheckResult,
  PortCheckResult,
  ScanRecommendation,
  SecurityGrade,
} from '@/types/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CRITICAL_PORTS: Array<{ port: number; service: string; riskIfOpen: 'critical' | 'warning' | 'safe' }> = [
  { port: 21, service: 'FTP', riskIfOpen: 'critical' },
  { port: 22, service: 'SSH', riskIfOpen: 'warning' },
  { port: 80, service: 'HTTP', riskIfOpen: 'safe' },
  { port: 443, service: 'HTTPS', riskIfOpen: 'safe' },
  { port: 3306, service: 'MySQL', riskIfOpen: 'critical' },
  { port: 5432, service: 'PostgreSQL', riskIfOpen: 'critical' },
  { port: 6379, service: 'Redis', riskIfOpen: 'critical' },
  { port: 8080, service: 'HTTP-Alt / Proxy', riskIfOpen: 'warning' },
  { port: 27017, service: 'MongoDB', riskIfOpen: 'critical' },
];

const SECURITY_HEADERS_SPEC: Array<{
  key: string;
  label: string;
  maxPoints: number;
}> = [
  { key: 'strict-transport-security', label: 'Strict-Transport-Security (HSTS)', maxPoints: 10 },
  { key: 'content-security-policy', label: 'Content-Security-Policy (CSP)', maxPoints: 12 },
  { key: 'x-frame-options', label: 'X-Frame-Options', maxPoints: 6 },
  { key: 'x-content-type-options', label: 'X-Content-Type-Options', maxPoints: 6 },
  { key: 'referrer-policy', label: 'Referrer-Policy', maxPoints: 3 },
  { key: 'permissions-policy', label: 'Permissions-Policy', maxPoints: 3 },
];

/**
 * Vérifie qu'une IP n'appartient pas à une plage privée/loopback (protection SSRF).
 */
function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const normalized = ip.toLowerCase();
  return (
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:')
  );
}

/**
 * Inspecte le certificat SSL/TLS sur le port 443.
 */
async function inspectSslCertificate(hostname: string): Promise<{
  valid: boolean;
  issuer: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
}> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        rejectUnauthorized: false,
        timeout: 5000,
      },
      () => {
        const cert = socket.getPeerCertificate();
        const authorized = socket.authorized;
        socket.end();

        if (!cert || !cert.valid_to) {
          resolve({ valid: false, issuer: null, expiresAt: null, daysRemaining: null });
          return;
        }

        const expiresDate = new Date(cert.valid_to);
        const daysRemaining = Math.floor(
          (expiresDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );
        const rawIssuer =
          typeof cert.issuer === 'object'
            ? cert.issuer.O || cert.issuer.CN || null
            : null;
        const issuer = Array.isArray(rawIssuer)
          ? (rawIssuer[0] ?? null)
          : rawIssuer;

        resolve({
          valid: authorized && daysRemaining > 0,
          issuer,
          expiresAt: expiresDate.toISOString(),
          daysRemaining,
        });
      }
    );

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ valid: false, issuer: null, expiresAt: null, daysRemaining: null });
    });

    socket.on('error', () => {
      socket.destroy();
      resolve({ valid: false, issuer: null, expiresAt: null, daysRemaining: null });
    });
  });
}

/**
 * Sonde un port TCP avec un timeout court.
 */
async function checkTcpPort(host: string, port: number, timeoutMs = 1200): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (open: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

function computeGrade(score: number): SecurityGrade {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  if (score >= 35) return 'E';
  return 'F';
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createTonssBaseServerClient();

    // 1. Vérification d'authentification et du rôle administrateur
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Authentification requise pour lancer un audit.' },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Accès refusé : privilèges administrateur requis.' },
        { status: 403 }
      );
    }

    // 2. Validation et normalisation de l'URL cible
    const body = await req.json();
    const rawTarget = String(body?.url ?? '').trim();
    const assetName = String(body?.name ?? '').trim();
    const assetType = (body?.type as 'web' | 'mobile_api' | 'vps_endpoint') || 'web';

    if (!rawTarget) {
      return NextResponse.json(
        { error: 'Veuillez fournir un domaine ou une URL valide.' },
        { status: 400 }
      );
    }

    const normalizedUrlString = /^https?:\/\//i.test(rawTarget)
      ? rawTarget
      : `https://${rawTarget}`;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(normalizedUrlString);
    } catch {
      return NextResponse.json({ error: 'Format d’URL invalide.' }, { status: 400 });
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return NextResponse.json(
        { error: 'Seuls les protocoles HTTP et HTTPS sont autorisés.' },
        { status: 400 }
      );
    }

    const hostname = parsedUrl.hostname;

    // 3. Résolution DNS + Protection SSRF
    const lookup = await dns.lookup(hostname);
    if (isPrivateOrReservedIp(lookup.address)) {
      return NextResponse.json(
        { error: 'Cible refusée : adresse IP privée ou réservée (protection SSRF).' },
        { status: 400 }
      );
    }

    // 4. Audits parallèles : SSL/TLS, En-têtes HTTP + Latence, Ports critiques
    const sslPromise = inspectSslCertificate(hostname);

    const httpPromise = (async () => {
      const start = performance.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(parsedUrl.toString(), {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: { 'User-Agent': 'TonssProtect-Scanner/1.0 (+https://tonssprotect.tonssproduction.com)' },
        });
        const latencyMs = Math.round(performance.now() - start);
        return { ok: true, status: res.status, headers: res.headers, latencyMs };
      } catch {
        return { ok: false, status: null, headers: new Headers(), latencyMs: null };
      } finally {
        clearTimeout(timer);
      }
    })();

    const portsPromise = Promise.all(
      CRITICAL_PORTS.map(async (spec) => {
        const open = await checkTcpPort(lookup.address, spec.port);
        return {
          port: spec.port,
          service: spec.service,
          open,
          risk: open ? spec.riskIfOpen : 'safe',
        } satisfies PortCheckResult;
      })
    );

    const [sslResult, httpResult, portsResult] = await Promise.all([
      sslPromise,
      httpPromise,
      portsPromise,
    ]);

    // 5. Calcul du score sur 100 et audit des en-têtes
    let score = 0;
    const recommendations: ScanRecommendation[] = [];

    // 5a. SSL/TLS (35 points)
    if (sslResult.valid) {
      score += 35;
      if (sslResult.daysRemaining !== null && sslResult.daysRemaining < 15) {
        score -= 10;
        recommendations.push({
          id: 'ssl-expiring',
          severity: 'high',
          title: `Certificat SSL bientôt expiré (${sslResult.daysRemaining} jours)`,
          description: 'Renouvelez le certificat Let’s Encrypt ou vérifiez le renouvellement automatique Traefik/Certbot.',
        });
      }
    } else {
      recommendations.push({
        id: 'ssl-invalid',
        severity: 'critical',
        title: 'Certificat SSL/TLS invalide ou absent',
        description: 'Activez HTTPS avec TLS 1.2/1.3 et un certificat valide via Let’s Encrypt.',
        nginxSnippet: `server {\n  listen 443 ssl http2;\n  server_name ${hostname};\n  ssl_protocols TLSv1.2 TLSv1.3;\n  ssl_prefer_server_ciphers on;\n}`,
        traefikSnippet: `http:\n  routers:\n    secure-app:\n      rule: "Host(\`${hostname}\`)"\n      tls:\n        certResolver: letsencrypt`,
      });
    }

    // 5b. En-têtes HTTP (40 points)
    const headersAudit: Record<string, HeaderCheckResult> = {};
    const missingHeaders: string[] = [];

    for (const spec of SECURITY_HEADERS_SPEC) {
      const value = httpResult.headers.get(spec.key);
      const present = Boolean(value);
      const points = present ? spec.maxPoints : 0;
      score += points;

      if (!present) missingHeaders.push(spec.label);

      headersAudit[spec.key] = {
        name: spec.label,
        present,
        value,
        status: present ? 'ok' : 'missing',
        points,
        maxPoints: spec.maxPoints,
      };
    }

    if (missingHeaders.length > 0) {
      recommendations.push({
        id: 'headers-missing',
        severity: missingHeaders.length >= 3 ? 'high' : 'medium',
        title: `${missingHeaders.length} en-tête(s) de sécurité HTTP manquant(s)`,
        description: `Ajoutez les en-têtes manquants : ${missingHeaders.join(', ')}.`,
        nginxSnippet: `add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;\nadd_header X-Frame-Options "SAMEORIGIN" always;\nadd_header X-Content-Type-Options "nosniff" always;\nadd_header Referrer-Policy "strict-origin-when-cross-origin" always;\nadd_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;\nadd_header Content-Security-Policy "default-src 'self'; upgrade-insecure-requests;" always;`,
        traefikSnippet: `http:\n  middlewares:\n    sec-headers:\n      headers:\n        stsSeconds: 63072000\n        stsIncludeSubdomains: true\n        frameDeny: true\n        contentTypeNosniff: true\n        referrerPolicy: "strict-origin-when-cross-origin"`,
      });
    }

    // 5c. Ports critiques exposés (25 points)
    let portScore = 25;
    const dangerousOpenPorts = portsResult.filter((p) => p.open && p.risk === 'critical');
    const warningOpenPorts = portsResult.filter((p) => p.open && p.risk === 'warning');

    portScore -= dangerousOpenPorts.length * 12;
    portScore -= warningOpenPorts.length * 3;
    score += Math.max(0, portScore);

    if (dangerousOpenPorts.length > 0) {
      const portsList = dangerousOpenPorts.map((p) => `${p.port} (${p.service})`).join(', ');
      recommendations.push({
        id: 'critical-ports',
        severity: 'critical',
        title: `Ports sensibles exposés publiquement : ${portsList}`,
        description:
          'Fermez ces ports sur le pare-feu UFW ou liez vos bases de données uniquement à localhost / réseau Docker interne.',
        nginxSnippet: `# Exemple UFW sur votre VPS Ubuntu :\nsudo ufw deny 3306/tcp\nsudo ufw deny 5432/tcp\nsudo ufw deny 6379/tcp\nsudo ufw reload`,
      });
    }

    const finalScore = Math.max(0, Math.min(100, score));
    const grade = computeGrade(finalScore);
    const assetStatus =
      finalScore >= 80 ? 'healthy' : finalScore >= 50 ? 'warning' : 'critical';

    // 6. Persistance dans Supabase (assets, scans, security_alerts)
    const { data: asset, error: assetError } = await supabase
      .from('assets')
      .upsert(
        {
          name: assetName || hostname,
          url: parsedUrl.origin,
          hostname,
          type: assetType,
          status: assetStatus,
          last_score: finalScore,
          last_grade: grade,
          last_scanned_at: new Date().toISOString(),
          created_by: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'url' }
      )
      .select()
      .single();

    if (assetError || !asset) {
      console.error('[api/scan] assetError:', assetError);
      return NextResponse.json(
        { error: 'Erreur lors de la sauvegarde de l’actif dans TonssBase.', details: assetError?.message },
        { status: 500 }
      );
    }

    const { data: scanRecord, error: scanError } = await supabase
      .from('scans')
      .insert({
        asset_id: asset.id,
        score: finalScore,
        grade,
        ssl_valid: sslResult.valid,
        ssl_expires_at: sslResult.expiresAt,
        ssl_days_remaining: sslResult.daysRemaining,
        ssl_issuer: sslResult.issuer,
        latency_ms: httpResult.latencyMs,
        http_status: httpResult.status,
        headers_audit: headersAudit,
        open_ports: portsResult,
        recommendations,
        triggered_by: user.id,
      })
      .select()
      .single();

    if (scanError) {
      return NextResponse.json(
        { error: 'Erreur lors de l’enregistrement du scan.', details: scanError.message },
        { status: 500 }
      );
    }

    // Création automatique d'alertes pour les recommandations critiques ou hautes
    const criticalRecs = recommendations.filter(
      (r) => r.severity === 'critical' || r.severity === 'high'
    );
    if (criticalRecs.length > 0) {
      await supabase.from('security_alerts').insert(
        criticalRecs.map((rec) => ({
          asset_id: asset.id,
          severity: rec.severity,
          category: rec.id.includes('ssl')
            ? 'ssl'
            : rec.id.includes('port')
              ? 'port'
              : 'headers',
          title: `[${hostname}] ${rec.title}`,
          description: rec.description,
          status: 'open',
        }))
      );
    }

    return NextResponse.json({
      asset,
      scan: scanRecord,
    });
  } catch (err) {
    console.error('Erreur /api/scan:', err);
    return NextResponse.json(
      { error: 'Erreur interne lors de l’audit de sécurité.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createTonssBaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Authentification requise.' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Accès refusé : privilèges administrateur requis.' },
        { status: 403 }
      );
    }

    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'ID de l’actif requis.' }, { status: 400 });
    }

    const { error: deleteError } = await supabase
      .from('assets')
      .delete()
      .eq('id', id);

    if (deleteError) {
      return NextResponse.json(
        { error: 'Impossible de supprimer cet actif.', details: deleteError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('Erreur DELETE /api/scan:', err);
    return NextResponse.json({ error: 'Erreur interne.' }, { status: 500 });
  }
}
