'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Radar,
  Server,
  ShieldBan,
  LogOut,
  Lock,
  Sparkles,
  Users,
  FileText,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { href: '/scanner', label: 'Scanner Sites & Apps', icon: Radar },
  { href: '/agents', label: 'Agents Serveurs (VPS)', icon: Server },
  { href: '/quarantine', label: 'Quarantaine & IP', icon: ShieldBan },
  { href: '/takkit-theme', label: 'Thème Takkit (Fêtes)', icon: Sparkles },
  { href: '/takkit-users', label: 'Utilisateurs Takkit', icon: Users },
  { href: '/takkit-reports', label: 'Rapports Takkit', icon: FileText },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="glass-panel flex h-screen w-64 flex-col border-r border-white/[0.08] text-zinc-200">
      {/* En-tête Marque */}
      <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-5">
        <img
          src="/logo-tonssprotect.svg"
          alt="Logo TonssProtect"
          className="h-9 w-9 shrink-0 object-contain"
        />
        <div>
          <p className="text-sm font-bold tracking-wider text-white uppercase">
            TonssProtect
          </p>
          <p className="text-[11px] font-medium tracking-widest text-amber-400/90 uppercase">
            SOC · Tonss Production
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1.5 px-3 py-5">
        <p className="px-3 pb-2 text-[10px] font-semibold tracking-widest text-zinc-500 uppercase">
          Centre de commande
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                active
                  ? 'border border-[#EAB308]/35 bg-[#EAB308]/12 text-white shadow-[0_0_20px_rgba(234, 179, 8,0.16)]'
                  : 'text-[#94A3B8] hover:bg-white/[0.04] hover:text-[#F8FAFC]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-red-400' : 'text-zinc-500'}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Pied de barre latérale */}
      <div className="border-t border-[#232834] p-4">
        <div className="mb-3 flex items-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-400">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">tonssprotect.tonssproduction.com</span>
        </div>
        <form action="/api/auth/logout" method="POST">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#232834] bg-[#13161f] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-500/40 hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            Déconnexion sécurisée
          </button>
        </form>
      </div>
    </aside>
  );
}
