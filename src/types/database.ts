export type AssetType = 'web' | 'mobile_api' | 'vps_endpoint';
export type AssetStatus = 'healthy' | 'warning' | 'critical' | 'unknown';
export type SecurityGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AlertStatus = 'open' | 'quarantined' | 'resolved' | 'ignored';
export type AgentStatus = 'online' | 'warning' | 'offline';
export type ClamAvStatus = 'clean' | 'infected' | 'scanning' | 'error' | 'unknown';

export interface Asset {
  id: string;
  name: string;
  url: string;
  hostname: string;
  type: AssetType;
  environment: 'production' | 'staging' | 'internal';
  status: AssetStatus;
  last_score: number | null;
  last_grade: SecurityGrade | null;
  last_scanned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface HeaderCheckResult {
  name: string;
  present: boolean;
  value: string | null;
  status: 'ok' | 'warning' | 'missing';
  points: number;
  maxPoints: number;
}

export interface PortCheckResult {
  port: number;
  service: string;
  open: boolean;
  risk: 'critical' | 'warning' | 'safe';
}

export interface ScanRecommendation {
  id: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  nginxSnippet?: string;
  traefikSnippet?: string;
}

export interface ScanRecord {
  id: string;
  asset_id: string;
  score: number;
  grade: SecurityGrade;
  ssl_valid: boolean;
  ssl_expires_at: string | null;
  ssl_days_remaining: number | null;
  ssl_issuer: string | null;
  latency_ms: number | null;
  http_status: number | null;
  headers_audit: Record<string, HeaderCheckResult>;
  open_ports: PortCheckResult[];
  recommendations: ScanRecommendation[];
  created_at: string;
}

export interface ServerAgent {
  id: string;
  hostname: string;
  ip_address: string;
  provider: string | null;
  os_info: string | null;
  status: AgentStatus;
  cpu_usage: number;
  ram_usage: number;
  disk_usage: number;
  fail2ban_banned_count: number;
  clamav_status: ClamAvStatus;
  clamav_last_scan: string | null;
  last_heartbeat_at: string | null;
  created_at: string;
}

export interface SecurityAlert {
  id: string;
  asset_id: string | null;
  agent_id: string | null;
  severity: AlertSeverity;
  category: 'ssl' | 'headers' | 'port' | 'malware' | 'intrusion' | 'auth' | 'system';
  title: string;
  description: string;
  source_ip: string | null;
  file_path: string | null;
  status: AlertStatus;
  created_at: string;
}

export interface BannedIp {
  id: string;
  ip_address: string;
  reason: string;
  source: 'fail2ban' | 'manual' | 'waf' | 'scanner';
  agent_id: string | null;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}
