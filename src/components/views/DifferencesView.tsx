"use client";

import { useId, useMemo, useState } from "react";
import { Dropdown, type DropdownOption } from "@/components/dropdown";
import { DataTable, Pagination, type DataTableColumn } from "@/components/table";
import { Button, SearchIcon, XIcon } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  DIFFERENCE_TYPES,
  DIFFERENCE_TYPE_LABELS,
  filterDifferences,
  getDifferenceColumnOptions,
  sortDifferences,
  summariseDifferences,
  type DifferenceSortKey,
} from "@/lib/comparison";
import { PAGE_SIZE, getPageInfo, getPageSlice } from "@/lib/pagination";
import type { DifferenceItem, DifferenceType, SortDirection } from "@/lib/types";

export interface DifferencesViewProps {
  baselineName: string;
  environmentName: string;
  baselineColumns: readonly string[];
  environmentColumns: readonly string[];
  differences: readonly DifferenceItem[];
  isBaseline: boolean;
}

const SUMMARY_LABELS: Record<DifferenceType, string> = {
  "missing-row": "Missing rows",
  "extra-row": "Extra rows",
  "changed-value": "Changed values",
  "missing-column": "Missing columns",
  "extra-column": "Extra columns",
};

const SUMMARY_CLASSES: Record<DifferenceType, string> = {
  "missing-row":
    "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100",
  "extra-row":
    "border-violet-200 bg-violet-50 text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100",
  "changed-value":
    "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
  "missing-column":
    "border-orange-200 bg-orange-50 text-orange-950 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-100",
  "extra-column":
    "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-100",
};

const BADGE_CLASSES: Record<DifferenceType, string> = {
  "missing-row":
    "border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-100",
  "extra-row":
    "border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-100",
  "changed-value":
    "border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100",
  "missing-column":
    "border-orange-300 bg-orange-100 text-orange-950 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-100",
  "extra-column":
    "border-sky-300 bg-sky-100 text-sky-950 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100",
};

const ROW_CLASSES: Record<DifferenceType, string> = {
  "missing-row": "bg-rose-50/70 dark:bg-rose-950/20",
  "extra-row": "bg-violet-50/70 dark:bg-violet-950/20",
  "changed-value": "bg-amber-50/70 dark:bg-amber-950/20",
  "missing-column": "bg-orange-50/70 dark:bg-orange-950/20",
  "extra-column": "bg-sky-50/70 dark:bg-sky-950/20",
};

type DifferenceSide = "baseline" | "environment";

function getSideText(item: DifferenceItem, side: DifferenceSide): string {
  switch (item.type) {
    case "missing-row":
      return side === "baseline" ? "Row present" : "Row missing";
    case "extra-row":
      return side === "baseline" ? "Row missing" : "Row present";
    case "missing-column":
      return side === "baseline" ? "Column present" : "Column missing";
    case "extra-column":
      return side === "baseline" ? "Column missing" : "Column present";
    case "changed-value":
      return (side === "baseline" ? item.baselineValue : item.environmentValue) ?? "";
  }
}

function isMissingSide(item: DifferenceItem, side: DifferenceSide): boolean {
  if (item.type === "missing-row" || item.type === "missing-column") {
    return side === "environment";
  }
  if (item.type === "extra-row" || item.type === "extra-column") {
    return side === "baseline";
  }
  return false;
}

function DifferenceBadge({ type }: { type: DifferenceType }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        BADGE_CLASSES[type],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-70" />
      {DIFFERENCE_TYPE_LABELS[type]}
    </span>
  );
}

function DifferenceValue({ item, side }: { item: DifferenceItem; side: DifferenceSide }) {
  const text = getSideText(item, side);

  if (item.type !== "changed-value") {
    const missing = isMissingSide(item, side);
    return (
      <span
        className={cn(
          "text-xs font-medium whitespace-normal",
          missing ? "text-ink-subtle italic" : "text-ink",
        )}
      >
        {text}
      </span>
    );
  }

  if (text === "") {
    return <span className="text-xs text-ink-subtle italic">Empty value</span>;
  }

  return (
    <span
      className={cn(
        "block max-w-[22rem] min-w-[7rem] text-sm break-words whitespace-normal text-ink",
        side === "environment" && "font-medium",
      )}
    >
      {text}
    </span>
  );
}

/**
 * Differences against the baseline: missing rows, extra rows, changed values
 * and missing or extra columns. Every type has a colour and a text label.
 */
