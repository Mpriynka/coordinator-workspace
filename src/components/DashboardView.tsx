import { useMemo, useState } from 'react';
import {
  Search,
  ArrowUpRight,
  FolderKanban,
  IndianRupee,
  Clock,
  CheckCircle2,
  PauseCircle,
  Plus,
} from 'lucide-react';
import type { AccessibleProject, NavSection } from '../types/database';
import { formatDate, formatINR, getStatusBadgeClass } from '../lib/format';

interface DashboardViewProps {
  projects: AccessibleProject[];
  currentUserId: string;
  onOpenProject: (project: AccessibleProject) => void;
  onNavigate: (section: NavSection) => void;
  onCreateNew: () => void;
}

export function DashboardView({
  projects,
  currentUserId,
  onOpenProject,
  onNavigate,
  onCreateNew,
}: DashboardViewProps) {
  const [quickQuery, setQuickQuery] = useState('');

  const metrics = useMemo(() => {
    const inProd = projects.filter((p) =>
      p.production_status.toLowerCase().includes('in production')
    ).length;
    const pendingProd = projects.filter((p) =>
      p.production_status.toLowerCase().includes('pending')
    ).length;
    const onHold = projects.filter((p) =>
      p.production_status.toLowerCase().includes('hold')
    ).length;
    const completed = projects.filter((p) => {
      const s = p.production_status.toLowerCase();
      return s.includes('completed') || s.includes('handover');
    }).length;

    // Strictly aggregate financials ONLY from projects where user has payments read permission
    const paymentAllowed = projects.filter((p) => p.permissions?.payments?.read);
    const totalAgreement = paymentAllowed.reduce(
      (sum, p) => sum + Number(p.agreement_value ?? 0),
      0
    );
    const totalReceived = paymentAllowed.reduce(
      (sum, p) => sum + Number(p.received_total ?? 0),
      0
    );
    const totalBalance = paymentAllowed.reduce(
      (sum, p) => sum + Number(p.balance ?? 0),
      0
    );

    return {
      total: projects.length,
      inProd,
      pendingProd,
      onHold,
      completed,
      paymentProjectCount: paymentAllowed.length,
      totalAgreement,
      totalReceived,
      totalBalance,
    };
  }, [projects]);

  const filteredQuick = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return projects.slice(0, 8);
    return projects
      .filter(
        (p) =>
          p.job_number.toLowerCase().includes(q) ||
          p.site_name.toLowerCase().includes(q) ||
          p.builder_name.toLowerCase().includes(q) ||
          (p.customer_code ?? '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [projects, quickQuery]);

  const myProjects = useMemo(
    () => projects.filter((p) => p.created_by === currentUserId).slice(0, 5),
    [projects, currentUserId]
  );

  const sharedProjects = useMemo(
    () => projects.filter((p) => p.created_by !== currentUserId).slice(0, 5),
    [projects, currentUserId]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Executive Overview
          </h1>
          <p className="text-xs text-slate-500">
            Permission-scoped summary across your accessible JLPL lift installation projects.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-1.5 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          New Project
        </button>
      </div>

      {/* Operational KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Accessible Projects"
          value={String(metrics.total)}
          icon={<FolderKanban className="h-4 w-4 text-slate-500" />}
        />
        <StatCard
          label="In Production"
          value={String(metrics.inProd)}
          icon={<Clock className="h-4 w-4 text-slate-700" />}
        />
        <StatCard
          label="Pending Stages"
          value={String(metrics.pendingProd)}
          icon={<Clock className="h-4 w-4 text-slate-400" />}
        />
        <StatCard
          label="On Hold"
          value={String(metrics.onHold)}
          icon={<PauseCircle className="h-4 w-4 text-amber-600" />}
        />
        <StatCard
          label="Completed / Handover"
          value={String(metrics.completed)}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
        />
      </div>

      {/* Financial Summary (Permission-Filtered) */}
      <div className="border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-slate-500" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Authorized Financial Summary
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Aggregated across {metrics.paymentProjectCount} payment-authorized project
            {metrics.paymentProjectCount === 1 ? '' : 's'}
          </span>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Agreement Value</p>
            <p className="tabular-nums mt-1.5 text-xl font-semibold text-slate-900">
              {metrics.paymentProjectCount > 0 ? formatINR(metrics.totalAgreement) : '—'}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Received Amount</p>
            <p className="tabular-nums mt-1.5 text-xl font-semibold text-emerald-700">
              {metrics.paymentProjectCount > 0 ? formatINR(metrics.totalReceived) : '—'}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Outstanding Balance</p>
            <p className="tabular-nums mt-1.5 text-xl font-semibold text-slate-900">
              {metrics.paymentProjectCount > 0 ? formatINR(metrics.totalBalance) : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Search & Recently Updated */}
      <div className="border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Recently Updated Projects
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Quick search Job No., Site, Builder..."
              className="w-full border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        {filteredQuick.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500">
            No matching projects found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredQuick.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProject(p)}
                className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {p.job_number}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="truncate text-sm font-medium text-slate-900">
                      {p.site_name}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {p.builder_name} · Updated {formatDate(p.updated_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`border px-2 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
                      p.production_status
                    )}`}
                  >
                    {p.production_status}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* My Projects & Shared With Me */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Created by Me
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('mine')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              View all →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {myProjects.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">
                You haven&apos;t created any projects yet.
              </p>
            ) : (
              myProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenProject(p)}
                  className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {p.job_number} — {p.site_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{p.builder_name}</p>
                  </div>
                  <span
                    className={`ml-2 shrink-0 border px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(
                      p.production_status
                    )}`}
                  >
                    {p.production_status}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Shared With Me
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('shared')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              View all →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {sharedProjects.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">
                No projects have been shared with you yet.
              </p>
            ) : (
              sharedProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenProject(p)}
                  className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {p.job_number} — {p.site_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {p.builder_name} · Owner: {p.owner_name}
                    </p>
                  </div>
                  <span className="ml-2 shrink-0 border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                    {p.access_role}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-500">{label}</span>
        {icon}
      </div>
      <p className="tabular-nums mt-2 text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
    </div>
  );
}
