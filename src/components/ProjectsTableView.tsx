import { useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Download,
  Upload,
  Plus,
  Columns3,
  BookmarkPlus,
  ArrowUpDown,
  Layers,
} from 'lucide-react';
import type {
  AccessibleProject,
  SavedView,
  ViewPreset,
} from '../types/database';
import { ALL_COLUMNS, VIEW_PRESETS, canReadColumn } from '../lib/columns';
import { formatDate, formatINR, getStatusBadgeClass } from '../lib/format';
import { exportProjectsToExcel } from '../lib/excel';
import { supabase } from '../lib/supabase';

interface ProjectsTableViewProps {
  title: string;
  subtitle: string;
  projects: AccessibleProject[];
  currentUserId: string;
  productionStatuses: string[];
  is17900Options: string[];
  savedViews: SavedView[];
  initialSavedView?: SavedView | null;
  onOpenProject: (project: AccessibleProject) => void;
  onCreateNew: () => void;
  onOpenImport: () => void;
  onSavedViewsChanged: () => void;
}

export function ProjectsTableView({
  title,
  subtitle,
  projects,
  currentUserId,
  productionStatuses,
  is17900Options,
  savedViews,
  initialSavedView,
  onOpenProject,
  onCreateNew,
  onOpenImport,
  onSavedViewsChanged,
}: ProjectsTableViewProps) {
  const [preset, setPreset] = useState<ViewPreset>('complete');
  const [customColumns, setCustomColumns] = useState<Array<keyof AccessibleProject>>(
    initialSavedView?.selected_columns?.length
      ? (initialSavedView.selected_columns as Array<keyof AccessibleProject>)
      : VIEW_PRESETS.complete.columns
  );
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [showSaveViewModal, setShowSaveViewModal] = useState(false);
  const [newViewName, setNewViewName] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState(initialSavedView?.filters?.status ?? '');
  const [builderFilter, setBuilderFilter] = useState(initialSavedView?.filters?.builder ?? '');
  const [engineerFilter, setEngineerFilter] = useState(initialSavedView?.filters?.engineer ?? '');
  const [is17900Filter, setIs17900Filter] = useState(initialSavedView?.filters?.is17900 ?? '');
  const [minAgreement, setMinAgreement] = useState(initialSavedView?.filters?.minAgreement ?? '');
  const [minBalance, setMinBalance] = useState(initialSavedView?.filters?.minBalance ?? '');

  // Sorting & Grouping
  const [sortField, setSortField] = useState<keyof AccessibleProject>(
    (initialSavedView?.sorting?.field as keyof AccessibleProject) ?? 'updated_at'
  );
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(
    initialSavedView?.sorting?.dir ?? 'desc'
  );
  const [groupBy, setGroupBy] = useState<keyof AccessibleProject | ''>(
    (initialSavedView?.grouping as keyof AccessibleProject) ?? ''
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  function applyPreset(next: ViewPreset) {
    setPreset(next);
    setCustomColumns(VIEW_PRESETS[next].columns);
  }

  function applySavedView(v: SavedView) {
    if (v.selected_columns?.length) {
      setCustomColumns(v.selected_columns as Array<keyof AccessibleProject>);
    }
    setStatusFilter(v.filters?.status ?? '');
    setBuilderFilter(v.filters?.builder ?? '');
    setEngineerFilter(v.filters?.engineer ?? '');
    setIs17900Filter(v.filters?.is17900 ?? '');
    setMinAgreement(v.filters?.minAgreement ?? '');
    setMinBalance(v.filters?.minBalance ?? '');
    if (v.sorting?.field) {
      setSortField(v.sorting.field as keyof AccessibleProject);
      setSortDir(v.sorting.dir ?? 'desc');
    }
    setGroupBy((v.grouping as keyof AccessibleProject) ?? '');
  }

  function toggleColumn(key: keyof AccessibleProject) {
    const colDef = ALL_COLUMNS.find((c) => c.key === key);
    if (colDef?.mandatory) return; // Never removable
    setCustomColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  const visibleColumns = useMemo(() => {
    const mandatoryKeys = ALL_COLUMNS.filter((c) => c.mandatory).map((c) => c.key);
    const orderedKeys = [
      ...mandatoryKeys,
      ...customColumns.filter((k) => !mandatoryKeys.includes(k)),
    ];
    return orderedKeys
      .map((k) => ALL_COLUMNS.find((c) => c.key === k))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [customColumns]);

  const uniqueBuilders = useMemo(
    () => Array.from(new Set(projects.map((p) => p.builder_name).filter(Boolean))).sort(),
    [projects]
  );

  const uniqueEngineers = useMemo(
    () =>
      Array.from(
        new Set(projects.map((p) => p.jlpl_engineer).filter((v): v is string => Boolean(v)))
      ).sort(),
    [projects]
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minAg = minAgreement ? Number(minAgreement) : null;
    const minBal = minBalance ? Number(minBalance) : null;

    const list = projects.filter((p) => {
      if (q) {
        const hay = [
          p.job_number,
          p.site_name,
          p.builder_name,
          p.customer_code ?? '',
          p.jlpl_engineer ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter && p.production_status !== statusFilter) return false;
      if (builderFilter && p.builder_name !== builderFilter) return false;
      if (engineerFilter && p.jlpl_engineer !== engineerFilter) return false;
      if (is17900Filter && p.is17900 !== is17900Filter) return false;
      if (minAg !== null && (!p.permissions?.payments?.read || Number(p.agreement_value ?? 0) < minAg)) {
        return false;
      }
      if (minBal !== null && (!p.permissions?.payments?.read || Number(p.balance ?? 0) < minBal)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv), undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    projects,
    search,
    statusFilter,
    builderFilter,
    engineerFilter,
    is17900Filter,
    minAgreement,
    minBalance,
    sortField,
    sortDir,
  ]);

  const grouped = useMemo(() => {
    if (!groupBy) return [{ label: '', items: filteredAndSorted }];
    const map = new Map<string, AccessibleProject[]>();
    for (const p of filteredAndSorted) {
      const key = String(p[groupBy] ?? 'Unspecified') || 'Unspecified';
      const arr = map.get(key) ?? [];
      arr.push(p);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [filteredAndSorted, groupBy]);

  function handleSort(field: keyof AccessibleProject) {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  }

  function toggleSelectAll() {
    if (selectedIds.size === filteredAndSorted.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAndSorted.map((p) => p.id)));
    }
  }

  function handleExport(onlySelected = false) {
    const rows = onlySelected
      ? filteredAndSorted.filter((p) => selectedIds.has(p.id))
      : filteredAndSorted;
    exportProjectsToExcel(
      rows,
      visibleColumns.map((c) => c.key),
      `JLPL_Projects_${new Date().toISOString().slice(0, 10)}.xlsx`,
      groupBy || null
    );
  }

  async function handleSaveView() {
    if (!newViewName.trim()) return;
    await supabase.from('saved_views').insert({
      user_id: currentUserId,
      view_name: newViewName.trim(),
      selected_columns: visibleColumns.map((c) => c.key),
      filters: {
        status: statusFilter,
        builder: builderFilter,
        engineer: engineerFilter,
        is17900: is17900Filter,
        minAgreement,
        minBalance,
      },
      sorting: { field: sortField, dir: sortDir },
      grouping: groupBy || null,
    });
    setNewViewName('');
    setShowSaveViewModal(false);
    onSavedViewsChanged();
  }

  function renderCell(p: AccessibleProject, col: (typeof ALL_COLUMNS)[number]) {
    if (!canReadColumn(p, col)) {
      return <span className="text-[11px] italic text-slate-300">Restricted</span>;
    }
    const val = p[col.key];
    if (col.key === 'job_number') {
      return <span className="font-mono text-xs font-semibold text-slate-900">{String(val)}</span>;
    }
    if (col.type === 'status') {
      return (
        <span
          className={`inline-block whitespace-nowrap border px-2 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
            String(val ?? '')
          )}`}
        >
          {String(val ?? '—')}
        </span>
      );
    }
    if (col.type === 'currency') {
      return <span className="tabular-nums font-medium">{formatINR(val as number | null)}</span>;
    }
    if (col.type === 'percent') {
      return (
        <span className="tabular-nums">
          {val !== null && val !== undefined ? `${val}%` : '—'}
        </span>
      );
    }
    if (col.type === 'date') {
      return <span className="whitespace-nowrap text-slate-500">{formatDate(val as string)}</span>;
    }
    return <span>{val !== null && val !== undefined && val !== '' ? String(val) : '—'}</span>;
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport(selectedIds.size > 0)}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            {selectedIds.size > 0 ? `Export (${selectedIds.size})` : 'Export Excel'}
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            New Project
          </button>
        </div>
      </div>

      {/* Predefined View Tabs + Saved Views */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1">
          {(Object.keys(VIEW_PRESETS) as ViewPreset[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                preset === key
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {VIEW_PRESETS[key].label}
            </button>
          ))}
        </div>

        {savedViews.length > 0 && (
          <select
            defaultValue=""
            onChange={(e) => {
              const found = savedViews.find((v) => v.id === e.target.value);
              if (found) applySavedView(found);
            }}
            className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Load Saved View...</option>
            {savedViews.map((v) => (
              <option key={v.id} value={v.id}>
                {v.view_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Search & Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Job No., Site Name, Builder, Customer Code, Engineer..."
            className="w-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium ${
              showFilters
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColumnPicker(!showColumnPicker)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </button>
            {showColumnPicker && (
              <div className="absolute right-0 z-30 mt-1 max-h-80 w-64 overflow-y-auto border border-slate-200 bg-white p-3 shadow-xl">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Toggle Columns
                </p>
                <div className="space-y-1.5">
                  {ALL_COLUMNS.map((col) => {
                    const checked = visibleColumns.some((v) => v.key === col.key);
                    return (
                      <label
                        key={col.key}
                        className="flex items-center justify-between gap-2 text-xs text-slate-700"
                      >
                        <span className={col.mandatory ? 'font-medium text-slate-900' : ''}>
                          {col.label}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={col.mandatory}
                          onChange={() => toggleColumn(col.key)}
                          className="accent-slate-900"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700">
            <Layers className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as keyof AccessibleProject | '')}
              className="bg-transparent text-xs focus:outline-none"
            >
              <option value="">No Grouping</option>
              <option value="production_status">Group: Production Status</option>
              <option value="builder_name">Group: Builder Name</option>
              <option value="jlpl_engineer">Group: JLPL Engineer</option>
              <option value="customer_code">Group: Customer Code</option>
              <option value="is17900">Group: IS17900</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowSaveViewModal(true)}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Save View
          </button>
        </div>
      </div>

      {/* Multi-Filter Drawer */}
      {showFilters && (
        <div className="grid grid-cols-1 gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-3 lg:grid-cols-6">
          <FilterSelect
            label="Production Status"
            value={statusFilter}
            options={productionStatuses}
            onChange={setStatusFilter}
          />
          <FilterSelect
            label="Builder"
            value={builderFilter}
            options={uniqueBuilders}
            onChange={setBuilderFilter}
          />
          <FilterSelect
            label="JLPL Engineer"
            value={engineerFilter}
            options={uniqueEngineers}
            onChange={setEngineerFilter}
          />
          <FilterSelect
            label="IS17900"
            value={is17900Filter}
            options={is17900Options}
            onChange={setIs17900Filter}
          />
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              Min Agreement (₹)
            </label>
            <input
              type="number"
              value={minAgreement}
              onChange={(e) => setMinAgreement(e.target.value)}
              placeholder="e.g. 1000000"
              className="w-full border border-slate-300 px-2 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              Min Balance (₹)
            </label>
            <input
              type="number"
              value={minBalance}
              onChange={(e) => setMinBalance(e.target.value)}
              placeholder="e.g. 500000"
              className="w-full border border-slate-300 px-2 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          Showing <strong className="text-slate-900">{filteredAndSorted.length}</strong> project
          {filteredAndSorted.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto border border-slate-200 bg-white md:block">
        {grouped.map((grp) => {
          const payAuthorized = grp.items.filter((x) => x.permissions?.payments?.read);
          return (
            <div key={grp.label || 'all'}>
              {groupBy && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    {grp.label} ({grp.items.length})
                  </span>
                  {payAuthorized.length > 0 && (
                    <div className="tabular-nums flex items-center gap-4 text-[11px] text-slate-600">
                      <span>
                        Agreement:{' '}
                        <strong className="text-slate-900">
                          {formatINR(
                            payAuthorized.reduce((s, x) => s + Number(x.agreement_value ?? 0), 0)
                          )}
                        </strong>
                      </span>
                      <span>
                        Received:{' '}
                        <strong className="text-emerald-700">
                          {formatINR(
                            payAuthorized.reduce((s, x) => s + Number(x.received_total ?? 0), 0)
                          )}
                        </strong>
                      </span>
                      <span>
                        Balance:{' '}
                        <strong className="text-slate-900">
                          {formatINR(payAuthorized.reduce((s, x) => s + Number(x.balance ?? 0), 0))}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-9 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={
                          filteredAndSorted.length > 0 &&
                          selectedIds.size === filteredAndSorted.length
                        }
                        onChange={toggleSelectAll}
                        className="accent-slate-900"
                      />
                    </th>
                    {visibleColumns.map((col) => (
                      <th
                        key={col.key}
                        onClick={() => handleSort(col.key)}
                        className={`cursor-pointer whitespace-nowrap px-3 py-2.5 hover:text-slate-900 ${
                          col.align === 'right' ? 'text-right' : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {col.label}
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grp.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={visibleColumns.length + 1}
                        className="px-4 py-10 text-center text-xs text-slate-500"
                      >
                        No projects match your current filters.
                      </td>
                    </tr>
                  ) : (
                    grp.items.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => onOpenProject(p)}
                        className="cursor-pointer transition-colors hover:bg-slate-50"
                      >
                        <td
                          className="px-3 py-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.has(p.id)}
                            onChange={() => {
                              const next = new Set(selectedIds);
                              if (next.has(p.id)) next.delete(p.id);
                              else next.add(p.id);
                              setSelectedIds(next);
                            }}
                            className="accent-slate-900"
                          />
                        </td>
                        {visibleColumns.map((col) => (
                          <td
                            key={col.key}
                            className={`max-w-[240px] truncate px-3 py-2.5 text-slate-700 ${
                              col.align === 'right' ? 'text-right' : ''
                            }`}
                          >
                            {renderCell(p, col)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>

      {/* Mobile Compact Card List (Mandatory 4 identifiers always visible without horizontal scroll) */}
      <div className="space-y-2.5 md:hidden">
        {filteredAndSorted.length === 0 ? (
          <div className="border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No projects match your current filters.
          </div>
        ) : (
          filteredAndSorted.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpenProject(p)}
              className="block w-full border border-slate-200 bg-white p-4 text-left active:bg-slate-50"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {p.job_number}
                </span>
                <span
                  className={`border px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(
                    p.production_status
                  )}`}
                >
                  {p.production_status}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">{p.site_name}</p>
              <p className="text-xs text-slate-500">{p.builder_name}</p>
              {p.permissions?.payments?.read && (
                <div className="tabular-nums mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                  <span>Agreement: {formatINR(p.agreement_value)}</span>
                  <span>Balance: {formatINR(p.balance)}</span>
                </div>
              )}
            </button>
          ))
        )}
      </div>

      {/* Save View Modal */}
      {showSaveViewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-sm border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">Save Current View</h3>
            <p className="mt-1 text-xs text-slate-500">
              Saves your active columns, filters, sorting, and grouping.
            </p>
            <input
              type="text"
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              placeholder="e.g., Pending Payments - Mumbai"
              className="mt-3 w-full border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveViewModal(false)}
                className="border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveView()}
                className="bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Save View
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterSelect({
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
      <label className="mb-1 block text-[11px] font-medium text-slate-500">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
      >
        <option value="">All</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>
  );
}
