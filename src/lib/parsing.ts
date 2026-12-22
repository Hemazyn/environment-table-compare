import Papa from "papaparse";
import type { CellErrorValue, CellValue as ExcelCellValue, Row, Worksheet } from "exceljs";
import type { ImportIssue, ParsedTable, ParseResult, TableRow } from "@/lib/types";

export const SUPPORTED_EXTENSIONS = [".csv", ".xlsx"] as const;

const MAX_ROW_ISSUES = 3;
const PREFERRED_IDENTIFIER_NAMES = [
  "record_id",
  "record id",
  "recordid",
  "id",
  "identifier",
  "uuid",
  "key",
  "code",
];

type IdentifierCandidateResult =
  { ok: true; column: string } | { ok: false; issues: ImportIssue[] };

function failure(...issues: ImportIssue[]): ParseResult {
  return { ok: false, issues };
}

function stripByteOrderMark(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

export function getFileExtension(fileName: string): string {
  const baseName = fileName.split(/[\\/]/).pop() ?? "";
  const dotIndex = baseName.lastIndexOf(".");
  return dotIndex >= 0 ? baseName.slice(dotIndex).toLowerCase() : "";
}

export function isSupportedFileName(fileName: string): boolean {
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(getFileExtension(fileName));
}

/**
 * Turns raw rows into a table. The first row holds column names.
 * Data past the last named column is an error, not silently dropped.
 */
function buildTableFromRawRows(rawRows: string[][], rowNumbers?: number[]): ParseResult {
  if (rawRows.length === 0) {
    return failure({
      code: "empty-file",
      message: "The file is empty. Add a header row and at least one data row.",
    });
  }

  const headers = rawRows[0].map((cell) => stripByteOrderMark(cell).trim());
  while (headers.length > 0 && headers[headers.length - 1] === "") {
    headers.pop();
  }

  if (headers.length === 0) {
    return failure({
      code: "empty-header",
      message: "The header row is empty. Give every column a name.",
    });
  }

  const headerIssues: ImportIssue[] = [];
  const seenHeaders = new Map<string, string>();

  headers.forEach((header, index) => {
    if (header === "") {
      headerIssues.push({
        code: "empty-header",
        message: `Column ${index + 1} has no name. Give every column a name.`,
      });
      return;
    }

    const key = header.toLocaleLowerCase();
    if (seenHeaders.has(key)) {
      headerIssues.push({
        code: "duplicate-column",
        message: `Column name "${header}" appears more than once. Column names must be unique.`,
      });
    } else {
      seenHeaders.set(key, header);
    }
  });

  if (headerIssues.length > 0) {
    return { ok: false, issues: headerIssues };
  }

  const issues: ImportIssue[] = [];
  const rows: TableRow[] = [];
  const dataRows = rawRows.slice(1);

  dataRows.forEach((rawRow, dataIndex) => {
    const cellValues = rawRow.map((cell) => stripByteOrderMark(cell));
    if (cellValues.every((value) => value.trim() === "")) {
      return;
    }

    const spreadsheetRow = rowNumbers?.[dataIndex + 1] ?? dataIndex + 2;
    const extraCells = cellValues.slice(headers.length).filter((value) => value.trim() !== "");

    if (extraCells.length > 0 && issues.length < MAX_ROW_ISSUES) {
      issues.push({
        code: "extra-values",
        message: `Row ${spreadsheetRow} has data past the last named column ("${headers[headers.length - 1]}"). Add a column name or remove the extra values.`,
      });
    }

    const cells: Record<string, string> = {};
    headers.forEach((header, columnIndex) => {
      cells[header] = cellValues[columnIndex] ?? "";
    });

    rows.push({ id: `row-${rows.length + 1}`, cells });
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  if (rows.length === 0) {
    return failure({
      code: "empty-table",
      message: "The file has column names but no data rows.",
    });
  }

  return { ok: true, table: { columns: headers, rows } };
}

/** Parses comma-separated text. Throws no errors; issues are returned. */
export function parseCsvText(text: string): ParseResult {
  const cleanText = stripByteOrderMark(text);
  if (cleanText.trim() === "") {
    return failure({
      code: "empty-file",
      message: "The file is empty. Add a header row and at least one data row.",
    });
  }

  const parsed = Papa.parse<string[]>(cleanText, {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });

  if (parsed.errors.length > 0) {
    const issues = parsed.errors.slice(0, MAX_ROW_ISSUES).map((error) => ({
      code: "parse-error" as const,
      message: `CSV error${error.row !== undefined ? ` near row ${error.row + 1}` : ""}: ${error.message}`,
    }));
    return { ok: false, issues };
  }

  return buildTableFromRawRows(parsed.data);
}

function normalizeDate(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const iso = date.toISOString();
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
}

function normalizePrimitiveExcelValue(
  value: string | number | boolean | Date | CellErrorValue | undefined,
): string {
  if (value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  if (value instanceof Date) {
    return normalizeDate(value);
  }
  return value.error;
}

function normalizeExcelCellValue(value: ExcelCellValue): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  if (value instanceof Date) {
    return normalizeDate(value);
  }
  if ("richText" in value) {
    return value.richText.map((part) => part.text).join("");
  }
  if ("hyperlink" in value) {
    return value.text;
  }
  if ("formula" in value || "sharedFormula" in value) {
    return normalizePrimitiveExcelValue(value.result);
  }
  return value.error;
}

function worksheetToRawRows(worksheet: Worksheet): {
  rawRows: string[][];
  rowNumbers: number[];
} {
  const collected: { row: Row; rowNumber: number }[] = [];
  let maxColumns = 0;

  worksheet.eachRow({ includeEmpty: false }, (row: Row, rowNumber: number) => {
    if (row.actualCellCount === 0) {
      return;
    }
    collected.push({ row, rowNumber });
    maxColumns = Math.max(maxColumns, row.cellCount);
  });

  const rawRows = collected.map(({ row }) => {
    const values: string[] = [];
    for (let column = 1; column <= maxColumns; column += 1) {
      values.push(normalizeExcelCellValue(row.getCell(column).value));
    }
    return values;
  });

  return {
    rawRows,
    rowNumbers: collected.map(({ rowNumber }) => rowNumber),
  };
}

/** Reads the first worksheet of an .xlsx workbook. */
export async function parseXlsxData(data: ArrayBuffer): Promise<ParseResult> {
  try {
    const { Workbook } = await import("exceljs");
    const workbook = new Workbook();
    await workbook.xlsx.load(data);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      return failure({
        code: "empty-file",
        message: "The workbook has no worksheets.",
      });
    }

    const { rawRows, rowNumbers } = worksheetToRawRows(worksheet);
    return buildTableFromRawRows(rawRows, rowNumbers);
  } catch {
    return failure({
      code: "read-error",
      message: "Could not read this .xlsx file. Make sure it is a valid Excel workbook.",
    });
  }
}

/** Parses one browser File into a table or a list of clear issues. */
export async function parseTableFile(file: File): Promise<ParseResult> {
  const extension = getFileExtension(file.name);

  if (!(SUPPORTED_EXTENSIONS as readonly string[]).includes(extension)) {
    return failure({
      code: "unsupported-type",
      message: extension
        ? `Unsupported file type "${extension}". Use a .csv or .xlsx file.`
        : "Unsupported file type. Use a .csv or .xlsx file.",
    });
  }

  if (file.size === 0) {
    return failure({
      code: "empty-file",
      message: "The file is empty. Add a header row and at least one data row.",
    });
  }

  try {
    if (extension === ".csv") {
      return parseCsvText(await file.text());
    }
    return await parseXlsxData(await file.arrayBuffer());
  } catch {
    return failure({
      code: "read-error",
      message: "Could not read this file. Check that it is not damaged.",
    });
  }
}

export function normalizeIdentifierValue(value: string | undefined): string {
  return (value ?? "").trim();
}

/** Checks one column for empty or repeated row identifiers. */
export function validateIdentifierColumn(
  columns: readonly string[],
  rows: readonly TableRow[],
  column: string,
): ImportIssue[] {
  if (!columns.includes(column)) {
    return [
      {
        code: "missing-identifier-column",
        message: `Identifier column "${column}" is missing. Every environment needs this column.`,
      },
    ];
  }

  const issues: ImportIssue[] = [];
  let emptyCount = 0;
  const occurrences = new Map<string, number>();

  rows.forEach((row) => {
    const identifier = normalizeIdentifierValue(row.cells[column]);
    if (identifier === "") {
      emptyCount += 1;
      return;
    }
    occurrences.set(identifier, (occurrences.get(identifier) ?? 0) + 1);
  });

  if (emptyCount > 0) {
    issues.push({
      code: "empty-identifier",
      message: `Column "${column}" has ${emptyCount} empty identifier value${emptyCount === 1 ? "" : "s"}. Every row needs an identifier.`,
    });
  }

  const duplicates = [...occurrences.entries()].filter(([, count]) => count > 1);
  if (duplicates.length > 0) {
    const examples = duplicates
      .slice(0, 3)
      .map(([value, count]) => `"${value}" (${count} times)`)
      .join(", ");
    issues.push({
      code: "duplicate-identifier",
      message: `Column "${column}" repeats ${duplicates.length} identifier value${duplicates.length === 1 ? "" : "s"}: ${examples}. Each row needs a unique identifier.`,
    });
  }

  return issues;
}

/**
 * Used for the first environment, when no identifier column is chosen yet.
 * Prefers common identifier names, then any column with unique, non-empty
 * values for every row.
 */
export function findIdentifierCandidate(
  columns: readonly string[],
  rows: readonly TableRow[],
): IdentifierCandidateResult {
  const preferred = columns.filter((column) =>
    PREFERRED_IDENTIFIER_NAMES.includes(column.trim().toLocaleLowerCase()),
  );
  const preferredSet = new Set(preferred);
  const ordered = [...preferred, ...columns.filter((column) => !preferredSet.has(column))];

  const issues: ImportIssue[] = [];
  for (const column of ordered) {
    const columnIssues = validateIdentifierColumn(columns, rows, column);
    if (columnIssues.length === 0) {
      return { ok: true, column };
    }
    for (const issue of columnIssues) {
      if (issues.length < MAX_ROW_ISSUES) {
        issues.push(issue);
      }
    }
  }

  return {
    ok: false,
    issues: [
      ...issues,
      {
        code: "no-identifier-candidate",
        message:
          "No column has a unique, non-empty value for every row. Fix an identifier column before importing.",
      },
    ],
  };
}

export function createTableFromColumns(
  columns: string[],
  rows: string[][],
  idPrefix = "row",
): ParsedTable {
  return {
    columns,
    rows: rows.map((values, index) => {
      const cells: Record<string, string> = {};
      columns.forEach((column, columnIndex) => {
        cells[column] = values[columnIndex] ?? "";
      });
      return { id: `${idPrefix}-${index + 1}`, cells };
    }),
  };
}
