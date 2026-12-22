import type {
  DifferenceItem,
  DifferenceSummary,
  DifferenceType,
  SortDirection,
  TableRow,
} from "@/lib/types";

export const DIFFERENCE_TYPES: readonly DifferenceType[] = [
  "missing-row",
  "extra-row",
  "changed-value",
  "missing-column",
  "extra-column",
];

export const DIFFERENCE_TYPE_LABELS: Record<DifferenceType, string> = {
  "missing-row": "Missing row",
  "extra-row": "Extra row",
  "changed-value": "Changed value",
  "missing-column": "Missing column",
  "extra-column": "Extra column",
};

export const DIFFERENCE_TYPE_ORDER: Record<DifferenceType, number> = {
  "missing-row": 0,
  "extra-row": 1,
  "changed-value": 2,
  "missing-column": 3,
  "extra-column": 4,
};

export type DifferenceSortKey = "type" | "identifier" | "column" | "baseline" | "environment";

export interface DifferenceFilters {
  query: string;
  type: DifferenceType | "all";
  column: string | "all";
}

export interface CompareTablesInput {
  baselineColumns: readonly string[];
  baselineRows: readonly TableRow[];
  environmentColumns: readonly string[];
  environmentRows: readonly TableRow[];
  identifierColumn: string;
}

export function getIdentifierValue(row: TableRow, identifierColumn: string): string {
  return (row.cells[identifierColumn] ?? "").trim();
}

/** Returns the first row for each identifier. Validation prevents duplicates. */
export function buildRowIndex(
  rows: readonly TableRow[],
  identifierColumn: string,
): Map<string, TableRow> {
  const index = new Map<string, TableRow>();
  rows.forEach((row) => {
    const identifier = getIdentifierValue(row, identifierColumn);
    if (!index.has(identifier)) {
      index.set(identifier, row);
    }
  });
  return index;
}

export function createEmptyDifferenceSummary(): DifferenceSummary {
  return {
    "missing-row": 0,
    "extra-row": 0,
    "changed-value": 0,
    "missing-column": 0,
    "extra-column": 0,
  };
}

/**
 * Compares one environment with the baseline using one identifier column.
 * Row differences come first, then column differences. The view re-sorts them.
 */
export function compareTables(input: CompareTablesInput): DifferenceItem[] {
  const { baselineColumns, baselineRows, environmentColumns, environmentRows, identifierColumn } =
    input;

  const baselineColumnSet = new Set(baselineColumns);
  const environmentColumnSet = new Set(environmentColumns);
  const sharedColumns = baselineColumns.filter(
    (column) => column !== identifierColumn && environmentColumnSet.has(column),
  );
  const missingColumns = baselineColumns.filter((column) => !environmentColumnSet.has(column));
  const extraColumns = environmentColumns.filter((column) => !baselineColumnSet.has(column));

  const baselineIndex = buildRowIndex(baselineRows, identifierColumn);
  const environmentIndex = buildRowIndex(environmentRows, identifierColumn);
  const differences: DifferenceItem[] = [];

  baselineRows.forEach((baselineRow) => {
    const identifier = getIdentifierValue(baselineRow, identifierColumn);
    if (!environmentIndex.has(identifier)) {
      differences.push({
        id: `missing-row:${identifier}`,
        type: "missing-row",
        identifier,
        column: null,
        baselineValue: null,
        environmentValue: null,
      });
    }
  });

  environmentRows.forEach((environmentRow) => {
    const identifier = getIdentifierValue(environmentRow, identifierColumn);
    if (!baselineIndex.has(identifier)) {
      differences.push({
        id: `extra-row:${identifier}`,
        type: "extra-row",
        identifier,
        column: null,
        baselineValue: null,
        environmentValue: null,
      });
    }
  });

  baselineRows.forEach((baselineRow) => {
    const identifier = getIdentifierValue(baselineRow, identifierColumn);
    const environmentRow = environmentIndex.get(identifier);
    if (!environmentRow) {
      return;
    }

    sharedColumns.forEach((column) => {
      const baselineValue = baselineRow.cells[column] ?? "";
      const environmentValue = environmentRow.cells[column] ?? "";
      if (baselineValue !== environmentValue) {
        differences.push({
          id: `changed-value:${identifier}:${column}`,
          type: "changed-value",
          identifier,
          column,
          baselineValue,
          environmentValue,
        });
      }
    });
  });

  missingColumns.forEach((column) => {
    differences.push({
      id: `missing-column:${column}`,
      type: "missing-column",
      identifier: null,
      column,
      baselineValue: null,
      environmentValue: null,
    });
  });

  extraColumns.forEach((column) => {
    differences.push({
      id: `extra-column:${column}`,
      type: "extra-column",
      identifier: null,
      column,
      baselineValue: null,
      environmentValue: null,
    });
  });

  return differences;
}

