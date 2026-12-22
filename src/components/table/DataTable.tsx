"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { SortDirection } from "@/lib/types";
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon, InboxIcon } from "@/components/ui";
import { Checkbox } from "./Checkbox";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  /** Allow long values to wrap instead of forcing one wide line. */
  wrap?: boolean;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableSortState {
  key: string;
  direction: SortDirection;
  onSort: (key: string) => void;
}

export interface DataTableSelection<T> {
  selectedIds: ReadonlySet<string>;
  onToggleRow: (row: T) => void;
  onTogglePage: (pageRows: readonly T[], checked: boolean) => void;
  pageRows: readonly T[];
  allPageSelected: boolean;
  somePageSelected: boolean;
  getRowSelectionLabel?: (row: T) => string;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  getRowId: (row: T) => string;
  caption: string;
  sort?: DataTableSortState;
  selection?: DataTableSelection<T>;
  renderRowActions?: (row: T) => ReactNode;
  actionsHeader?: string;
  isLoading?: boolean;
  loadingLabel?: string;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
}

/**
 * Custom data table: sticky header, horizontal scroll, optional row checkboxes
 * and actions, plus empty and loading states. No native select is used.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  sort,
  selection,
  renderRowActions,
  actionsHeader = "Actions",
  isLoading = false,
  loadingLabel = "Loading rows…",
  emptyTitle,
  emptyDescription,
  emptyAction,
  rowClassName,
}: DataTableProps<T>) {
  const columnCount = columns.length + (selection ? 1 : 0) + (renderRowActions ? 1 : 0);
  const showEmpty = !isLoading && rows.length === 0;

  return (
    <div className="max-h-[36rem] w-full overflow-auto">
      <table
        aria-busy={isLoading || undefined}
        className="w-full min-w-full border-separate border-spacing-0 text-left text-sm"
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {selection ? (
              <th
                scope="col"
                className="sticky top-0 z-10 w-12 border-b border-line bg-surface-muted px-4 py-3"
              >
                <Checkbox
                  checked={selection.allPageSelected}
                  indeterminate={selection.somePageSelected}
                  onChange={(checked) => selection.onTogglePage(selection.pageRows, checked)}
                  disabled={selection.pageRows.length === 0 || isLoading}
                  aria-label="Select all rows on this page"
                />
              </th>
            ) : null}

            {columns.map((column) => {
              const isSorted = sort?.key === column.id;
              const sortable = Boolean(column.sortable && sort);
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={
                    sortable
                      ? isSorted
                        ? sort?.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                      : undefined
                  }
                  className={cn(
                    "sticky top-0 z-10 border-b border-line bg-surface-muted px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-ink-muted",
                    column.headerClassName,
                  )}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => sort?.onSort(column.id)}
                      title={`Sort by ${column.header}`}
                      className="group inline-flex cursor-pointer items-center gap-1.5 rounded-md text-left text-xs font-semibold tracking-wide whitespace-nowrap text-ink-muted uppercase transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-muted"
                    >
                      {column.header}
                      {isSorted ? (
                        sort?.direction === "asc" ? (
                          <ArrowUpIcon className="size-3.5 text-brand-ink" />
                        ) : (
                          <ArrowDownIcon className="size-3.5 text-brand-ink" />
                        )
                      ) : (
                        <ChevronsUpDownIcon className="size-3.5 text-ink-subtle opacity-60 transition-opacity group-hover:opacity-100" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}

            {renderRowActions ? (
              <th
                scope="col"
                className="sticky top-0 z-10 border-b border-line bg-surface-muted px-4 py-3 text-right text-xs font-semibold tracking-wide whitespace-nowrap text-ink-muted uppercase"
              >
                {actionsHeader}
              </th>
            ) : null}
          </tr>
        </thead>

        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={columnCount} className="px-4 py-16 text-center">
                <div
                  role="status"
                  className="inline-flex flex-col items-center gap-3 text-sm text-ink-muted"
                >
                  <span
                    aria-hidden="true"
                    className="inline-block size-6 animate-spin rounded-full border-2 border-line border-t-brand"
                  />
                  {loadingLabel}
                </div>
              </td>
            </tr>
          ) : null}

          {showEmpty ? (
            <tr>
              <td colSpan={columnCount} className="px-4 py-14 text-center">
                <div className="mx-auto flex max-w-md flex-col items-center">
                  <span className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-surface-subtle text-ink-subtle">
                    <InboxIcon className="size-6" />
                  </span>
                  <p className="text-sm font-semibold text-ink">{emptyTitle}</p>
                  {emptyDescription ? (
                    <p className="mt-1 text-sm leading-6 text-ink-muted">{emptyDescription}</p>
                  ) : null}
                  {emptyAction ? <div className="mt-4">{emptyAction}</div> : null}
                </div>
              </td>
            </tr>
          ) : null}

          {!isLoading
            ? rows.map((row) => {
                const rowId = getRowId(row);
                const isSelected = selection?.selectedIds.has(rowId) ?? false;
                return (
                  <tr
                    key={rowId}
                    className={cn(
                      "transition-colors hover:bg-surface-muted",
                      isSelected && "bg-brand-soft/40",
                      rowClassName?.(row),
                    )}
                  >
                    {selection ? (
                      <td className="border-b border-line px-4 py-3 align-middle">
                        <Checkbox
                          checked={isSelected}
                          onChange={() => selection.onToggleRow(row)}
                          aria-label={`Select row ${selection.getRowSelectionLabel?.(row) ?? rowId}`}
                        />
                      </td>
                    ) : null}

                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={cn(
                          "border-b border-line px-4 py-3 align-middle text-ink",
                          column.wrap ? "break-words whitespace-normal" : "whitespace-nowrap",
                          column.cellClassName,
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}

                    {renderRowActions ? (
                      <td className="border-b border-line px-4 py-3 text-right align-middle whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {renderRowActions(row)}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })
            : null}
        </tbody>
      </table>
    </div>
  );
}
