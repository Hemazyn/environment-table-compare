"use client";

import { getPaginationRange } from "@/lib/pagination";
import { cn } from "@/lib/cn";
import type { PaginationInfo } from "@/lib/types";
import { Button, ChevronLeftIcon, ChevronRightIcon } from "@/components/ui";

export interface PaginationProps {
  info: PaginationInfo;
  onPageChange: (page: number) => void;
}

/**
 * Previous and Next buttons, first and last pages, neighbours of the current
 * page, and an ellipsis for each gap. The "Showing" text uses plain numbers.
 */
export function Pagination({ info, onPageChange }: PaginationProps) {
  const range = getPaginationRange(info.page, info.totalPages);
  const isFirstPage = info.page <= 1;
  const isLastPage = info.page >= info.totalPages;

  return (
    <nav
      aria-label="Table pagination"
      className="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p aria-live="polite" className="text-sm text-ink-muted">
        Showing {info.from} to {info.to} of {info.totalRows}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(info.page - 1)}
          disabled={isFirstPage}
          aria-label="Previous page"
        >
          <ChevronLeftIcon className="size-4" />
          Previous
        </Button>

        <div className="flex flex-wrap items-center gap-1">
          {range.map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                aria-hidden="true"
                className="inline-flex size-9 items-center justify-center text-sm text-ink-subtle"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => {
                  if (item !== info.page) {
                    onPageChange(item);
                  }
                }}
                aria-label={`Page ${item}`}
                aria-current={item === info.page ? "page" : undefined}
                className={cn(
                  "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  item === info.page
                    ? "bg-brand text-on-brand"
                    : "text-ink hover:bg-surface-subtle",
                )}
              >
                {item}
              </button>
            ),
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(info.page + 1)}
          disabled={isLastPage}
          aria-label="Next page"
        >
          Next
          <ChevronRightIcon className="size-4" />
        </Button>
      </div>
    </nav>
  );
}
