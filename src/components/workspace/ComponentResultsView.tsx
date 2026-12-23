"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Dropdown, type DropdownOption } from "@/components/dropdown";
import { DataTable, Pagination, type DataTableColumn } from "@/components/table";
import {
  Button,
  CheckIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  SearchIcon,
  ViewIcon,
  XIcon,
} from "@/components/ui";
import {
  COMPONENT_EXPORT_SHEETS,
  COMPONENT_LABELS,
  MODULE_NAMES,
  STATUSES,
  STATUS_LABELS,
} from "@/lib/constants";
import {
  fetchComponentList,
  fetchConfigRecordDetail,
  fetchDefinitionDetail,
  fetchExport,
  fetchMigrationCheckDetail,
  fetchRoutineDetail,
  fetchTableDetail,
} from "@/lib/api";
import { buildExportFilename, downloadRows } from "@/lib/export";
import { PAGE_SIZE, getPageInfo } from "@/lib/pagination";
import type {
  CompareSummary,
  ComponentListItem,
  ComponentListResponse,
  ComponentType,
  EnvironmentId,
  ExportFormat,
  ExportScope,
  ModuleName,
  SortDirection,
  StatusFilter,
} from "@/lib/types";
import { DetailDialog, type DetailDialogContent } from "./DetailDialog";
import { StatusBadge } from "./StatusBadge";

export interface ComponentResultsViewProps {
  component: ComponentType;
  source: EnvironmentId;
  target: EnvironmentId;
  sourceLabel: string;
  targetLabel: string;
  dismissed: ReadonlySet<string>;
  onSummaryChange: (summary: CompareSummary) => void;
  onDismiss: (keys: string[]) => void;
}

interface DetailState {
  content: DetailDialogContent | null;
  loading: boolean;
  error: string | null;
}

function getItemName(item: ComponentListItem): string {
  return "id" in item ? item.id : item.name;
}

