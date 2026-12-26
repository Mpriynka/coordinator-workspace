import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Download,
  Archive,
  ArchiveRestore,
  Plus,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  AccessibleProject,
  AuditLogEntry,
  PaymentEntry,
  PermissionGroup,
  Profile,
  ProjectPermissionRecord,
  PwdComment,
} from '../types/database';
import { supabase } from '../lib/supabase';
import { formatDate, formatDateTime, formatINR, getStatusBadgeClass } from '../lib/format';
import { ALL_COLUMNS, PERMISSION_GROUP_LABELS } from '../lib/columns';
import { exportProjectsToExcel } from '../lib/excel';
import { ConfirmDialog } from './ConfirmDialog';

interface ProjectDetailViewProps {
  project: AccessibleProject;
  currentUserId: string;
  actorName: string;
  onBack: () => void;
  onEdit: () => void;
  onRefresh: () => void;
}

type DetailTab = 'overview' | 'customer' | 'payments' | 'lift' | 'pwd' | 'activity' | 'access';

export function ProjectDetailView({
  project,
  currentUserId,
  actorName,
  onBack,
  onEdit,
  onRefresh,
}: ProjectDetailViewProps) {
  const isOwner = project.created_by === currentUserId;
  const perms = project.permissions;

  const availableTabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    ...(perms.customer_contact.read ? [{ id: 'customer' as const, label: 'Customer' }] : []),
    ...(perms.payments.read ? [{ id: 'payments' as const, label: 'Payments' }] : []),
    ...(perms.lift_details.read ? [{ id: 'lift' as const, label: 'Lift Details' }] : []),
    ...(perms.pwd.read ? [{ id: 'pwd' as const, label: 'PWD' }] : []),
    { id: 'activity', label: 'Activity' },
    ...(isOwner ? [{ id: 'access' as const, label: 'Manage Access' }] : []),
  ];

  const [tab, setTab] = useState<DetailTab>('overview');
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [pwdComments, setPwdComments] = useState<PwdComment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [permissionsList, setPermissionsList] = useState<ProjectPermissionRecord[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);

  // Payment form
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');

  // PWD comment form
  const [pwdText, setPwdText] = useState('');
  const [pwdDate, setPwdDate] = useState(new Date().toISOString().slice(0, 10));

  // Share / Access form
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [accessType, setAccessType] = useState<'full' | 'custom'>('custom');
  const [groupPerms, setGroupPerms] = useState<
    Record<PermissionGroup, 'none' | 'read' | 'write'>
  >({
    basic: 'read',
    customer_contact: 'none',
    payments: 'none',
    lift_details: 'read',
    pwd: 'none',
    special_remarks: 'read',
  });

  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmShare, setConfirmShare] = useState(false);
  const [busy, setBusy] = useState(false);

  const canEditAny = Object.values(perms).some((g) => g.write);

  useEffect(() => {
    void loadRelatedData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  async function loadRelatedData() {
    if (perms.payments.read) {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .eq('project_id', project.id)
        .order('payment_date', { ascending: false });
      setPayments((data as PaymentEntry[]) ?? []);
    }

    if (perms.pwd.read) {
      const { data } = await supabase
        .from('pwd_comments')
        .select('*, author:profiles!pwd_comments_created_by_fkey(full_name, email)')
        .eq('project_id', project.id)
        .order('comment_date', { ascending: false });
      setPwdComments((data as unknown as PwdComment[]) ?? []);
    }

    const { data: logs } = await supabase
      .from('project_audit_logs')
      .select('*, actor:profiles!project_audit_logs_user_id_fkey(full_name, email)')
      .eq('project_id', project.id)
      .order('created_at', { ascending: false });
    setAuditLogs((logs as unknown as AuditLogEntry[]) ?? []);

    if (isOwner) {
      const { data: permRows } = await supabase
        .from('project_permissions')
        .select(
          '*, profile:profiles!project_permissions_user_id_fkey(*), groups:project_permission_groups(*)'
        )
        .eq('project_id', project.id);
      setPermissionsList((permRows as unknown as ProjectPermissionRecord[]) ?? []);

      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .eq('is_active', true)
        .neq('id', currentUserId)
        .order('full_name');
      setEmployees((profs as Profile[]) ?? []);
    }
  }

  async function handleAddPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payAmount || Number(payAmount) <= 0) return;
    setBusy(true);
    await supabase.from('payments').insert({
      project_id: project.id,
      amount: Number(payAmount),
      payment_date: payDate,
      reference_number: payRef || null,
      remarks: payRemarks || null,
      created_by: currentUserId,
    });
    await supabase.from('project_audit_logs').insert({
      project_id: project.id,
      user_id: currentUserId,
      action: 'PAYMENT_ADDED',
      field_name: 'payment',
      new_value: `${formatINR(Number(payAmount))} (${payRef || 'No Ref'})`,
    });
    setPayAmount('');
    setPayRef('');
    setPayRemarks('');
    setBusy(false);
    await loadRelatedData();
    onRefresh();
  }

  async function handleAddPwdComment(e: React.FormEvent) {
    e.preventDefault();
    if (!pwdText.trim()) return;
    setBusy(true);
    await supabase.from('pwd_comments').insert({
      project_id: project.id,
      comment: pwdText.trim(),
      comment_date: pwdDate,
      created_by: currentUserId,
    });
    await supabase.from('project_audit_logs').insert({
      project_id: project.id,
      user_id: currentUserId,
      action: 'PWD_COMMENT_ADDED',
      field_name: 'pwd_comments',
      new_value: pwdText.trim().slice(0, 120),
    });
    setPwdText('');
    setBusy(false);
    await loadRelatedData();
  }

  async function handleGrantAccess() {
    if (!selectedEmpId) return;
    setBusy(true);
    const { data: perm, error } = await supabase
      .from('project_permissions')
      .upsert(
        {
          project_id: project.id,
          user_id: selectedEmpId,
          access_type: accessType,
          granted_by: currentUserId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'project_id,user_id' }
      )
      .select('id')
      .single();

    if (!error && perm) {
      await supabase
        .from('project_permission_groups')
        .delete()
        .eq('permission_id', perm.id);

      if (accessType === 'custom') {
        const rows = (Object.keys(groupPerms) as PermissionGroup[]).map((g) => ({
          permission_id: perm.id,
          group_name: g,
          can_read: groupPerms[g] === 'read' || groupPerms[g] === 'write',
          can_write: groupPerms[g] === 'write',
        }));
        await supabase.from('project_permission_groups').insert(rows);
      }

      const emp = employees.find((e) => e.id === selectedEmpId);
      await supabase.from('project_audit_logs').insert({
        project_id: project.id,
        user_id: currentUserId,
        action: 'ACCESS_GRANTED',
        field_name: emp?.full_name || emp?.email || selectedEmpId,
        new_value: accessType === 'full' ? 'Full Access' : 'Custom Access',
      });
    }

    setConfirmShare(false);
    setSelectedEmpId('');
    setBusy(false);
    await loadRelatedData();
  }

  async function handleRevokeAccess(permId: string, empLabel: string) {
    setBusy(true);
    await supabase.from('project_permissions').delete().eq('id', permId);
    await supabase.from('project_audit_logs').insert({
      project_id: project.id,
      user_id: currentUserId,
      action: 'ACCESS_REVOKED',
      field_name: empLabel,
      old_value: 'Active Access',
      new_value: 'Revoked',
    });
    setBusy(false);
    await loadRelatedData();
  }

  async function handleToggleArchive() {
    setBusy(true);
    await supabase.rpc('update_project_fields', {
      p_project_id: project.id,
      p_updates: { is_archived: !project.is_archived },
    });
    setConfirmArchive(false);
    setBusy(false);
    onRefresh();
    onBack();
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Projects
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportProjectsToExcel(
                [project],
                ALL_COLUMNS.map((c) => c.key),
                `${project.job_number}_${project.site_name}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          {canEditAny && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Project
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              onClick={() => setConfirmArchive(true)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {project.is_archived ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" /> Archive
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mandatory 4-Identifier Header Card */}
      <div className="border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-900">
                {project.job_number}
              </span>
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {isOwner ? 'Owner' : `${project.access_role} access`}
              </span>
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
              {project.site_name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">{project.builder_name}</p>
          </div>
          <span
            className={`self-start border px-3 py-1 text-xs font-semibold ${getStatusBadgeClass(
              project.production_status
            )}`}
          >
            {project.production_status}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {availableTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoCard title="Basic Project Details">
            <InfoRow label="Job Number" value={project.job_number} mono />
            <InfoRow label="Site Name" value={project.site_name} />
            <InfoRow label="Builder Name" value={project.builder_name} />
            <InfoRow label="Production Status" value={project.production_status} />
            {perms.basic.read && (
              <>
                <InfoRow label="Site Address" value={project.site_address} />
                <InfoRow label="JLPL Engineer" value={project.jlpl_engineer} />
                <InfoRow label="Customer Code" value={project.customer_code} />
              </>
            )}
          </InfoCard>

          <InfoCard title="System & Remarks">
            <InfoRow label="Project Owner" value={project.owner_name} />
            <InfoRow label="Created At" value={formatDateTime(project.created_at)} />
            <InfoRow label="Last Updated" value={formatDateTime(project.updated_at)} />
            {perms.special_remarks.read && (
              <div className="pt-2">
                <p className="text-[11px] font-medium text-slate-500">Special Remarks</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-slate-800">
                  {project.special_remarks || '—'}
                </p>
              </div>
            )}
          </InfoCard>
        </div>
      )}

      {tab === 'customer' && perms.customer_contact.read && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoCard title="Builder Contact Information">
            <InfoRow label="Builder Name" value={project.builder_name} />
            <InfoRow label="Office Address" value={project.builder_office_address} />
            <InfoRow label="Contact Number" value={project.builder_contact_number} />
            <InfoRow label="Email" value={project.builder_email} />
          </InfoCard>
          <InfoCard title="Site Contact Information">
            <InfoRow label="Site Name" value={project.site_name} />
            <InfoRow label="Site Address" value={project.site_address} />
            <InfoRow label="Site Contact" value={project.site_contact} />
            <InfoRow label="Site Email" value={project.site_email} />
          </InfoCard>
        </div>
      )}

      {tab === 'payments' && perms.payments.read && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricBox label="Agreement Value" value={formatINR(project.agreement_value)} />
            <MetricBox
              label={`Due (${project.due_percentage ?? 0}%)`}
              value={formatINR(project.due_amount)}
            />
            <MetricBox label="Received Total" value={formatINR(project.received_total)} />
            <MetricBox label="Balance" value={formatINR(project.balance)} />
          </div>

          <InfoCard title="Payment Terms">
            <p className="text-xs text-slate-700">{project.payment_terms || '—'}</p>
          </InfoCard>

          {perms.payments.write && (
            <form
              onSubmit={(e) => void handleAddPayment(e)}
              className="border border-slate-200 bg-white p-4"
            >
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
                Record Payment Entry
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Cheque / Ref No."
                  className="border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Payment
                </button>
              </div>
              <input
                type="text"
                value={payRemarks}
                onChange={(e) => setPayRemarks(e.target.value)}
                placeholder="Optional remarks..."
                className="mt-2.5 w-full border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </form>
          )}

          <div className="border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
              Payment Ledger ({payments.length})
            </div>
            {payments.length === 0 ? (
              <p className="px-4 py-6 text-xs text-slate-500">No payments recorded yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Reference</th>
                    <th className="px-4 py-2">Remarks</th>
                    <th className="px-4 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((py) => (
                    <tr key={py.id}>
                      <td className="px-4 py-2.5">{formatDate(py.payment_date)}</td>
                      <td className="px-4 py-2.5 font-mono">{py.reference_number || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600">{py.remarks || '—'}</td>
                      <td className="tabular-nums px-4 py-2.5 text-right font-semibold text-slate-900">
                        {formatINR(py.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'lift' && perms.lift_details.read && (
        <InfoCard title="Lift Technical Specifications">
          <InfoRow label="Floor Designation" value={project.floor_designation} />
          <InfoRow label="Capacity" value={project.capacity} />
          <InfoRow label="Stops" value={project.stops !== null ? String(project.stops) : null} />
          <InfoRow
            label="Speed (m/s)"
            value={project.speed !== null ? String(project.speed) : null}
          />
          <InfoRow label="Finish" value={project.finish} />
          <InfoRow label="IS17900" value={project.is17900} />
          <InfoRow label="GAD Status" value={project.gad_status} />
          <InfoRow label="Special Inclusion" value={project.special_inclusion} />
        </InfoCard>
      )}

      {tab === 'pwd' && perms.pwd.read && (
        <div className="space-y-4">
          <InfoCard title="PWD Contact Details">
            <InfoRow label="PWD Contact Number" value={project.pwd_contact_number} />
            <InfoRow label="PWD Email ID" value={project.pwd_email} />
          </InfoCard>

          {perms.pwd.write && (
            <form
              onSubmit={(e) => void handleAddPwdComment(e)}
              className="border border-slate-200 bg-white p-4"
            >
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
                Add Dated PWD Update
              </h3>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="date"
                  required
                  value={pwdDate}
                  onChange={(e) => setPwdDate(e.target.value)}
                  className="border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={pwdText}
                  onChange={(e) => setPwdText(e.target.value)}
                  placeholder="Enter PWD documentation update..."
                  className="flex-1 border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1 bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Entry
                </button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
              PWD Comments History ({pwdComments.length})
            </div>
            {pwdComments.length === 0 ? (
              <p className="px-4 py-6 text-xs text-slate-500">No PWD updates recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pwdComments.map((c) => (
                  <div key={c.id} className="px-4 py-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {formatDate(c.comment_date)}
                      </span>
                      <span>
                        Added by {c.author?.full_name || c.author?.email || 'Employee'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-800">{c.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
            Audit &amp; Activity History ({auditLogs.length})
          </div>
          {auditLogs.length === 0 ? (
            <p className="px-4 py-6 text-xs text-slate-500">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex flex-col gap-1 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    {log.field_name && (
                      <span className="text-slate-600"> · {log.field_name}</span>
                    )}
                    {(log.old_value || log.new_value) && (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {log.old_value ? `${log.old_value} → ` : ''}
                        <span className="font-medium text-slate-800">{log.new_value}</span>
                      </p>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {log.actor?.full_name || log.actor?.email} · {formatDateTime(log.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'access' && isOwner && (
        <div className="space-y-4">
          <div className="border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center gap-2">
              <Shield className="h-4 w-4 text-slate-700" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                Grant or Update Employee Access
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Select JLPL Employee
                </label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="w-full border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Choose an employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Access Level
                </label>
                <select
                  value={accessType}
                  onChange={(e) => setAccessType(e.target.value as 'full' | 'custom')}
                  className="w-full border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="full">Full Access (Read + Write all groups)</option>
                  <option value="custom">Custom Access (Granular by Information Group)</option>
                </select>
              </div>
            </div>

            {accessType === 'custom' && (
              <div className="mt-4 divide-y divide-slate-100 border border-slate-200">
                {(Object.keys(PERMISSION_GROUP_LABELS) as PermissionGroup[]).map((g) => (
                  <div
                    key={g}
                    className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-900">
                        {PERMISSION_GROUP_LABELS[g].title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {PERMISSION_GROUP_LABELS[g].description}
                      </p>
                    </div>
                    <select
                      value={groupPerms[g]}
                      onChange={(e) =>
                        setGroupPerms({
                          ...groupPerms,
                          [g]: e.target.value as 'none' | 'read' | 'write',
                        })
                      }
                      className="border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="none">No Access</option>
                      <option value="read">Read Only</option>
                      <option value="write">Read + Write</option>
                    </select>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={!selectedEmpId || busy}
                onClick={() => setConfirmShare(true)}
                className="inline-flex items-center gap-1.5 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Review &amp; Grant Access
              </button>
            </div>
          </div>

          <div className="border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
              Current Shared Access ({permissionsList.length})
            </div>
            {permissionsList.length === 0 ? (
              <p className="px-4 py-6 text-xs text-slate-500">
                This project is private. Only you have access.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {permissionsList.map((perm) => {
                  const label = perm.profile?.full_name || perm.profile?.email || perm.user_id;
                  return (
                    <div
                      key={perm.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{label}</p>
                        <p className="text-[11px] text-slate-500">
                          {perm.access_type === 'full'
                            ? 'Full Access (All Groups)'
                            : perm.groups
                                ?.filter((g) => g.can_read || g.can_write)
                                .map(
                                  (g) =>
                                    `${PERMISSION_GROUP_LABELS[g.group_name]?.title}: ${
                                      g.can_write ? 'R/W' : 'Read'
                                    }`
                                )
                                .join(' · ') || 'No groups'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRevokeAccess(perm.id, label)}
                        className="inline-flex items-center gap-1 self-start border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" /> Revoke
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmArchive}
        title={project.is_archived ? 'Restore Project' : 'Archive Project'}
        description={
          project.is_archived
            ? 'Restoring this project will return it to active project listings and financial subtotals.'
            : 'Archiving removes this project from active listings while retaining all history.'
        }
        changes={[
          {
            field: 'Archived Status',
            oldValue: project.is_archived ? 'Archived' : 'Active',
            newValue: project.is_archived ? 'Active' : 'Archived',
          },
        ]}
        actorName={actorName}
        severity="high"
        loading={busy}
        onConfirm={() => void handleToggleArchive()}
        onCancel={() => setConfirmArchive(false)}
      />

      <ConfirmDialog
        open={confirmShare}
        title="Confirm Project Access Grant"
        description="This employee will immediately gain database-level access to the selected project groups."
        changes={[
          {
            field: 'Recipient',
            oldValue: '—',
            newValue:
              employees.find((e) => e.id === selectedEmpId)?.full_name ||
              employees.find((e) => e.id === selectedEmpId)?.email ||
              selectedEmpId,
          },
          {
            field: 'Access Type',
            oldValue: 'None',
            newValue: accessType === 'full' ? 'Full Access' : 'Custom Group Access',
          },
        ]}
        actorName={actorName}
        severity="high"
        confirmLabel="Grant Access"
        loading={busy}
        onConfirm={() => void handleGrantAccess()}
        onCancel={() => setConfirmShare(false)}
      />
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-slate-200 bg-white p-5">
      <h3 className="mb-3 border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-700">
        {title}
      </h3>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
      <span className="text-xs text-slate-500">{label}</span>
      <span
        className={`text-xs font-medium text-slate-900 sm:text-right ${
          mono ? 'font-mono' : ''
        }`}
      >
        {value || '—'}
      </span>
    </div>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="tabular-nums mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}
