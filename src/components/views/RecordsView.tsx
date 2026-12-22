"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { ConfirmDialog, EditRowDialog } from "@/components/dialog";
import { Dropdown, type DropdownOption } from "@/components/dropdown";
import { DataTable, Pagination, type DataTableColumn } from "@/components/table";
import {
  Button,
  CheckIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  PencilIcon,
  SearchIcon,
  TrashIcon,
  XIcon,
} from "@/components/ui";
import { getChangedIdentifiers, getIdentifierValue } from "@/lib/comparison";
import { buildExportFilename, downloadRows } from "@/lib/export";
import { PAGE_SIZE, getPageInfo, getPageSlice } from "@/lib/pagination";
import {
  ROW_STATUS_LABELS,
  countRowStatuses,
  filterAndSortRows,
  sortRows,
  type RowStatus,
  type RowStatusFilter,
} from "@/lib/records";
import type {
  DifferenceItem,
  Environment,
  ExportFormat,
  ExportScope,
  SortDirection,
  TableRow,
} from "@/lib/types";
import { getDisplayName } from "@/lib/workspace";

export interface RecordsViewProps {
  environment: Environment;
  rows: readonly TableRow[];
  baselineRows: readonly TableRow[];
  differences: readonly DifferenceItem[];
  identifierColumn: string;
  isBaseline: boolean;
  onDeleteRows: (rowIds: string[]) => void;
  onEditRow: (rowId: string, cells: Record<string, string>) => void;
}

interface PendingDelete {
  rowIds: string[];
  count: number;
  identifier: string | null;
}

const STATUS_FILTERS: readonly RowStatus[] = ["changed", "unchanged", "extra"];

