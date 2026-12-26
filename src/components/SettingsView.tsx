import { useEffect, useState } from 'react';
import { Save, UserPlus, ShieldCheck } from 'lucide-react';
import type { Profile } from '../types/database';
import { supabase } from '../lib/supabase';

interface SettingsViewProps {
  profile: Profile | null;
  productionStatuses: string[];
  gadStatuses: string[];
  is17900Options: string[];
  onUpdated: () => void;
}

export function SettingsView({
  profile,
  productionStatuses,
  gadStatuses,
  is17900Options,
  onUpdated,
}: SettingsViewProps) {
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [prodText, setProdText] = useState(productionStatuses.join('\n'));
  const [gadText, setGadText] = useState(gadStatuses.join('\n'));
  const [isText, setIsText] = useState(is17900Options.join('\n'));
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Admin employee management
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empDesignation, setEmpDesignation] = useState('Coordinator');
  const [empBusy, setEmpBusy] = useState(false);
  const [empMsg, setEmpMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (profile?.is_admin) {
      void loadEmployees();
    }
  }, [profile?.is_admin]);

  async function loadEmployees() {
    const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    setEmployees((data as Profile[]) ?? []);
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);

    if (profile) {
      await supabase
        .from('profiles')
        .update({ full_name: fullName.trim() })
        .eq('id', profile.id);
    }

    const parseLines = (t: string) =>
      t
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

    await Promise.all([
      supabase
        .from('app_settings')
        .update({ value: parseLines(prodText), updated_by: profile?.id })
        .eq('key', 'production_statuses'),
      supabase
        .from('app_settings')
        .update({ value: parseLines(gadText), updated_by: profile?.id })
        .eq('key', 'gad_statuses'),
      supabase
        .from('app_settings')
        .update({ value: parseLines(isText), updated_by: profile?.id })
        .eq('key', 'is17900_options'),
    ]);

    setSaving(false);
    setSavedMsg('Settings saved.');
    onUpdated();
  }

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    setEmpBusy(true);
    setEmpMsg(null);
    const { data, error } = await supabase.functions.invoke('create-employee', {
      body: {
        full_name: empName,
        email: empEmail,
        password: empPassword,
        designation: empDesignation,
      },
    });
    if (error || data?.error) {
      setEmpMsg({
        type: 'err',
        text: data?.error || error?.message || 'Failed to create employee.',
      });
    } else {
      setEmpMsg({ type: 'ok', text: `Created account for ${empEmail}.` });
      setEmpName('');
      setEmpEmail('');
      setEmpPassword('');
      await loadEmployees();
    }
    setEmpBusy(false);
  }

  async function toggleEmployeeActive(emp: Profile) {
    await supabase
      .from('profiles')
      .update({ is_active: !emp.is_active })
      .eq('id', emp.id);
    await loadEmployees();
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Workspace Settings
        </h1>
        <p className="text-xs text-slate-500">
          Manage your employee profile, configurable JLPL workflow statuses, and employee access.
        </p>
      </div>

      {/* Admin Employee Management */}
      {profile?.is_admin && (
        <div className="space-y-4 border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldCheck className="h-4 w-4 text-slate-800" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              Admin: Employee Account Management
            </h2>
          </div>

          <form onSubmit={(e) => void handleCreateEmployee(e)} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="text"
                required
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Full Name"
                className="border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="email"
                required
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                placeholder="Email"
                className="border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="password"
                required
                minLength={6}
                value={empPassword}
                onChange={(e) => setEmpPassword(e.target.value)}
                placeholder="Temp Password (6+ chars)"
                className="border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <select
                value={empDesignation}
                onChange={(e) => setEmpDesignation(e.target.value)}
                className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Coordinator">Coordinator</option>
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            {empMsg && (
              <div
                className={`border px-3 py-2 text-xs ${
                  empMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {empMsg.text}
              </div>
            )}
            <button
              type="submit"
              disabled={empBusy}
              className="inline-flex items-center gap-1.5 bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {empBusy ? 'Creating...' : 'Create Employee Account'}
            </button>
          </form>

          <div className="border-t border-slate-100 pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Registered Employees ({employees.length})
            </p>
            <div className="divide-y divide-slate-100 border border-slate-200">
              {employees.map((emp) => (
                <div
                  key={emp.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{emp.full_name}</span>{' '}
                    <span className="text-slate-500">({emp.email})</span>
                    <span className="ml-2 border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {emp.is_admin ? 'Admin' : emp.designation}
                    </span>
                  </div>
                  {emp.id !== profile.id && (
                    <button
                      type="button"
                      onClick={() => void toggleEmployeeActive(emp)}
                      className={`border px-2 py-0.5 text-[11px] font-medium ${
                        emp.is_active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {emp.is_active ? 'Active' : 'Inactive'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={(e) => void handleSaveAll(e)} className="space-y-6">
        {savedMsg && (
          <div className="border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            {savedMsg}
          </div>
        )}

        <div className="space-y-3 border border-slate-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Employee Profile
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Email
              </label>
              <input
                type="text"
                disabled
                value={profile?.email ?? ''}
                className="w-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4 border border-slate-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Configurable Workflow Options (One per line)
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Production Statuses
              </label>
              <textarea
                rows={10}
                value={prodText}
                onChange={(e) => setProdText(e.target.value)}
                className="w-full border border-slate-300 p-2 font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                GAD Statuses
              </label>
              <textarea
                rows={10}
                value={gadText}
                onChange={(e) => setGadText(e.target.value)}
                className="w-full border border-slate-300 p-2 font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                IS17900 Options
              </label>
              <textarea
                rows={10}
                value={isText}
                onChange={(e) => setIsText(e.target.value)}
                className="w-full border border-slate-300 p-2 font-mono text-[11px]"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