export function DifferencesView({
  baselineName,
  environmentName,
  baselineColumns,
  environmentColumns,
  differences,
  isBaseline,
}: DifferencesViewProps) {
  const searchId = useId();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<DifferenceType | "all">("all");
  const [columnFilter, setColumnFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<DifferenceSortKey>("type");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);

  const summary = useMemo(() => summariseDifferences(differences), [differences]);

  const filteredSorted = useMemo(() => {
    const filtered = filterDifferences(differences, {
      query,
      type: typeFilter,
      column: columnFilter,
    });
    return sortDifferences(filtered, sortKey, sortDirection);
  }, [columnFilter, differences, query, sortDirection, sortKey, typeFilter]);

  const pageInfo = getPageInfo(filteredSorted.length, page, PAGE_SIZE);
  const currentPage = pageInfo.page;
  const pageRows = getPageSlice(filteredSorted, currentPage, PAGE_SIZE);

  const typeOptions: DropdownOption[] = [
    {
      value: "all",
      label: "All differences",
      hint: String(differences.length),
    },
    ...DIFFERENCE_TYPES.map((type) => ({
      value: type,
      label: DIFFERENCE_TYPE_LABELS[type],
      hint: String(summary[type]),
    })),
  ];

  const columnOptions: DropdownOption[] = [
    { value: "all", label: "All columns" },
    ...getDifferenceColumnOptions(baselineColumns, environmentColumns).map((column) => ({
      value: column,
      label: column,
    })),
  ];

  const columns: DataTableColumn<DifferenceItem>[] = [
    {
      id: "type",
      header: "Type",
      sortable: true,
      cell: (item) => <DifferenceBadge type={item.type} />,
    },
    {
      id: "identifier",
      header: "Identifier",
      sortable: true,
      cell: (item) =>
        item.identifier !== null ? (
          <span className="font-mono text-xs font-semibold text-ink">{item.identifier}</span>
        ) : (
          <span className="text-xs text-ink-subtle italic">Whole column</span>
        ),
    },
    {
      id: "column",
      header: "Column",
      sortable: true,
      wrap: true,
      cell: (item) =>
        item.column !== null ? (
          <span className="font-mono text-xs text-ink">{item.column}</span>
        ) : (
          <span className="text-ink-subtle">—</span>
        ),
    },
    {
      id: "baseline",
      header: `Baseline: ${baselineName}`,
      sortable: true,
      wrap: true,
      cell: (item) => <DifferenceValue item={item} side="baseline" />,
    },
    {
      id: "environment",
      header: environmentName,
      sortable: true,
      wrap: true,
      cell: (item) => <DifferenceValue item={item} side="environment" />,
    },
  ];

  const resetPage = () => setPage(1);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    resetPage();
  };

  const handleTypeChange = (nextType: string) => {
    const matched = DIFFERENCE_TYPES.find((type) => type === nextType);
    setTypeFilter(matched ?? "all");
    resetPage();
  };

  const handleColumnChange = (nextColumn: string) => {
    setColumnFilter(nextColumn);
    resetPage();
  };

  const handleResetFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setColumnFilter("all");
    resetPage();
  };

  const handleSort = (column: string) => {
    const nextKey = columns.find((candidate) => candidate.id === column)?.id;
    if (!nextKey) {
      return;
    }
    const typedKey = nextKey as DifferenceSortKey;
    if (sortKey === typedKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(typedKey);
      setSortDirection("asc");
    }
    resetPage();
  };

  const filtersActive = query !== "" || typeFilter !== "all" || columnFilter !== "all";
  const hasNoDifferences = differences.length === 0;
  const emptyTitle =
    hasNoDifferences || !filtersActive
      ? "No differences found"
      : "No differences match your search and filters";
  const emptyDescription = hasNoDifferences
    ? isBaseline
      ? "This environment is the baseline. Pick another environment to compare."
      : "This environment matches the baseline for every row and column."
    : filtersActive
      ? "Try another search, difference type or column."
      : undefined;
  const emptyAction =
    !hasNoDifferences && filtersActive ? (
      <Button variant="secondary" size="sm" onClick={handleResetFilters}>
        Clear search and filters
      </Button>
    ) : undefined;

  return (
    <div className="space-y-4">
      <div
        aria-label="Difference summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
      >
        {DIFFERENCE_TYPES.map((type) => (
          <div key={type} className={cn("rounded-xl border p-3.5", SUMMARY_CLASSES[type])}>
            <p className="text-xs font-semibold">{SUMMARY_LABELS[type]}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{summary[type]}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_minmax(12rem,17rem)_minmax(11rem,15rem)]">
        <div className="min-w-0 sm:col-span-2 lg:col-span-1">
          <label htmlFor={searchId} className="mb-1 block text-xs font-medium text-ink-muted">
            Search differences
          </label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              placeholder="Search identifier, column or value..."
              className="h-10 w-full rounded-lg border border-line bg-surface pr-9 pl-9 text-sm text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query !== "" ? (
              <button
                type="button"
                onClick={() => handleQueryChange("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                <XIcon className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        <Dropdown
          label="Difference type"
          value={typeFilter}
          options={typeOptions}
          onChange={handleTypeChange}
          searchable={false}
          className="w-full"
        />

        <Dropdown
          label="Column"
          value={columnFilter}
          options={columnOptions}
          onChange={handleColumnChange}
          className="w-full"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
        <DataTable
          caption={`Differences between ${baselineName} and ${environmentName}`}
          columns={columns}
          rows={pageRows}
          getRowId={(item) => item.id}
          isLoading={false}
          sort={{
            key: sortKey,
            direction: sortDirection,
            onSort: handleSort,
          }}
          rowClassName={(item) => ROW_CLASSES[item.type]}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyAction={emptyAction}
        />
        <Pagination info={pageInfo} onPageChange={setPage} />
      </div>
    </div>
  );
}
