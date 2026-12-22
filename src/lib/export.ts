import Papa from "papaparse";
import type { ExportFormat, ExportScope, TableRow } from "@/lib/types";

export const CSV_MIME_TYPE = "text/csv;charset=utf-8";
export const XLSX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const SPREADSHEET_FORMULA_START = /^[=+\-@\t\r]/;
const LEADING_SPACE_FORMULA_START = /^\s+[=+\-@]/;

/**
 * Stops spreadsheet formula injection. Text that starts with =, +, -, @,
 * a tab, a carriage return, or whitespace followed by a formula character
 * gets a leading apostrophe so the spreadsheet stores it as text.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  if (SPREADSHEET_FORMULA_START.test(value) || LEADING_SPACE_FORMULA_START.test(value)) {
    return `'${value}`;
  }
  return value;
}

/** Header and body cells are sanitized before either export format sees them. */
export function buildExportMatrix(
  columns: readonly string[],
  rows: readonly TableRow[],
): string[][] {
  const header = columns.map((column) => sanitizeSpreadsheetCell(column));
  const body = rows.map((row) =>
    columns.map((column) => sanitizeSpreadsheetCell(row.cells[column] ?? "")),
  );
  return [header, ...body];
}

export function serializeCsv(columns: readonly string[], rows: readonly TableRow[]): string {
  return Papa.unparse(buildExportMatrix(columns, rows), {
    newline: "\r\n",
  });
}

export function sanitizeSheetName(name: string): string {
  const cleaned = name
    .replace(/[[\]*?:/\\]/g, " ")
    .replace(/^'+|'+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return cleaned === "" ? "Data" : cleaned;
}

export async function createXlsxBlob(
  columns: readonly string[],
  rows: readonly TableRow[],
  sheetName = "Data",
): Promise<Blob> {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet(sanitizeSheetName(sheetName));
  worksheet.addRows(buildExportMatrix(columns, rows));
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: XLSX_MIME_TYPE });
}

export async function createExportBlob(
  columns: readonly string[],
  rows: readonly TableRow[],
  format: ExportFormat,
  sheetName?: string,
): Promise<Blob> {
  if (format === "csv") {
    return new Blob([serializeCsv(columns, rows)], {
      type: CSV_MIME_TYPE,
    });
  }
  return createXlsxBlob(columns, rows, sheetName);
}

function sanitizeFilePart(value: string, fallback: string): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return cleaned === "" ? fallback : cleaned;
}

export interface ExportFilenameInput {
  environmentName: string;
  format: ExportFormat;
  scope: ExportScope;
  count?: number;
  rowIdentifier?: string;
}

export function buildExportFilename({
  environmentName,
  format,
  scope,
  count = 0,
  rowIdentifier,
}: ExportFilenameInput): string {
  const base = sanitizeFilePart(environmentName, "environment");
  let suffix = "filtered";

  if (scope === "selected") {
    suffix = `selected-${count}`;
  } else if (scope === "row") {
    suffix = `row-${sanitizeFilePart(rowIdentifier ?? "row", "row")}`;
  }

  return `${base}-${suffix}.${format}`;
}

/** Triggers a browser download. No network request is made. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export interface DownloadRowsInput {
  columns: readonly string[];
  rows: readonly TableRow[];
  format: ExportFormat;
  filename: string;
  sheetName?: string;
}

/** Builds the file and starts the download. Returns false for an empty set. */
export async function downloadRows({
  columns,
  rows,
  format,
  filename,
  sheetName,
}: DownloadRowsInput): Promise<boolean> {
  if (rows.length === 0) {
    return false;
  }
  const blob = await createExportBlob(columns, rows, format, sheetName);
  downloadBlob(blob, filename);
  return true;
}