export function summariseDifferences(differences: readonly DifferenceItem[]): DifferenceSummary {
  const summary = createEmptyDifferenceSummary();
  differences.forEach((difference) => {
    summary[difference.type] += 1;
  });
  return summary;
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function sortValue(item: DifferenceItem, key: Exclude<DifferenceSortKey, "type">): string | null {
  switch (key) {
    case "identifier":
      return item.identifier;
    case "column":
      return item.column;
    case "baseline":
      return item.baselineValue;
    case "environment":
      return item.environmentValue;
  }
}

function compareByType(a: DifferenceItem, b: DifferenceItem): number {
  return (
    DIFFERENCE_TYPE_ORDER[a.type] - DIFFERENCE_TYPE_ORDER[b.type] ||
    compareText(a.identifier ?? "", b.identifier ?? "") ||
    compareText(a.column ?? "", b.column ?? "")
  );
}

/** Sorts a copy of the differences. Empty text values sort after filled ones. */
export function sortDifferences(
  differences: readonly DifferenceItem[],
  key: DifferenceSortKey,
  direction: SortDirection,
): DifferenceItem[] {
  const sorted = [...differences];
  sorted.sort((a, b) => {
    if (key === "type") {
      const result = compareByType(a, b);
      return direction === "asc" ? result : -result;
    }

    const aValue = sortValue(a, key);
    const bValue = sortValue(b, key);
    const aMissing = aValue === null || aValue === "";
    const bMissing = bValue === null || bValue === "";

    // Empty and not-applicable values always stay at the end of the table.
    if (aMissing && bMissing) {
      const result = compareByType(a, b);
      return direction === "asc" ? result : -result;
    }
    if (aMissing) {
      return 1;
    }
    if (bMissing) {
      return -1;
    }

    const result = compareText(aValue ?? "", bValue ?? "") || compareByType(a, b);
    return direction === "asc" ? result : -result;
  });
  return sorted;
}

export function filterDifferences(
  differences: readonly DifferenceItem[],
  filters: DifferenceFilters,
): DifferenceItem[] {
  const query = filters.query.trim().toLocaleLowerCase();

  return differences.filter((difference) => {
    if (filters.type !== "all" && difference.type !== filters.type) {
      return false;
    }
    if (filters.column !== "all" && difference.column !== filters.column) {
      return false;
    }
    if (query === "") {
      return true;
    }

    const searchableText = [
      DIFFERENCE_TYPE_LABELS[difference.type],
      difference.identifier ?? "",
      difference.column ?? "",
      difference.baselineValue ?? "",
      difference.environmentValue ?? "",
    ]
      .join(" ")
      .toLocaleLowerCase();

    return searchableText.includes(query);
  });
}

/** Column choices keep the baseline order, then append extra environment columns. */
export function getDifferenceColumnOptions(
  baselineColumns: readonly string[],
  environmentColumns: readonly string[],
): string[] {
  const seen = new Set(baselineColumns);
  const extras = environmentColumns.filter((column) => !seen.has(column));
  return [...baselineColumns, ...extras];
}

/** Identifiers whose values differ in at least one shared column. */
export function getChangedIdentifiers(differences: readonly DifferenceItem[]): Set<string> {
  const identifiers = new Set<string>();
  differences.forEach((difference) => {
    if (difference.type === "changed-value" && difference.identifier !== null) {
      identifiers.add(difference.identifier);
    }
  });
  return identifiers;
}
