import { getIdentifierValue } from "@/lib/comparison";
import type { SortDirection, TableRow } from "@/lib/types";

export type RowStatus = "changed" | "unchanged" | "extra";
export type RowStatusFilter = "all" | RowStatus;

export const ROW_STATUS_LABELS: Record<RowStatusFilter, string> = {
  all: "All rows",
  changed: "Changed from baseline",
  unchanged: "Unchanged from baseline",
  extra: "Not in baseline",
};

export interface RowFilters {
  query: string;
  /** "all" searches every cell. Any other value is a column name. */
  searchColumn: string | "all";
  status: RowStatusFilter;
}

export function getRowStatus(
  row: TableRow,
  identifierColumn: string,
  baselineIdentifiers: ReadonlySet<string>,
  changedIdentifiers: ReadonlySet<string>,
): RowStatus {
  const identifier = getIdentifierValue(row, identifierColumn);
  if (!baselineIdentifiers.has(identifier)) {
    return "extra";
  }
  return changedIdentifiers.has(identifier) ? "changed" : "unchanged";
}

export function countRowStatuses(
  rows: readonly TableRow[],
  identifierColumn: string,
  baselineIdentifiers: ReadonlySet<string>,
  changedIdentifiers: ReadonlySet<string>,
): Record<RowStatus, number> {
  const counts: Record<RowStatus, number> = {
    changed: 0,
    unchanged: 0,
    extra: 0,
  };
  rows.forEach((row) => {
    counts[getRowStatus(row, identifierColumn, baselineIdentifiers, changedIdentifiers)] += 1;
  });
  return counts;
}

export function filterRows(
  rows: readonly TableRow[],
  columns: readonly string[],
  identifierColumn: string,
  baselineIdentifiers: ReadonlySet<string>,
  changedIdentifiers: ReadonlySet<string>,
  filters: RowFilters,
): TableRow[] {
  const query = filters.query.trim().toLocaleLowerCase();

  return rows.filter((row) => {
    if (
      filters.status !== "all" &&
      getRowStatus(row, identifierColumn, baselineIdentifiers, changedIdentifiers) !==
        filters.status
    ) {
      return false;
    }

    if (query === "") {
      return true;
    }

    if (filters.searchColumn !== "all") {
      return (row.cells[filters.searchColumn] ?? "").toLocaleLowerCase().includes(query);
    }

    if (getIdentifierValue(row, identifierColumn).toLocaleLowerCase().includes(query)) {
      return true;
    }

    return columns.some((column) => (row.cells[column] ?? "").toLocaleLowerCase().includes(query));
  });
}

/** Stable sort by one cell. Text is compared as numbers when both are numeric. */
export function sortRows(
  rows: readonly TableRow[],
  column: string,
  direction: SortDirection,
): TableRow[] {
  const sorted = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const aValue = a.row.cells[column] ?? "";
      const bValue = b.row.cells[column] ?? "";
      const result = aValue.localeCompare(bValue, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      if (result !== 0) {
        return direction === "asc" ? result : -result;
      }
      return a.index - b.index;
    });

  return sorted.map(({ row }) => row);
}

export function filterAndSortRows(
  rows: readonly TableRow[],
  columns: readonly string[],
  identifierColumn: string,
  baselineIdentifiers: ReadonlySet<string>,
  changedIdentifiers: ReadonlySet<string>,
  filters: RowFilters,
  sortColumn: string,
  sortDirection: SortDirection,
): TableRow[] {
  return sortRows(
    filterRows(rows, columns, identifierColumn, baselineIdentifiers, changedIdentifiers, filters),
    sortColumn,
    sortDirection,
  );
}
