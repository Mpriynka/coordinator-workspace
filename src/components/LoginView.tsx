import { useState, type FormEvent } from 'react';
import { Lock, Building2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function LoginView() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authErr) {
      setError(authErr.message);
    }
    setLoading(false);
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#f8f9fb] px-4 py-12">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center bg-slate-900 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              JLPL Elevators &amp; Lifts
            </p>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Coordinator Workspace
            </h1>
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5 border-b border-slate-100 pb-4">
            <h2 className="text-sm font-semibold text-slate-900">Employee Sign In</h2>
            <p className="mt-1 text-xs text-slate-500">
              Access is restricted to authorized JLPL personnel.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Work Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@jlpl.in"
                className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {error && (
              <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 bg-slate-900 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" />
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          Public registration is disabled. Contact your JLPL administrator for account access.
        </p>
      </div>
    </div>
  );
}
