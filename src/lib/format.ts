export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Restrained, formal status badge styling per Section 14:
 * Grey: Pending, Blue: In Progress, Green: Completed, Orange: On Hold, Red: Cancelled
 */
export function getStatusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('cancel') || s.includes('reject')) {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (s.includes('hold')) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (s.includes('completed') || s.includes('approved') || s.includes('handover')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s.includes('progress') || s.includes('in production') || s.includes('dispatched') || s.includes('submitted') || s.includes('review')) {
    return 'bg-slate-900 text-white border-slate-900';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}
