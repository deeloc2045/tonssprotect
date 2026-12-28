'use client';

import { useEffect, useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Users, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react';

interface TakkitUserRow {
  email: string;
  plan: string;
  status: 'active' | 'expired' | 'no_subscription';
  days_remaining: number;
  expires_at: string | null;
  device_id: string | null;
}

export default function TakkitUsersAdminPage() {
  const [users, setUsers] = useState<TakkitUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [dbWarning, setDbWarning] = useState<string | null>(null);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await fetch('/api/takkit/admin/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
        setDbWarning(data.db_warning ?? null);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function updateUserPlan(email: string, action: 'trial_7d' | 'monthly' | 'yearly' | 'expire') {
    setBusyEmail(email);
    try {
      const res = await fetch('/api/takkit/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, action }),
      });
      if (res.ok) {
        await loadUsers();
      }
    } finally {
      setBusyEmail(null);
    }
  }

  return (
    <div className="glass-canvas flex min-h-screen text-[#F8FAFC]">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white">
                <Users className="h-6 w-6 text-[#E11D48]" />
                Utilisateurs & Abonnements Takkit
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Consultez les comptes inscrits sur le site vitrine, leur formule et la date d’expiration.
              </p>
            </div>
            <button
              type="button"
              onClick={loadUsers}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.1]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>

          {dbWarning && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
              {dbWarning}
            </div>
          )}

          <div className="glass-panel overflow-hidden rounded-2xl">
            {loading ? (
              <p className="p-8 text-center text-sm text-zinc-400">
                Chargement des utilisateurs...
              </p>
            ) : users.length === 0 ? (
              <p className="p-8 text-center text-sm text-zinc-400">
                Aucun utilisateur inscrit pour le moment.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] bg-[#0B0D12]/60 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3.5">Utilisateur</th>
                    <th className="px-4 py-3.5">Formule</th>
                    <th className="px-4 py-3.5">Statut</th>
                    <th className="px-4 py-3.5">Jours restants</th>
                    <th className="px-4 py-3.5 text-right">Actions admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {users.map((u) => (
                    <tr key={u.email}>
                      <td className="px-4 py-3.5 font-semibold text-white">{u.email}</td>
                      <td className="px-4 py-3.5 text-zinc-300">
                        {u.plan === 'trial_7d'
                          ? 'Essai 7j (1 terminal)'
                          : u.plan === 'monthly'
                            ? 'Mensuel (1 ordi + 1 portable)'
                            : u.plan === 'yearly'
                              ? 'Annuel (2 ordis + 1 portable)'
                              : 'Compte sans formule'}
                      </td>
                      <td className="px-4 py-3.5">
                        {u.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                            <ShieldCheck className="h-3 w-3" /> Actif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-400">
                            <ShieldOff className="h-3 w-3" /> Expiré
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-zinc-300">
                        {u.status === 'active' ? `${u.days_remaining} jour(s)` : '0 jour'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyEmail === u.email}
                            onClick={() => updateUserPlan(u.email, 'monthly')}
                            className="rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.1]"
                          >
                            +30j
                          </button>
                          <button
                            type="button"
                            disabled={busyEmail === u.email}
                            onClick={() => updateUserPlan(u.email, 'yearly')}
                            className="rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.1]"
                          >
                            +1 an
                          </button>
                          <button
                            type="button"
                            disabled={busyEmail === u.email}
                            onClick={() => updateUserPlan(u.email, 'expire')}
                            className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                          >
                            Expirer
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
