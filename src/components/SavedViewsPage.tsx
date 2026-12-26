import { Bookmark, Trash2, ArrowUpRight } from 'lucide-react';
import type { SavedView } from '../types/database';
import { supabase } from '../lib/supabase';

interface SavedViewsPageProps {
  views: SavedView[];
  onApplyView: (view: SavedView) => void;
  onRefresh: () => void;
}

export function SavedViewsPage({ views, onApplyView, onRefresh }: SavedViewsPageProps) {
  async function handleDelete(id: string) {
    await supabase.from('saved_views').delete().eq('id', id);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Saved Views</h1>
        <p className="text-xs text-slate-500">
          Your personal column, filter, sorting, and grouping configurations.
        </p>
      </div>

      {views.length === 0 ? (
        <div className="border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No saved views yet. Configure filters or columns in All Projects and click &ldquo;Save View&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {views.map((v) => (
            <div
              key={v.id}
              className="flex flex-col justify-between border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Bookmark className="h-4 w-4 text-slate-500" />
                  <h3 className="text-sm font-semibold text-slate-900">{v.view_name}</h3>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  {v.selected_columns?.length ?? 0} columns
                  {v.grouping ? ` · Grouped by ${v.grouping}` : ''}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void handleDelete(v.id)}
                  className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:text-red-800"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
                <button
                  type="button"
                  onClick={() => onApplyView(v)}
                  className="inline-flex items-center gap-1 bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                >
                  Open <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
