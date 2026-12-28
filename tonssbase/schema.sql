-- ============================================================================
-- TonssProtect — Schéma PostgreSQL / TonssBase (Supabase auto-hébergé)
-- Studio : Tonss Production (tonssprotect.tonssproduction.com)
-- ============================================================================

-- Extensions nécessaires
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLE DES PROFILS ADMINISTRATEURS (RBAC strict)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fonction helper pour vérifier si l'utilisateur connecté est administrateur
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- Trigger de création automatique du profil lors de l'inscription TonssBase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_app_meta_data->>'role', 'viewer')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. TABLE : assets (Sites web, API mobiles, Endpoints surveillés)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  hostname TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'web' CHECK (type IN ('web', 'mobile_api', 'vps_endpoint')),
  environment TEXT NOT NULL DEFAULT 'production' CHECK (environment IN ('production', 'staging', 'internal')),
  status TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('healthy', 'warning', 'critical', 'unknown')),
  last_score INTEGER CHECK (last_score >= 0 AND last_score <= 100),
  last_grade TEXT CHECK (last_grade IN ('A', 'B', 'C', 'D', 'E', 'F')),
  last_scanned_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assets_status ON public.assets(status);
CREATE INDEX IF NOT EXISTS idx_assets_hostname ON public.assets(hostname);

-- ============================================================================
-- 3. TABLE : scans (Historique des audits de sécurité /api/scan)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  grade TEXT NOT NULL CHECK (grade IN ('A', 'B', 'C', 'D', 'E', 'F')),
  ssl_valid BOOLEAN NOT NULL DEFAULT FALSE,
  ssl_expires_at TIMESTAMPTZ,
  ssl_days_remaining INTEGER,
  ssl_issuer TEXT,
  latency_ms INTEGER,
  http_status INTEGER,
  headers_audit JSONB NOT NULL DEFAULT '{}'::jsonb,
  open_ports JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scans_asset_created ON public.scans(asset_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scans_created_at ON public.scans(created_at DESC);

-- ============================================================================
-- 4. TABLE : server_agents (Serveurs VPS Ubuntu / Agents Docker)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.server_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hostname TEXT NOT NULL UNIQUE,
  ip_address INET NOT NULL,
  provider TEXT DEFAULT 'Spaceship VPS',
  os_info TEXT DEFAULT 'Ubuntu 24.04 LTS',
  -- Hash SHA-256 de la clé API de l'agent (jamais stockée en clair)
  api_key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'warning', 'offline')),
  cpu_usage NUMERIC(5,2) DEFAULT 0 CHECK (cpu_usage >= 0 AND cpu_usage <= 100),
  ram_usage NUMERIC(5,2) DEFAULT 0 CHECK (ram_usage >= 0 AND ram_usage <= 100),
  disk_usage NUMERIC(5,2) DEFAULT 0 CHECK (disk_usage >= 0 AND disk_usage <= 100),
  fail2ban_banned_count INTEGER NOT NULL DEFAULT 0,
  clamav_status TEXT NOT NULL DEFAULT 'unknown' CHECK (clamav_status IN ('clean', 'infected', 'scanning', 'error', 'unknown')),
  clamav_last_scan TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_server_agents_status ON public.server_agents(status);
CREATE INDEX IF NOT EXISTS idx_server_agents_heartbeat ON public.server_agents(last_heartbeat_at DESC);

-- ============================================================================
-- 5. TABLE : security_alerts (Alertes, malwares détectés, logs critiques)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.security_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.server_agents(id) ON DELETE SET NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
  category TEXT NOT NULL CHECK (category IN ('ssl', 'headers', 'port', 'malware', 'intrusion', 'auth', 'system')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  source_ip INET,
  file_path TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'quarantined', 'resolved', 'ignored')),
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_status_severity ON public.security_alerts(status, severity);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON public.security_alerts(created_at DESC);

