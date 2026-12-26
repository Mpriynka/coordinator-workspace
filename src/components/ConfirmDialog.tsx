import { AlertTriangle, ShieldAlert } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  changes?: Array<{
    field: string;
    oldValue: string;
    newValue: string;
  }>;
  actorName: string;
  severity?: 'standard' | 'high';
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  changes,
  actorName,
  severity = 'standard',
  confirmLabel = 'Confirm Change',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  const isHigh = severity === 'high';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg border border-slate-200 bg-white shadow-xl">
        <div className={`flex items-start gap-3 border-b px-5 py-4 ${isHigh ? 'border-red-100 bg-red-50/60' : 'border-slate-200 bg-slate-50/70'}`}>
          <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border ${isHigh ? 'border-red-200 bg-white text-red-700' : 'border-slate-200 bg-white text-slate-700'}`}>
            {isHigh ? <ShieldAlert className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="mt-0.5 text-xs text-slate-600">{description}</p>
          </div>
        </div>

        <div className="space-y-3 px-5 py-4">
          {changes && changes.length > 0 && (
            <div className="border border-slate-200">
              <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <span>Field</span>
                <span>Previous</span>
                <span>New Value</span>
              </div>
              <div className="divide-y divide-slate-100">
                {changes.map((c, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-2 px-3 py-2 text-xs">
                    <span className="font-medium text-slate-800">{c.field}</span>
                    <span className="truncate text-slate-500 line-through">{c.oldValue || '—'}</span>
                    <span className="truncate font-semibold text-slate-900">{c.newValue || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Action recorded under: <span className="font-medium text-slate-700">{actorName}</span>
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
              isHigh ? 'bg-red-700 hover:bg-red-800' : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {loading ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