export function RecordsView({
  environment,
  rows,
  baselineRows,
  differences,
  identifierColumn,
  isBaseline,
  onDeleteRows,
  onEditRow,
}: RecordsViewProps) {
  const searchId = useId();
  const displayName = getDisplayName(environment.name);
  const columns = environment.columns;

  const [query, setQuery] = useState("");
  const [searchColumn, setSearchColumn] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<RowStatusFilter>("all");
  const [sortColumn, setSortColumn] = useState(identifierColumn);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  const [exportScope, setExportScope] = useState<ExportScope>("filtered");
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [pendingEdit, setPendingEdit] = useState<TableRow | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const changedIdentifiers = useMemo(() => getChangedIdentifiers(differences), [differences]);

  const baselineIdentifiers = useMemo(() => {
    const identifiers = new Set<string>();
    baselineRows.forEach((row) => {
      const identifier = getIdentifierValue(row, identifierColumn);
      if (identifier !== "") {
        identifiers.add(identifier);
      }
    });
    return identifiers;
  }, [baselineRows, identifierColumn]);

  const statusCounts = useMemo(
    () => countRowStatuses(rows, identifierColumn, baselineIdentifiers, changedIdentifiers),
    [rows, identifierColumn, baselineIdentifiers, changedIdentifiers],
  );

  const filteredSorted = useMemo(
    () =>
      filterAndSortRows(
        rows,
        columns,
        identifierColumn,
        baselineIdentifiers,
        changedIdentifiers,
        { query, searchColumn, status: statusFilter },
        sortColumn,
        sortDirection,
      ),
    [
      rows,
      columns,
      identifierColumn,
      baselineIdentifiers,
      changedIdentifiers,
      query,
      searchColumn,
      statusFilter,
      sortColumn,
      sortDirection,
    ],
  );

  const pageInfo = getPageInfo(filteredSorted.length, page, PAGE_SIZE);
  const currentPage = pageInfo.page;
  const pageRows = getPageSlice(filteredSorted, currentPage, PAGE_SIZE);

  const selectedCount = selectedIds.size;
  const allPageSelected = pageRows.length > 0 && pageRows.every((row) => selectedIds.has(row.id));
  const somePageSelected = !allPageSelected && pageRows.some((row) => selectedIds.has(row.id));
  const allMatchingSelected =
    filteredSorted.length > 0 && filteredSorted.every((row) => selectedIds.has(row.id));

  const effectiveScope: ExportScope =
    exportScope === "selected" && selectedCount > 0 ? "selected" : "filtered";
  const selectedRowsSorted = sortRows(
    rows.filter((row) => selectedIds.has(row.id)),
    sortColumn,
    sortDirection,
  );
  const exportRows = effectiveScope === "selected" ? selectedRowsSorted : filteredSorted;

  const statusOptions: DropdownOption[] = [
    {
      value: "all",
      label: ROW_STATUS_LABELS.all,
      hint: String(rows.length),
    },
    ...STATUS_FILTERS.map((status) => ({
      value: status,
      label: ROW_STATUS_LABELS[status],
      hint: String(statusCounts[status]),
    })),
  ];

  const searchColumnOptions: DropdownOption[] = [
    { value: "all", label: "All columns" },
    ...columns.map((column) => ({ value: column, label: column })),
  ];

  const exportScopeOptions: DropdownOption[] = [
    {
      value: "filtered",
      label: `All filtered rows (${filteredSorted.length})`,
    },
    {
      value: "selected",
      label: `Selected rows (${selectedCount})`,
      disabled: selectedCount === 0,
    },
  ];

  const tableColumns: DataTableColumn<TableRow>[] = columns.map((column) => ({
    id: column,
    header: column,
    sortable: true,
    cellClassName:
      column === identifierColumn ? "font-mono text-xs font-semibold text-ink" : undefined,
    cell: (row: TableRow) => {
      const value = row.cells[column] ?? "";
      if (value === "") {
        return <span className="text-xs text-ink-subtle italic">Empty</span>;
      }
      return value;
    },
  }));

  const resetPage = () => setPage(1);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    resetPage();
  };

  const handleSearchColumnChange = (nextColumn: string) => {
    setSearchColumn(nextColumn);
    resetPage();
  };

  const handleStatusChange = (nextStatus: string) => {
    const next = STATUS_FILTERS.find((status) => status === nextStatus);
    setStatusFilter(next ?? "all");
    resetPage();
  };

  const handleResetFilters = () => {
    setQuery("");
    setSearchColumn("all");
    setStatusFilter("all");
    resetPage();
  };

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
    resetPage();
  };

  const handleToggleRow = (row: TableRow) => {
    const next = new Set(selectedIds);
    if (next.has(row.id)) {
      next.delete(row.id);
    } else {
      next.add(row.id);
    }
    setSelectedIds(next);
    if (next.size === 0) {
      setExportScope("filtered");
    }
  };

  const handleTogglePage = (visibleRows: readonly TableRow[], checked: boolean) => {
    const next = new Set(selectedIds);
    visibleRows.forEach((row) => {
      if (checked) {
        next.add(row.id);
      } else {
        next.delete(row.id);
      }
    });
    setSelectedIds(next);
    if (next.size === 0) {
      setExportScope("filtered");
    }
  };

  const handleSelectAllMatching = () => {
    const next = new Set(selectedIds);
    filteredSorted.forEach((row) => next.add(row.id));
    setSelectedIds(next);
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set<string>());
    setExportScope("filtered");
  };

  const requestDeleteRow = (row: TableRow) => {
    setPendingDelete({
      rowIds: [row.id],
      count: 1,
      identifier: getIdentifierValue(row, identifierColumn),
    });
  };

  const requestEditRow = (row: TableRow) => {
    setPendingEdit(row);
  };

  const handleSaveEdit = (cells: Record<string, string>) => {
    if (!pendingEdit) {
      return;
    }
    const rowId = pendingEdit.id;
    setPendingEdit(null);
    onEditRow(rowId, cells);
  };

  const requestDeleteSelected = () => {
    const rowIds = rows.filter((row) => selectedIds.has(row.id)).map((row) => row.id);
    if (rowIds.length === 0) {
      return;
    }
    setPendingDelete({ rowIds, count: rowIds.length, identifier: null });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) {
      return;
    }
    const rowIds = pendingDelete.rowIds;
    const next = new Set(selectedIds);
    rowIds.forEach((rowId) => next.delete(rowId));
    setSelectedIds(next);
    if (next.size === 0) {
      setExportScope("filtered");
    }
    setPendingDelete(null);
    onDeleteRows(rowIds);
  };

  const handleExport = async (
    rowsToExport: readonly TableRow[],
    scope: ExportScope,
    format: ExportFormat,
    rowIdentifier?: string,
  ) => {
    if (rowsToExport.length === 0 || isExporting) {
      return;
    }
    setExportError(null);
    setIsExporting(true);
    const filename = buildExportFilename({
      environmentName: displayName,
      format,
      scope,
      count: rowsToExport.length,
      rowIdentifier,
    });
    try {
      await downloadRows({
        columns: environment.columns,
        rows: rowsToExport,
        format,
        filename,
        sheetName: displayName,
      });
    } catch {
      setExportError("Could not create the export file. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const emptyTitle =
    rows.length === 0 ? "No rows in this environment" : "No rows match your search and filters";
  const emptyDescription =
    rows.length === 0
      ? "Rows you delete are removed from this session only. Use Undo in the notification to restore them."
      : "Try another search, column or row status.";
  const emptyAction =
    rows.length > 0 && filteredSorted.length === 0 ? (
      <Button variant="secondary" size="sm" onClick={handleResetFilters}>
        Clear search and filters
      </Button>
    ) : undefined;

  let deleteTitle = "Delete row?";
  let deleteConfirmLabel = "Delete row";
  let deleteDescription: ReactNode = null;
  if (pendingDelete) {
    const isSingle = pendingDelete.count === 1;
    deleteTitle = isSingle ? "Delete row?" : `Delete ${pendingDelete.count} rows?`;
    deleteConfirmLabel = isSingle ? "Delete row" : `Delete ${pendingDelete.count} rows`;
    deleteDescription = (
      <>
        {isSingle ? (
          <>
            Delete row{" "}
            {pendingDelete.identifier ? (
              <span className="font-mono text-xs font-semibold text-ink">
                “{pendingDelete.identifier}”
              </span>
            ) : (
              "this row"
            )}{" "}
            from <span className="font-medium text-ink">{displayName}</span>?{" "}
          </>
        ) : (
          <>
            Delete <span className="font-medium text-ink">{pendingDelete.count} rows</span> from{" "}
            <span className="font-medium text-ink">{displayName}</span>?{" "}
          </>
        )}
        This only changes the data in this browser session. The original file is not changed. You
        can undo this action.
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(13rem,1fr)_minmax(11rem,15rem)_minmax(10rem,13rem)]">
          <div className="min-w-0">
            <label htmlFor={searchId} className="mb-1 block text-xs font-medium text-ink-muted">
              Search rows
            </label>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                placeholder={
                  searchColumn === "all" ? "Search all columns..." : `Search ${searchColumn}...`
                }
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
            label="Row status"
            value={statusFilter}
            options={statusOptions}
            onChange={handleStatusChange}
            searchable={false}
            className="w-full"
          />

          <Dropdown
            label="Search in"
            value={searchColumn}
            options={searchColumnOptions}
            onChange={handleSearchColumnChange}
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
            className="w-full sm:w-60"
          />
          <Button
            variant="secondary"
            size="md"
            onClick={() => void handleExport(exportRows, effectiveScope, "csv")}
            disabled={exportRows.length === 0 || isExporting}
            className="flex-1 sm:flex-none"
          >
            <FileTextIcon className="size-4" />
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => void handleExport(exportRows, effectiveScope, "xlsx")}
            disabled={exportRows.length === 0 || isExporting}
            className="flex-1 sm:flex-none"
          >
            <FileSpreadsheetIcon className="size-4" />
            Export .xlsx
          </Button>
        </div>
      </div>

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
            disabled={filteredSorted.length === 0 || allMatchingSelected}
          >
            <CheckIcon className="size-3.5" />
            {allMatchingSelected
              ? "All matching rows selected"
              : `Select all matching rows (${filteredSorted.length})`}
          </Button>
          {selectedCount > 0 ? (
            <>
              <Button variant="ghost" size="xs" onClick={handleClearSelection}>
                Clear selection
              </Button>
              <Button
                variant="danger-ghost"
                size="xs"
                onClick={requestDeleteSelected}
                aria-label={`Delete ${selectedCount} selected ${selectedCount === 1 ? "row" : "rows"}`}
              >
                <TrashIcon className="size-3.5" />
                Delete selected ({selectedCount})
              </Button>
            </>
          ) : null}
        </div>
        <p role="status" aria-live="polite" className="text-xs font-medium text-ink-muted">
          {selectedCount} selected
          {isBaseline ? " · viewing baseline" : ""}
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
        <DataTable
          caption={`Rows in ${displayName}`}
          columns={tableColumns}
          rows={pageRows}
          getRowId={(row) => row.id}
          isLoading={false}
          sort={{
            key: sortColumn,
            direction: sortDirection,
            onSort: handleSort,
          }}
          selection={{
            selectedIds,
            onToggleRow: handleToggleRow,
            onTogglePage: handleTogglePage,
            pageRows,
            allPageSelected,
            somePageSelected,
            getRowSelectionLabel: (row) => getIdentifierValue(row, identifierColumn) || row.id,
          }}
          renderRowActions={(row) => {
            const identifier = getIdentifierValue(row, identifierColumn) || row.id;
            return (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void handleExport([row], "row", "csv", identifier)}
                  disabled={isExporting}
                  aria-label={`Export row ${identifier} as CSV`}
                  title="Export row as CSV"
                >
                  <FileTextIcon className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void handleExport([row], "row", "xlsx", identifier)}
                  disabled={isExporting}
                  aria-label={`Export row ${identifier} as XLSX`}
                  title="Export row as XLSX"
                >
                  <FileSpreadsheetIcon className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => requestEditRow(row)}
                  aria-label={`Edit row ${identifier}`}
                  title="Edit row"
                >
                  <PencilIcon className="size-4" />
                </Button>
                <Button
                  variant="danger-ghost"
                  size="icon-sm"
                  onClick={() => requestDeleteRow(row)}
                  aria-label={`Delete row ${identifier}`}
                  title="Delete row"
                >
                  <TrashIcon className="size-4" />
                </Button>
              </>
            );
          }}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyAction={emptyAction}
        />
        <Pagination info={pageInfo} onPageChange={setPage} />
      </div>

      {pendingDelete ? (
        <ConfirmDialog
          open
          title={deleteTitle}
          description={deleteDescription}
          confirmLabel={deleteConfirmLabel}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {pendingEdit ? (
        <EditRowDialog
          environmentName={displayName}
          columns={columns}
          identifierColumn={identifierColumn}
          row={pendingEdit}
          existingIdentifiers={
            new Set(
              rows
                .filter((row) => row.id !== pendingEdit.id)
                .map((row) => getIdentifierValue(row, identifierColumn))
                .filter((identifier) => identifier !== ""),
            )
          }
          onSave={handleSaveEdit}
          onCancel={() => setPendingEdit(null)}
        />
      ) : null}
    </div>
  );
}
