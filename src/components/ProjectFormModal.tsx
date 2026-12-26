import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { AccessibleProject } from '../types/database';
import { supabase } from '../lib/supabase';
import { ConfirmDialog } from './ConfirmDialog';

interface ProjectFormModalProps {
  open: boolean;
  project: AccessibleProject | null; // null = create mode
  currentUserId: string;
  actorName: string;
  productionStatuses: string[];
  gadStatuses: string[];
  is17900Options: string[];
  onClose: () => void;
  onSaved: () => void;
}

export function ProjectFormModal({
  open,
  project,
  currentUserId,
  actorName,
  productionStatuses,
  gadStatuses,
  is17900Options,
  onClose,
  onSaved,
}: ProjectFormModalProps) {
  const isEdit = Boolean(project);
  const perms = project?.permissions;

  const canWriteBasic = !isEdit || Boolean(perms?.basic?.write);
  const canWriteCustomer = !isEdit || Boolean(perms?.customer_contact?.write);
  const canWritePayments = !isEdit || Boolean(perms?.payments?.write);
  const canWriteLift = !isEdit || Boolean(perms?.lift_details?.write);
  const canWritePwd = !isEdit || Boolean(perms?.pwd?.write);
  const canWriteRemarks = !isEdit || Boolean(perms?.special_remarks?.write);

  const [form, setForm] = useState({
    job_number: project?.job_number ?? '',
    site_name: project?.site_name ?? '',
    builder_name: project?.builder_name ?? '',
    production_status: project?.production_status ?? productionStatuses[0] ?? 'Enquiry / Initial',
    site_address: project?.site_address ?? '',
    jlpl_engineer: project?.jlpl_engineer ?? '',
    customer_code: project?.customer_code ?? '',
    // customer contact
    builder_office_address: project?.builder_office_address ?? '',
    builder_contact_number: project?.builder_contact_number ?? '',
    builder_email: project?.builder_email ?? '',
    site_contact: project?.site_contact ?? '',
    site_email: project?.site_email ?? '',
    // payments
    agreement_value: project?.agreement_value !== null && project?.agreement_value !== undefined ? String(project.agreement_value) : '0',
    payment_terms: project?.payment_terms ?? '',
    due_percentage: project?.due_percentage !== null && project?.due_percentage !== undefined ? String(project.due_percentage) : '0',
    // lift
    floor_designation: project?.floor_designation ?? '',
    capacity: project?.capacity ?? '',
    stops: project?.stops !== null && project?.stops !== undefined ? String(project.stops) : '',
    speed: project?.speed !== null && project?.speed !== undefined ? String(project.speed) : '',
    finish: project?.finish ?? '',
    special_inclusion: project?.special_inclusion ?? '',
    is17900: project?.is17900 ?? is17900Options[3] ?? 'To Be Confirmed',
    gad_status: project?.gad_status ?? gadStatuses[0] ?? 'Pending',
    // pwd
    pwd_contact_number: project?.pwd_contact_number ?? '',
    pwd_email: project?.pwd_email ?? '',
    // remarks
    special_remarks: project?.special_remarks ?? '',
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingSensitiveChanges, setPendingSensitiveChanges] = useState<Array<{
    field: string;
    oldValue: string;
    newValue: string;
  }> | null>(null);

  if (!open) return null;

  function detectSensitiveChanges() {
    if (!project) return [];
    const changes: Array<{ field: string; oldValue: string; newValue: string }> = [];
    if (canWriteBasic && form.production_status !== project.production_status) {
      changes.push({
        field: 'Production Status',
        oldValue: project.production_status,
        newValue: form.production_status,
      });
    }
    if (canWritePayments && Number(form.agreement_value || 0) !== Number(project.agreement_value ?? 0)) {
      changes.push({
        field: 'Agreement Value (INR)',
        oldValue: String(project.agreement_value ?? 0),
        newValue: String(form.agreement_value || 0),
      });
    }
    if (canWritePayments && Number(form.due_percentage || 0) !== Number(project.due_percentage ?? 0)) {
      changes.push({
        field: 'Due %',
        oldValue: `${project.due_percentage ?? 0}%`,
        newValue: `${form.due_percentage || 0}%`,
      });
    }
    return changes;
  }

  async function executeSave() {
    setSaving(true);
    setError(null);
    try {
      // Find or create builder if customer_contact is writable
      let builderId = project?.builder_id ?? null;
      if (canWriteBasic && form.builder_name.trim()) {
        const { data: existingBuilder } = await supabase
          .from('builders')
          .select('id')
          .ilike('builder_name', form.builder_name.trim())
          .limit(1)
          .maybeSingle();

        if (existingBuilder) {
          builderId = existingBuilder.id;
          if (canWriteCustomer) {
            await supabase
              .from('builders')
              .update({
                office_address: form.builder_office_address || null,
                contact_number: form.builder_contact_number || null,
                email: form.builder_email || null,
                updated_at: new Date().toISOString(),
              })
              .eq('id', builderId);
          }
        } else {
          const { data: createdBuilder, error: bErr } = await supabase
            .from('builders')
            .insert({
              builder_name: form.builder_name.trim(),
              office_address: canWriteCustomer ? form.builder_office_address || null : null,
              contact_number: canWriteCustomer ? form.builder_contact_number || null : null,
              email: canWriteCustomer ? form.builder_email || null : null,
              created_by: currentUserId,
            })
            .select('id')
            .single();
          if (bErr) throw bErr;
          builderId = createdBuilder.id;
        }
      }

      if (!isEdit) {
        const { error: insErr } = await supabase.from('projects').insert({
          job_number: form.job_number.trim(),
          site_name: form.site_name.trim(),
          builder_id: builderId,
          builder_name: form.builder_name.trim(),
          production_status: form.production_status,
          site_address: form.site_address || null,
          jlpl_engineer: form.jlpl_engineer || null,
          customer_code: form.customer_code || null,
          site_contact: form.site_contact || null,
          site_email: form.site_email || null,
          agreement_value: Number(form.agreement_value || 0),
          payment_terms: form.payment_terms || null,
          due_percentage: Number(form.due_percentage || 0),
          floor_designation: form.floor_designation || null,
          capacity: form.capacity || null,
          stops: form.stops ? parseInt(form.stops, 10) : null,
          speed: form.speed ? Number(form.speed) : null,
          finish: form.finish || null,
          special_inclusion: form.special_inclusion || null,
          is17900: form.is17900,
          gad_status: form.gad_status,
          pwd_contact_number: form.pwd_contact_number || null,
          pwd_email: form.pwd_email || null,
          special_remarks: form.special_remarks || null,
          created_by: currentUserId,
          updated_by: currentUserId,
        });
        if (insErr) throw insErr;
      } else if (project) {
        const payload: Record<string, unknown> = {};
        if (canWriteBasic) {
          payload.job_number = form.job_number.trim();
          payload.site_name = form.site_name.trim();
          payload.builder_name = form.builder_name.trim();
          payload.builder_id = builderId;
          payload.site_address = form.site_address || null;
          payload.jlpl_engineer = form.jlpl_engineer || null;
          payload.production_status = form.production_status;
          payload.customer_code = form.customer_code || null;
        }
        if (canWriteCustomer) {
          payload.site_contact = form.site_contact || null;
          payload.site_email = form.site_email || null;
        }
        if (canWritePayments) {
          payload.agreement_value = Number(form.agreement_value || 0);
          payload.payment_terms = form.payment_terms || null;
          payload.due_percentage = Number(form.due_percentage || 0);
        }
        if (canWriteLift) {
          payload.floor_designation = form.floor_designation || null;
          payload.capacity = form.capacity || null;
          payload.stops = form.stops ? parseInt(form.stops, 10) : null;
          payload.speed = form.speed ? Number(form.speed) : null;
          payload.finish = form.finish || null;
          payload.special_inclusion = form.special_inclusion || null;
          payload.is17900 = form.is17900;
          payload.gad_status = form.gad_status;
        }
        if (canWritePwd) {
          payload.pwd_contact_number = form.pwd_contact_number || null;
          payload.pwd_email = form.pwd_email || null;
        }
        if (canWriteRemarks) {
          payload.special_remarks = form.special_remarks || null;
        }

        const { error: rpcErr } = await supabase.rpc('update_project_fields', {
          p_project_id: project.id,
          p_updates: payload,
        });
        if (rpcErr) throw rpcErr;
      }

      setPendingSensitiveChanges(null);
      onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save project.');
      setPendingSensitiveChanges(null);
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.job_number.trim() || !form.site_name.trim() || !form.builder_name.trim()) {
      setError('Job Number, Site Name, and Builder Name are required.');
      return;
    }
    const sensitive = detectSensitiveChanges();
    if (sensitive.length > 0) {
      setPendingSensitiveChanges(sensitive);
      return;
    }
    void executeSave();
  }

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6">
        <div className="flex max-h-[92vh] w-full max-w-3xl flex-col border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {isEdit ? `Edit Project — ${project?.job_number}` : 'Create New Project'}
              </h2>
              <p className="text-xs text-slate-500">
                Fields are governed by your assigned project permissions.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="border border-slate-200 p-1 text-slate-500 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto p-5">
            {error && (
              <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Group 1: Basic Project Details */}
            {canWriteBasic && (
              <Section title="Basic Project Details">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    label="Job Number *"
                    value={form.job_number}
                    onChange={(v) => setForm({ ...form, job_number: v })}
                    required
                  />
                  <Field
                    label="Site Name *"
                    value={form.site_name}
                    onChange={(v) => setForm({ ...form, site_name: v })}
                    required
                  />
                  <Field
                    label="Builder Name *"
                    value={form.builder_name}
                    onChange={(v) => setForm({ ...form, builder_name: v })}
                    required
                  />
                  <SelectField
                    label="Production Status *"
                    value={form.production_status}
                    options={productionStatuses}
                    onChange={(v) => setForm({ ...form, production_status: v })}
                  />
                  <Field
                    label="JLPL Engineer"
                    value={form.jlpl_engineer}
                    onChange={(v) => setForm({ ...form, jlpl_engineer: v })}
                  />
                  <Field
                    label="Customer Code"
                    value={form.customer_code}
                    onChange={(v) => setForm({ ...form, customer_code: v })}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      label="Site Address"
                      value={form.site_address}
                      onChange={(v) => setForm({ ...form, site_address: v })}
                    />
                  </div>
                </div>
              </Section>
            )}

            {/* Group 2: Customer Contact */}
            {canWriteCustomer && (
              <Section title="Customer & Site Contact">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    label="Builder Contact Number"
                    value={form.builder_contact_number}
                    onChange={(v) => setForm({ ...form, builder_contact_number: v })}
                  />
                  <Field
                    label="Builder Email"
                    type="email"
                    value={form.builder_email}
                    onChange={(v) => setForm({ ...form, builder_email: v })}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      label="Builder Office Address"
                      value={form.builder_office_address}
                      onChange={(v) => setForm({ ...form, builder_office_address: v })}
                    />
                  </div>
                  <Field
                    label="Site Contact Number"
                    value={form.site_contact}
                    onChange={(v) => setForm({ ...form, site_contact: v })}
                  />
                  <Field
                    label="Site Email"
                    type="email"
                    value={form.site_email}
                    onChange={(v) => setForm({ ...form, site_email: v })}
                  />
                </div>
              </Section>
            )}

            {/* Group 3: Payment Details */}
            {canWritePayments && (
              <Section title="Payment Details (INR)">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    label="Agreement Value (₹)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.agreement_value}
                    onChange={(v) => setForm({ ...form, agreement_value: v })}
                  />
                  <Field
                    label="Due Percentage (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.due_percentage}
                    onChange={(v) => setForm({ ...form, due_percentage: v })}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      label="Payment Terms"
                      value={form.payment_terms}
                      onChange={(v) => setForm({ ...form, payment_terms: v })}
                    />
                  </div>
                </div>
              </Section>
            )}

            {/* Group 4: Lift Details */}
            {canWriteLift && (
              <Section title="Lift Details">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field
                    label="Floor Designation"
                    value={form.floor_designation}
                    onChange={(v) => setForm({ ...form, floor_designation: v })}
                  />
                  <Field
                    label="Capacity"
                    value={form.capacity}
                    onChange={(v) => setForm({ ...form, capacity: v })}
                  />
                  <Field
                    label="Stops"
                    type="number"
                    min="0"
                    value={form.stops}
                    onChange={(v) => setForm({ ...form, stops: v })}
                  />
                  <Field
                    label="Speed (m/s)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.speed}
                    onChange={(v) => setForm({ ...form, speed: v })}
                  />
                  <Field
                    label="Finish"
                    value={form.finish}
                    onChange={(v) => setForm({ ...form, finish: v })}
                  />
                  <SelectField
                    label="IS17900"
                    value={form.is17900}
                    options={is17900Options}
                    onChange={(v) => setForm({ ...form, is17900: v })}
                  />
                  <SelectField
                    label="GAD Status"
                    value={form.gad_status}
                    options={gadStatuses}
                    onChange={(v) => setForm({ ...form, gad_status: v })}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      label="Special Inclusion"
                      value={form.special_inclusion}
                      onChange={(v) => setForm({ ...form, special_inclusion: v })}
                    />
                  </div>
                </div>
              </Section>
            )}

            {/* Group 5: PWD */}
            {canWritePwd && (
              <Section title="PWD Documentation">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    label="PWD Contact Number"
                    value={form.pwd_contact_number}
                    onChange={(v) => setForm({ ...form, pwd_contact_number: v })}
                  />
                  <Field
                    label="PWD Email ID"
                    type="email"
                    value={form.pwd_email}
                    onChange={(v) => setForm({ ...form, pwd_email: v })}
                  />
                </div>
              </Section>
            )}

            {/* Group 6: Special Remarks */}
            {canWriteRemarks && (
              <Section title="Special Remarks">
                <textarea
                  rows={3}
                  value={form.special_remarks}
                  onChange={(e) => setForm({ ...form, special_remarks: e.target.value })}
                  className="w-full border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  placeholder="Enter any special remarks or coordination notes..."
                />
              </Section>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingSensitiveChanges)}
        title="Confirm Sensitive Project Update"
        description="You are modifying critical status or financial fields. Please review and confirm."
        changes={pendingSensitiveChanges ?? undefined}
        actorName={actorName}
        severity={
          pendingSensitiveChanges?.some((c) => c.field.includes('Agreement') || c.field.includes('Due'))
            ? 'high'
            : 'standard'
        }
        loading={saving}
        onConfirm={() => void executeSave()}
        onCancel={() => setPendingSensitiveChanges(null)}
      />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-b border-slate-100 pb-5 last:border-b-0 last:pb-0">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {title}
      </h3>
      {children}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  step,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  step?: string;
  min?: string;
  max?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-slate-600">{label}</label>
      <input
        type={type}
        required={required}
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-slate-600">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>
  );
}