-- ============================================================================
-- 6. TABLE : banned_ips (IP bannies par Fail2Ban, WAF ou manuellement)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.banned_ips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address INET NOT NULL,
  reason TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'fail2ban' CHECK (source IN ('fail2ban', 'manual', 'waf', 'scanner')),
  agent_id UUID REFERENCES public.server_agents(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  banned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  unbanned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_banned_ips_active_unique
  ON public.banned_ips(ip_address)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_banned_ips_created_at ON public.banned_ips(created_at DESC);

-- ============================================================================
-- 7. POLITIQUES ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banned_ips ENABLE ROW LEVEL SECURITY;

-- Profiles : un utilisateur peut lire son propre profil ; les admins gèrent tout
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only"
  ON public.profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Assets : accès exclusif aux administrateurs authentifiés
DROP POLICY IF EXISTS "assets_admin_all" ON public.assets;
CREATE POLICY "assets_admin_all"
  ON public.assets FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Scans : accès exclusif aux administrateurs authentifiés
DROP POLICY IF EXISTS "scans_admin_all" ON public.scans;
CREATE POLICY "scans_admin_all"
  ON public.scans FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Server Agents : accès exclusif aux administrateurs authentifiés
-- (Les routes /api/agent/* utilisent la clé service_role TonssBase côté serveur)
DROP POLICY IF EXISTS "server_agents_admin_all" ON public.server_agents;
CREATE POLICY "server_agents_admin_all"
  ON public.server_agents FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Security Alerts : accès exclusif aux administrateurs authentifiés
DROP POLICY IF EXISTS "security_alerts_admin_all" ON public.security_alerts;
CREATE POLICY "security_alerts_admin_all"
  ON public.security_alerts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Banned IPs : accès exclusif aux administrateurs authentifiés
DROP POLICY IF EXISTS "banned_ips_admin_all" ON public.banned_ips;
CREATE POLICY "banned_ips_admin_all"
  ON public.banned_ips FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- NOTE POST-DÉPLOIEMENT (TonssBase) :
-- Après avoir créé votre premier compte admin dans TonssBase Auth, exécutez :
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@tonssproduction.com';
-- ============================================================================

-- ============================================================================
-- 8. TABLE : known_threats (Base de signatures SHA-256 pour Takkit Antivirus)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.known_threats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sha256_hash TEXT NOT NULL UNIQUE,
  threat_name TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'high' CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  category TEXT NOT NULL DEFAULT 'malware',
  source TEXT NOT NULL DEFAULT 'tonssprotect',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_known_threats_sha256 ON public.known_threats(sha256_hash);

ALTER TABLE public.known_threats ENABLE ROW LEVEL SECURITY;

-- Lecture publique autorisée (ou via service_role dans /api/takkit/check-hash), écriture réservée aux admins
DROP POLICY IF EXISTS "known_threats_admin_write" ON public.known_threats;
CREATE POLICY "known_threats_admin_write"
  ON public.known_threats FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Signature de test standard EICAR (fichier test antivirus inoffensif)
INSERT INTO public.known_threats (sha256_hash, threat_name, severity, category, source)
VALUES (
  '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f',
  'EICAR-Test-File (Signature de test)',
  'medium',
  'test-signature',
  'eicar.org'
)
ON CONFLICT (sha256_hash) DO NOTHING;

-- ============================================================================
-- 9. ABONNEMENTS TAKKIT (7 JOURS GRATUITS, MENSUEL, ANNUEL)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.takkit_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  device_id text NOT NULL UNIQUE,
  plan text NOT NULL CHECK (plan IN ('trial_7d', 'monthly', 'yearly')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
  trial_used boolean NOT NULL DEFAULT false,
  trial_ends_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.takkit_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "takkit_subscriptions_admin_all" ON public.takkit_subscriptions;
CREATE POLICY "takkit_subscriptions_admin_all"
  ON public.takkit_subscriptions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 10. JOURNAL D'AUDIT SÉCURITÉ (HONEYPOT / RATE LIMITING / CONNEXIONS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  ip_address text,
  email text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_admin_only" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_only"
  ON public.audit_logs FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 11. TABLE SUBSCRIPTIONS (PADDLE -> TONSSBASE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'paddle',
  customer_id text,
  subscription_id text UNIQUE,
  variant_id text,
  status text NOT NULL, -- 'active', 'on_trial', 'paused', 'past_due', 'canceled'
  current_period_end timestamptz,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own subscription" ON public.subscriptions;
CREATE POLICY "Users can view own subscription"
  ON public.subscriptions FOR SELECT
  USING (auth.uid() = user_id);

-- ============================================================================
-- 12. COMPTES UTILISATEURS TAKKIT (INSCRIPTION / CONNEXION)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.takkit_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.takkit_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "takkit_accounts_admin_all" ON public.takkit_accounts;
CREATE POLICY "takkit_accounts_admin_all"
  ON public.takkit_accounts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 13. TARIFS SERVEUR TAKKIT (SOURCE DE VÉRITÉ POUR PAIEMENT PADDLE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.takkit_plans (
  plan_key text PRIMARY KEY CHECK (plan_key IN ('monthly', 'yearly')),
  name text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'EUR',
  paddle_price_id text,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.takkit_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "takkit_plans_admin_all" ON public.takkit_plans;
CREATE POLICY "takkit_plans_admin_all"
  ON public.takkit_plans FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

INSERT INTO public.takkit_plans (plan_key, name, amount_cents, currency)
VALUES
  ('monthly', 'Takkit Abonnement Mensuel', 499, 'EUR'),
  ('yearly', 'Takkit Abonnement Annuel', 3999, 'EUR')
ON CONFLICT (plan_key) DO NOTHING;

-- ============================================================================
-- 14. RAPPORTS D'ANALYSE TAKKIT ANTIVIRUS (CENTRALISÉS DANS LE SOC)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.takkit_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL,
  email text,
  platform text NOT NULL DEFAULT 'macos',
  scan_mode text NOT NULL DEFAULT 'Rapide',
  target text NOT NULL,
  scanned_count integer NOT NULL DEFAULT 0,
  threats_count integer NOT NULL DEFAULT 0,
  findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.takkit_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "takkit_reports_admin_all" ON public.takkit_reports;
CREATE POLICY "takkit_reports_admin_all"
  ON public.takkit_reports FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 10. DROITS POSTGRESQL POUR TONSSBASE AUTO-HÉBERGÉ (authenticated / service_role)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- ============================================================================
-- 10. NŒUDS VPS WIREGUARD POUR TAKKIT VPN (MENSUEL & ANNUEL)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.vpn_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region text NOT NULL UNIQUE,
  endpoint text NOT NULL,
  public_key text NOT NULL,
  private_key text NOT NULL,
  client_address text NOT NULL DEFAULT '10.8.0.2/32',
  dns text NOT NULL DEFAULT '1.1.1.1, 9.9.9.9',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vpn_nodes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vpn_nodes_admin_all" ON public.vpn_nodes;
CREATE POLICY "vpn_nodes_admin_all"
  ON public.vpn_nodes FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
