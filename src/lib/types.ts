export type CellValue = string;

/** A data row uses a stable internal id so undo can restore it in place. */
export interface TableRow {
  id: string;
  cells: Record<string, CellValue>;
}

export interface ParsedTable {
  columns: string[];
  rows: TableRow[];
}

export type EnvironmentKind = "sample" | "file";

export interface Environment {
  id: string;
  name: string;
  sourceName: string;
  columns: string[];
  /** Original rows. A deleted row stays here so Undo can restore it. */
  rows: TableRow[];
  deletedRowIds: string[];
  kind: EnvironmentKind;
  /** Increases when a new file replaces this environment's table. */
  revision: number;
}

export interface WorkspaceState {
  environments: Environment[];
  baselineId: string | null;
  identifierColumn: string | null;
  selectedEnvironmentId: string | null;
  nextEnvironmentNumber: number;
}

export type ImportIssueCode =
  | "empty-file"
  | "unsupported-type"
  | "empty-table"
  | "empty-header"
  | "duplicate-column"
  | "extra-values"
  | "parse-error"
  | "read-error"
  | "missing-identifier-column"
  | "empty-identifier"
  | "duplicate-identifier"
  | "no-identifier-candidate"
  | "column-mismatch"
  | "import-target";

export interface ImportIssue {
  code: ImportIssueCode;
  message: string;
}

export interface ImportFailure {
  fileName: string;
  issues: ImportIssue[];
}

export type ParseResult = { ok: true; table: ParsedTable } | { ok: false; issues: ImportIssue[] };

export type DifferenceType =
  "missing-row" | "extra-row" | "changed-value" | "missing-column" | "extra-column";

export interface DifferenceItem {
  id: string;
  type: DifferenceType;
  /** Null for column-level differences. */
  identifier: string | null;
  /** Null for row-level differences. */
  column: string | null;
  baselineValue: string | null;
  environmentValue: string | null;
}

export type DifferenceSummary = Record<DifferenceType, number>;

export type SortDirection = "asc" | "desc";

export interface PaginationInfo {
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
  from: number;
  to: number;
}

export type PaginationItem = number | "ellipsis";

export type ExportFormat = "csv" | "xlsx";

export type ExportScope = "filtered" | "selected" | "row";

export type ViewMode = "records" | "differences";

/** Import files as new environments, replace the selected environment, or add rows to it. */
export type ImportTarget = "new" | "replace" | "add";
