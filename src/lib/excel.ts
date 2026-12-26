import * as XLSX from 'xlsx';
import type { AccessibleProject } from '../types/database';
import { ALL_COLUMNS, canReadColumn, type ColumnDef } from './columns';

export function exportProjectsToExcel(
  projects: AccessibleProject[],
  visibleColumnKeys: Array<keyof AccessibleProject>,
  filename: string,
  groupByField?: keyof AccessibleProject | null
) {
  const columns: ColumnDef[] = visibleColumnKeys
    .map((k) => ALL_COLUMNS.find((c) => c.key === k))
    .filter((c): c is ColumnDef => Boolean(c));

  // Filter out columns that NO project in the export can read
  const exportableCols = columns.filter((col) =>
    projects.some((p) => canReadColumn(p, col))
  );

  const rows = projects.map((p) => {
    const row: Record<string, string | number> = {};
    for (const col of exportableCols) {
      if (!canReadColumn(p, col)) {
        row[col.label] = 'Restricted';
        continue;
      }
      const val = p[col.key];
      row[col.label] = val === null || val === undefined ? '' : (val as string | number);
    }
    return row;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Projects');

  // Subtotal sheet (only aggregates projects where the user has payments read permission)
  const paymentAuthorized = projects.filter((p) => p.permissions?.payments?.read);
  if (paymentAuthorized.length > 0) {
    const summaryRows: Array<Record<string, string | number>> = [];

    if (groupByField) {
      const groups = new Map<string, AccessibleProject[]>();
      for (const p of paymentAuthorized) {
        const key = String(p[groupByField] ?? 'Unspecified');
        const list = groups.get(key) ?? [];
        list.push(p);
        groups.set(key, list);
      }
      for (const [groupLabel, items] of groups.entries()) {
        summaryRows.push({
          Group: groupLabel,
          Projects: items.length,
          'Agreement Value (INR)': items.reduce((s, x) => s + Number(x.agreement_value ?? 0), 0),
          'Due Amount (INR)': items.reduce((s, x) => s + Number(x.due_amount ?? 0), 0),
          'Received Total (INR)': items.reduce((s, x) => s + Number(x.received_total ?? 0), 0),
          'Balance (INR)': items.reduce((s, x) => s + Number(x.balance ?? 0), 0),
        });
      }
    }

    summaryRows.push({
      Group: 'Grand Total (Authorized)',
      Projects: paymentAuthorized.length,
      'Agreement Value (INR)': paymentAuthorized.reduce((s, x) => s + Number(x.agreement_value ?? 0), 0),
      'Due Amount (INR)': paymentAuthorized.reduce((s, x) => s + Number(x.due_amount ?? 0), 0),
      'Received Total (INR)': paymentAuthorized.reduce((s, x) => s + Number(x.received_total ?? 0), 0),
      'Balance (INR)': paymentAuthorized.reduce((s, x) => s + Number(x.balance ?? 0), 0),
    });

    const summaryWs = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Financial Subtotals');
  }

  XLSX.writeFile(wb, filename);
}

export interface ParsedWorkbook {
  sheetNames: string[];
  workbook: XLSX.WorkBook;
}

export async function parseExcelFile(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  return { sheetNames: workbook.SheetNames, workbook };
}

export function readSheetRows(workbook: XLSX.WorkBook, sheetName: string): {
  headers: string[];
  rows: Array<Record<string, unknown>>;
} {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return { headers: [], rows: [] };
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { headers, rows };
}

export function parseNumericCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹$,%\s]/g, '').replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}
