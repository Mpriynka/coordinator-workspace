import { useState } from 'react';
import { X, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import type * as XLSX from 'xlsx';
import { parseExcelFile, parseNumericCell, readSheetRows } from '../lib/excel';
import { supabase } from '../lib/supabase';
import type { AccessibleProject } from '../types/database';

interface ExcelImportModalProps {
  open: boolean;
  currentUserId: string;
  existingProjects: AccessibleProject[];
  onClose: () => void;
  onImported: () => void;
}

const TARGET_FIELDS: Array<{ key: string; label: string; required?: boolean }> = [
  { key: 'job_number', label: 'Job Number', required: true },
  { key: 'site_name', label: 'Site Name', required: true },
  { key: 'builder_name', label: 'Builder Name', required: true },
  { key: 'production_status', label: 'Production Status' },
  { key: 'site_address', label: 'Site Address' },
  { key: 'jlpl_engineer', label: 'JLPL Engineer' },
  { key: 'customer_code', label: 'Customer Code' },
  { key: 'site_contact', label: 'Site Contact' },
  { key: 'site_email', label: 'Site Email' },
  { key: 'agreement_value', label: 'Agreement Value' },
  { key: 'payment_terms', label: 'Payment Terms' },
  { key: 'due_percentage', label: 'Due %' },
  { key: 'floor_designation', label: 'Floor Designation' },
  { key: 'capacity', label: 'Capacity' },
  { key: 'stops', label: 'Stops' },
  { key: 'speed', label: 'Speed' },
  { key: 'finish', label: 'Finish' },
  { key: 'is17900', label: 'IS17900' },
  { key: 'gad_status', label: 'GAD Status' },
  { key: 'pwd_contact_number', label: 'PWD Contact' },
  { key: 'pwd_email', label: 'PWD Email' },
  { key: 'special_remarks', label: 'Special Remarks' },
];

export function ExcelImportModal({
  open,
  currentUserId,
  existingProjects,
  onClose,
  onImported,
}: ExcelImportModalProps) {
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [duplicatePolicy, setDuplicatePolicy] = useState<'skip' | 'update'>('skip');
  const [importing, setImporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [errorList, setErrorList] = useState<string[]>([]);
  const [summary, setSummary] = useState({ total: 0, success: 0, failed: 0 });

  if (!open) return null;

  const existingByJob = new Map(
    existingProjects.map((p) => [p.job_number.trim().toLowerCase(), p])
  );

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setParseError(null);
    try {
      setFileName(file.name);
      const parsed = await parseExcelFile(file);
      if (!parsed.sheetNames.length) {
        setParseError('No worksheets found in this file.');
        return;
      }
      setWorkbook(parsed.workbook);
      setSheetNames(parsed.sheetNames);
      const first = parsed.sheetNames[0] ?? '';
      setSelectedSheet(first);
      if (first) loadSheet(parsed.workbook, first);
      setStep('map');
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to read Excel file. Please check the format.'
      );
    }
  }

  function loadSheet(wb: XLSX.WorkBook, sheet: string) {
    const { headers: hdrs, rows } = readSheetRows(wb, sheet);
    setHeaders(hdrs);
    setRawRows(rows);
    const autoMap: Record<string, string> = {};
    for (const tf of TARGET_FIELDS) {
      const match = hdrs.find(
        (h) =>
          h.toLowerCase().replace(/[^a-z0-9]/g, '') ===
          tf.label.toLowerCase().replace(/[^a-z0-9]/g, '')
      );
      if (match) autoMap[tf.key] = match;
    }
    setMapping(autoMap);
  }

  const mappedRows = rawRows.map((r, idx) => {
    const record: Record<string, string> = {};
    for (const tf of TARGET_FIELDS) {
      const src = mapping[tf.key];
      record[tf.key] = src ? String(r[src] ?? '').trim() : '';
    }
    const jobKey = record.job_number.toLowerCase();
    const isDuplicate = Boolean(jobKey && existingByJob.has(jobKey));
    const isValid = Boolean(record.job_number && record.site_name && record.builder_name);
    return { rowNum: idx + 2, record, isDuplicate, isValid };
  });

  async function runImport() {
    setImporting(true);
    setErrorList([]);
    let success = 0;
    let failed = 0;
    const errs: string[] = [];

    for (const item of mappedRows) {
      if (!item.isValid) {
        failed++;
        errs.push(`Row ${item.rowNum}: Missing Job Number, Site Name, or Builder Name.`);
        continue;
      }

      const agVal = parseNumericCell(item.record.agreement_value);
      const duePct = parseNumericCell(item.record.due_percentage);
      const stopsVal = parseNumericCell(item.record.stops);
      const speedVal = parseNumericCell(item.record.speed);

      const existing = existingByJob.get(item.record.job_number.toLowerCase());
      if (existing) {
        if (duplicatePolicy === 'skip') {
          failed++;
          errs.push(`Row ${item.rowNum} (${item.record.job_number}): Skipped duplicate.`);
          continue;
        }
        const { error } = await supabase.rpc('update_project_fields', {
          p_project_id: existing.id,
          p_updates: {
            site_name: item.record.site_name,
            builder_name: item.record.builder_name,
            ...(item.record.production_status ? { production_status: item.record.production_status } : {}),
            ...(item.record.site_address ? { site_address: item.record.site_address } : {}),
            ...(item.record.jlpl_engineer ? { jlpl_engineer: item.record.jlpl_engineer } : {}),
            ...(item.record.customer_code ? { customer_code: item.record.customer_code } : {}),
            ...(agVal !== null ? { agreement_value: agVal } : {}),
          },
        });
        if (error) {
          failed++;
          errs.push(`Row ${item.rowNum} (${item.record.job_number}): ${error.message}`);
        } else {
          success++;
        }
        continue;
      }

      const { error } = await supabase.from('projects').insert({
        job_number: item.record.job_number,
        site_name: item.record.site_name,
        builder_name: item.record.builder_name,
        production_status: item.record.production_status || 'Enquiry / Initial',
        site_address: item.record.site_address || null,
        jlpl_engineer: item.record.jlpl_engineer || null,
        customer_code: item.record.customer_code || null,
        site_contact: item.record.site_contact || null,
        site_email: item.record.site_email || null,
        agreement_value: agVal ?? 0,
        payment_terms: item.record.payment_terms || null,
        due_percentage: duePct !== null ? Math.min(100, Math.max(0, duePct)) : 0,
        floor_designation: item.record.floor_designation || null,
        capacity: item.record.capacity || null,
        stops: stopsVal !== null ? Math.max(0, Math.round(stopsVal)) : null,
        speed: speedVal !== null ? Math.max(0, speedVal) : null,
        finish: item.record.finish || null,
        is17900: item.record.is17900 || 'To Be Confirmed',
        gad_status: item.record.gad_status || 'Pending',
        pwd_contact_number: item.record.pwd_contact_number || null,
        pwd_email: item.record.pwd_email || null,
        special_remarks: item.record.special_remarks || null,
        created_by: currentUserId,
        updated_by: currentUserId,
      });
      if (error) {
        failed++;
        errs.push(`Row ${item.rowNum} (${item.record.job_number}): ${error.message}`);
      } else {
        success++;
      }
    }

    await supabase.from('import_history').insert({
      uploaded_by: currentUserId,
      file_name: fileName,
      total_rows: mappedRows.length,
      successful_rows: success,
      failed_rows: failed,
    });

    setErrorList(errs.slice(0, 15));
    setSummary({ total: mappedRows.length, success, failed });
    setImporting(false);
    setStep('done');
    onImported();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Import Projects from Excel</h2>
            <p className="text-xs text-slate-500">
              Upload `.xlsx`, map columns, validate mandatory fields, and resolve duplicates.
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

        <div className="flex-1 overflow-y-auto p-5">
          {step === 'upload' && (
            <div className="space-y-3">
              {parseError && (
                <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {parseError}
                </div>
              )}
              <label className="flex cursor-pointer flex-col items-center justify-center border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center hover:border-slate-500">
                <Upload className="mb-3 h-8 w-8 text-slate-400" />
                <span className="text-xs font-semibold text-slate-800">
                  Select an Excel (.xlsx, .xls) or CSV file
                </span>
                <span className="mt-1 text-[11px] text-slate-500">
                  Required columns: Job Number, Site Name, Builder Name
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e.target.files?.[0])}
                />
              </label>
            </div>
          )}

          {step === 'map' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-slate-50 p-3">
                <span className="text-xs font-medium text-slate-700">
                  File: <strong>{fileName}</strong> ({rawRows.length} rows)
                </span>
                <select
                  value={selectedSheet}
                  onChange={(e) => {
                    setSelectedSheet(e.target.value);
                    if (workbook) loadSheet(workbook, e.target.value);
                  }}
                  className="border border-slate-300 bg-white px-2.5 py-1 text-xs"
                >
                  {sheetNames.map((s) => (
                    <option key={s} value={s}>
                      Sheet: {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {TARGET_FIELDS.map((tf) => (
                  <div key={tf.key} className="flex items-center justify-between gap-2 border border-slate-200 px-3 py-2">
                    <span className="text-xs font-medium text-slate-700">
                      {tf.label} {tf.required && <span className="text-red-600">*</span>}
                    </span>
                    <select
                      value={mapping[tf.key] ?? ''}
                      onChange={(e) => setMapping({ ...mapping, [tf.key]: e.target.value })}
                      className="max-w-[170px] border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">— Ignore —</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 'preview' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-slate-50 p-3 text-xs">
                <span>
                  Valid: <strong>{mappedRows.filter((r) => r.isValid).length}</strong> · Invalid:{' '}
                  <strong className="text-red-600">
                    {mappedRows.filter((r) => !r.isValid).length}
                  </strong>{' '}
                  · Duplicates:{' '}
                  <strong className="text-amber-700">
                    {mappedRows.filter((r) => r.isDuplicate).length}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">Duplicate Job No.:</span>
                  <select
                    value={duplicatePolicy}
                    onChange={(e) => setDuplicatePolicy(e.target.value as 'skip' | 'update')}
                    className="border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="skip">Skip Duplicates</option>
                    <option value="update">Update Existing (if permitted)</option>
                  </select>
                </div>
              </div>

              <div className="max-h-72 overflow-auto border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Job No.</th>
                      <th className="px-3 py-2">Site Name</th>
                      <th className="px-3 py-2">Builder</th>
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mappedRows.slice(0, 50).map((r) => (
                      <tr key={r.rowNum}>
                        <td className="px-3 py-2 text-slate-400">{r.rowNum}</td>
                        <td className="px-3 py-2 font-mono">{r.record.job_number || '—'}</td>
                        <td className="px-3 py-2">{r.record.site_name || '—'}</td>
                        <td className="px-3 py-2">{r.record.builder_name || '—'}</td>
                        <td className="px-3 py-2">
                          {!r.isValid ? (
                            <span className="inline-flex items-center gap-1 text-red-600">
                              <AlertCircle className="h-3.5 w-3.5" /> Missing required fields
                            </span>
                          ) : r.isDuplicate ? (
                            <span className="text-amber-700">
                              Duplicate ({duplicatePolicy === 'skip' ? 'Will Skip' : 'Will Update'})
                            </span>
                          ) : (
                            <span className="text-emerald-700">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 'done' && (
            <div className="space-y-4 py-6">
              <div className="text-center">
                <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">Import Completed</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Total: {summary.total} · Imported/Updated: {summary.success} · Skipped/Failed:{' '}
                  {summary.failed}
                </p>
              </div>
              {errorList.length > 0 && (
                <div className="max-h-40 overflow-y-auto border border-red-200 bg-red-50 p-3 text-left text-[11px] text-red-800">
                  <p className="mb-1 font-semibold">Row Details:</p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {errorList.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          {step === 'map' && (
            <>
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep('preview')}
                className="bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Preview Import
              </button>
            </>
          )}
          {step === 'preview' && (
            <>
              <button
                type="button"
                onClick={() => setStep('map')}
                className="border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void runImport()}
                className="bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {importing ? 'Importing...' : 'Confirm Import'}
              </button>
            </>
          )}
          {step === 'done' && (
            <button
              type="button"
              onClick={onClose}
              className="bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