export function ComponentResultsView({
  component,
  source,
  target,
  sourceLabel,
  targetLabel,
  dismissed,
  onSummaryChange,
  onDismiss,
}: ComponentResultsViewProps) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [moduleFilter, setModuleFilter] = useState<ModuleName | "all">("all");
  const [sortKey, setSortKey] = useState("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ComponentListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set<string>());
  const [exportScope, setExportScope] = useState<ExportScope>("filtered");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<DetailState | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      // Wait one microtask so the loading state is not set synchronously in the effect.
      await Promise.resolve();
      if (cancelled) {
        return;
      }
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = await fetchComponentList(component, {
          source,
          target,
          query,
          status: statusFilter,
          module: moduleFilter,
          sort: sortKey,
          direction: sortDirection,
          page,
          dismissed: [...dismissed],
        });
        if (cancelled) {
          return;
        }
        setData(response);
        onSummaryChange(response.summary);
        if (response.pageInfo.page !== page) {
          setPage(response.pageInfo.page);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "Could not load results.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    component,
    source,
    target,
    query,
    statusFilter,
    moduleFilter,
    sortKey,
    sortDirection,
    page,
    dismissed,
    onSummaryChange,
  ]);

  const effectiveSelectedKeys = new Set(selectedKeys);
  dismissed.forEach((key) => effectiveSelectedKeys.delete(key));

  const rows = data?.items ?? [];
  const totalFiltered = data?.totalFiltered ?? 0;
  const pageInfo = data?.pageInfo ?? getPageInfo(0, 1, PAGE_SIZE);
  const selectedCount = effectiveSelectedKeys.size;
  const allPageSelected =
    rows.length > 0 && rows.every((item) => effectiveSelectedKeys.has(item.key));
  const somePageSelected =
    !allPageSelected && rows.some((item) => effectiveSelectedKeys.has(item.key));
  const allMatchingSelected =
    (data?.filteredKeys.length ?? 0) > 0 &&
    (data?.filteredKeys ?? []).every((key) => effectiveSelectedKeys.has(key));
  const effectiveScope: ExportScope =
    exportScope === "selected" && selectedCount > 0 ? "selected" : "filtered";

  const resetPage = () => setPage(1);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    resetPage();
  };

  const handleStatusChange = (value: string) => {
    const next = STATUSES.find((status) => status === value);
    setStatusFilter(next ?? "all");
    resetPage();
  };

  const handleModuleChange = (value: string) => {
    const next = MODULE_NAMES.find((module) => module === value);
    setModuleFilter(next ?? "all");
    resetPage();
  };

  const handleResetFilters = () => {
    setQuery("");
    setStatusFilter("all");
    setModuleFilter("all");
    resetPage();
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
    resetPage();
  };

  const handleToggleRow = (item: ComponentListItem) => {
    const next = new Set(effectiveSelectedKeys);
    if (next.has(item.key)) {
      next.delete(item.key);
    } else {
      next.add(item.key);
    }
    setSelectedKeys(next);
    if (next.size === 0) {
      setExportScope("filtered");
    }
  };

  const handleTogglePage = (pageRows: readonly ComponentListItem[], checked: boolean) => {
    const next = new Set(effectiveSelectedKeys);
    pageRows.forEach((item) => {
      if (checked) {
        next.add(item.key);
      } else {
        next.delete(item.key);
      }
    });
    setSelectedKeys(next);
    if (next.size === 0) {
      setExportScope("filtered");
    }
  };

  const handleSelectAllMatching = () => {
    const next = new Set(effectiveSelectedKeys);
    (data?.filteredKeys ?? []).forEach((key) => next.add(key));
    setSelectedKeys(next);
  };

  const handleClearSelection = () => {
    setSelectedKeys(new Set<string>());
    setExportScope("filtered");
  };

  const handleDismissSelected = () => {
    if (selectedCount === 0) {
      return;
    }
    onDismiss([...effectiveSelectedKeys]);
    setSelectedKeys(new Set<string>());
    setExportScope("filtered");
  };

  const handleDismissOne = (key: string) => {
    const next = new Set(effectiveSelectedKeys);
    next.delete(key);
    setSelectedKeys(next);
    if (next.size === 0) {
      setExportScope("filtered");
    }
    onDismiss([key]);
  };

  const handleExport = async (format: ExportFormat) => {
    if (isExporting) {
      return;
    }
    setExportError(null);
    setIsExporting(true);
    try {
      const result = await fetchExport({
        source,
        target,
        component,
        query,
        status: statusFilter,
        module: moduleFilter,
        sort: sortKey,
        direction: sortDirection,
        page: 1,
        dismissed: [...dismissed],
        scope: effectiveScope,
        selectedKeys: effectiveScope === "selected" ? [...effectiveSelectedKeys] : [],
      });
      const filename = buildExportFilename({
        source: sourceLabel,
        target: targetLabel,
        component,
        format,
        scope: effectiveScope,
        count: result.rows.length,
      });
      await downloadRows({
        columns: result.columns,
        rows: result.rows,
        format,
        filename,
        sheetName: COMPONENT_EXPORT_SHEETS[component],
      });
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not export the results.");
    } finally {
      setIsExporting(false);
    }
  };

  const openDetail = async (item: ComponentListItem) => {
    setDetailState({ content: null, loading: true, error: null });
    try {
      let content: DetailDialogContent;
      if (component === "routines" && "name" in item) {
        const detail = await fetchRoutineDetail({ source, target, name: item.name });
        content = { type: "routine", data: detail };
      } else if (component === "definitions" && "kind" in item) {
        const detail = await fetchDefinitionDetail({
          source,
          target,
          kind: item.kind,
          name: item.name,
        });
        content = { type: "record", data: detail, kindLabel: item.kind };
      } else if (component === "tables" && "name" in item) {
        const detail = await fetchTableDetail({ source, target, name: item.name });
        content = { type: "table", data: detail };
      } else if (component === "config-records" && "id" in item) {
        const detail = await fetchConfigRecordDetail({ source, target, id: item.id });
        content = { type: "record", data: detail, kindLabel: "Configuration record" };
      } else if (component === "t24-checks" && "componentType" in item) {
        const detail = await fetchMigrationCheckDetail({ source, target, name: item.name });
        content = {
          type: "record",
          data: {
            key: detail.key,
            name: detail.name,
            module: detail.module,
            status: detail.status,
            error: detail.error,
            fields: detail.fields,
          },
          kindLabel: `${detail.componentType} · ${detail.category}`,
          findings: detail.findings,
        };
      } else {
        throw new Error("Could not load this result.");
      }
      setDetailState({ content, loading: false, error: null });
    } catch (error) {
      setDetailState({
        content: null,
        loading: false,
        error: error instanceof Error ? error.message : "Could not load the detail.",
      });
    }
  };

  const sortableColumn = (
    id: string,
    header: string,
    cell: (item: ComponentListItem) => ReactNode,
  ) => ({
    id,
    header,
    sortable: true,
    cell,
  });

  const tableColumns: DataTableColumn<ComponentListItem>[] = [
    sortableColumn(
      "name",
      component === "config-records" ? "@ID" : component === "t24-checks" ? "Record" : "Name",
      (item) => (
        <span className="font-mono text-xs font-semibold text-ink">{getItemName(item)}</span>
      ),
    ),
    ...(component === "definitions"
      ? [
          sortableColumn("kind", "Kind", (item) =>
            "kind" in item ? (
              <span className="text-xs font-semibold text-ink-muted">{item.kind}</span>
            ) : null,
          ),
        ]
      : []),
    ...(component === "t24-checks"
      ? [
          sortableColumn("componentType", "Component", (item) =>
            "componentType" in item ? (
              <span className="font-mono text-[11px] font-semibold text-ink-muted">
                {item.componentType}
              </span>
            ) : null,
          ),
          sortableColumn("category", "Category", (item) =>
            "category" in item ? (
              <span className="text-xs text-ink-muted">{item.category}</span>
            ) : null,
          ),
        ]
      : []),
    sortableColumn("module", "Module", (item) => item.module),
    sortableColumn("status", "Status", (item) => <StatusBadge status={item.status} />),
    ...(component === "routines"
      ? [
          sortableColumn("language", "Language", (item) =>
            "language" in item ? item.language : null,
          ),
          sortableColumn("changedLines", "Changed lines", (item) =>
            "changedLines" in item ? item.changedLines : null,
          ),
        ]
      : []),
    ...(component === "definitions"
      ? [
          sortableColumn("changedFields", "Changed fields", (item) =>
            "changedFields" in item ? item.changedFields : null,
          ),
        ]
      : []),
    ...(component === "tables"
      ? [
          sortableColumn("fieldDifferences", "Field differences", (item) =>
            "fieldDifferences" in item ? item.fieldDifferences : null,
          ),
          sortableColumn("typeDifferences", "Type differences", (item) =>
            "typeDifferences" in item ? item.typeDifferences : null,
          ),
          sortableColumn("structureDifferences", "Value structure", (item) =>
            "structureDifferences" in item ? item.structureDifferences : null,
          ),
        ]
      : []),
    ...(component === "config-records"
      ? [
          sortableColumn("changedPositions", "Changed positions", (item) =>
            "changedPositions" in item ? item.changedPositions : null,
          ),
        ]
      : []),
    ...(component === "t24-checks"
      ? [
          sortableColumn("errors", "Errors", (item) =>
            "errors" in item ? (
              <span
                className={item.errors > 0 ? "font-semibold text-danger-ink" : "text-ink-subtle"}
              >
                {item.errors}
              </span>
            ) : null,
          ),
          sortableColumn("warnings", "Warnings", (item) =>
            "warnings" in item ? (
              <span
                className={item.warnings > 0 ? "font-semibold text-warning-ink" : "text-ink-subtle"}
              >
                {item.warnings}
              </span>
            ) : null,
          ),
        ]
      : []),
  ];

  const moduleOptions: DropdownOption[] = [
    { value: "all", label: "All modules" },
    ...MODULE_NAMES.map((module) => ({ value: module, label: module })),
  ];

  const statusOptions: DropdownOption[] = [
    { value: "all", label: STATUS_LABELS.all },
    ...STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
  ];

  const exportScopeOptions: DropdownOption[] = [
    { value: "filtered", label: `All filtered (${totalFiltered})` },
    {
      value: "selected",
      label: `Selected (${selectedCount})`,
      disabled: selectedCount === 0,
    },
  ];

  const exportDisabled =
    isExporting || (effectiveScope === "selected" ? selectedCount === 0 : totalFiltered === 0);
  const hasActiveFilters = query !== "" || statusFilter !== "all" || moduleFilter !== "all";
  const componentLabel = COMPONENT_LABELS[component];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="min-w-0">
            <label htmlFor={searchId} className="mb-1 block text-xs font-medium text-ink-muted">
              Search results
            </label>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                placeholder={`Search ${componentLabel.toLowerCase()}...`}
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
            label="Module"
            value={moduleFilter}
            options={moduleOptions}
            onChange={handleModuleChange}
            searchable
            className="w-full"
          />
          <Dropdown
            label="Status"
            value={statusFilter}
            options={statusOptions}
            onChange={handleStatusChange}
            searchable={false}
            className="w-full"
          />
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <Dropdown
            label="Export scope"
            value={effectiveScope}
            options={exportScopeOptions}
            onChange={(value) => setExportScope(value === "selected" ? "selected" : "filtered")}
            searchable={false}
            className="w-full sm:w-52"
          />
          <Button
            variant="secondary"
            size="md"
            onClick={() => void handleExport("csv")}
            disabled={exportDisabled}
          >
            <FileTextIcon className="size-4" />
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => void handleExport("xlsx")}
            disabled={exportDisabled}
          >
            <FileSpreadsheetIcon className="size-4" />
            Export .xlsx
          </Button>
        </div>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setLoadError(null)}
            aria-label="Dismiss load error"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-danger-border/30 focus-visible:ring-2 focus-visible:ring-focus"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}

      {exportError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
        >
          <span>{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            aria-label="Dismiss export error"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-danger-border/30 focus-visible:ring-2 focus-visible:ring-focus"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="xs"
            onClick={handleSelectAllMatching}
            disabled={totalFiltered === 0 || allMatchingSelected}
          >
            <CheckIcon className="size-3.5" />
            {allMatchingSelected
              ? "All matching results selected"
              : `Select all matching (${totalFiltered})`}
          </Button>
          {selectedCount > 0 ? (
            <>
              <Button variant="ghost" size="xs" onClick={handleClearSelection}>
                Clear selection
              </Button>
              <Button
                variant="danger-ghost"
                size="xs"
                onClick={handleDismissSelected}
                aria-label={`Dismiss ${selectedCount} selected ${selectedCount === 1 ? "result" : "results"}`}
              >
                <XIcon className="size-3.5" />
                Dismiss selected ({selectedCount})
              </Button>
            </>
          ) : null}
        </div>
        <p role="status" aria-live="polite" className="text-xs font-medium text-ink-muted">
          {selectedCount} selected
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
        <DataTable
          caption={`${componentLabel} comparison results`}
          columns={tableColumns}
          rows={rows}
          getRowId={(item) => item.key}
          isLoading={isLoading}
          loadingLabel="Loading results…"
          sort={{
            key: sortKey,
            direction: sortDirection,
            onSort: handleSort,
          }}
          selection={{
            selectedIds: selectedKeys,
            onToggleRow: handleToggleRow,
            onTogglePage: handleTogglePage,
            pageRows: rows,
            allPageSelected,
            somePageSelected,
            getRowSelectionLabel: getItemName,
          }}
          renderRowActions={(item) => {
            const name = getItemName(item);
            return (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void openDetail(item)}
                  aria-label={`View ${name}`}
                  title="View detail"
                >
                  <ViewIcon className="size-4" />
                </Button>
                <Button
                  variant="danger-ghost"
                  size="icon-sm"
                  onClick={() => handleDismissOne(item.key)}
                  aria-label={`Dismiss ${name}`}
                  title="Dismiss from report"
                >
                  <XIcon className="size-4" />
                </Button>
              </>
            );
          }}
          actionsHeader="Actions"
          emptyTitle={
            hasActiveFilters ? "No results match your search and filters" : "No results to show"
          }
          emptyDescription={
            hasActiveFilters
              ? "Try another search, module or status."
              : "Choose two environments and run Compare to see results."
          }
          emptyAction={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                Clear search and filters
              </Button>
            ) : undefined
          }
        />
        <Pagination info={pageInfo} onPageChange={setPage} />
      </div>

      <DetailDialog
        content={detailState?.content ?? null}
        loading={detailState?.loading ?? false}
        error={detailState?.error ?? null}
        sourceLabel={sourceLabel}
        targetLabel={targetLabel}
        onClose={() => setDetailState(null)}
      />
    </div>
  );
}
