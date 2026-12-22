import type { PaginationInfo, PaginationItem } from "@/lib/types";

export const PAGE_SIZE = 20;

function normalizePageSize(pageSize: number): number {
  if (!Number.isFinite(pageSize) || pageSize < 1) {
    return PAGE_SIZE;
  }
  return Math.trunc(pageSize);
}

function normalizePage(page: number): number {
  if (!Number.isFinite(page)) {
    return 1;
  }
  return Math.max(1, Math.trunc(page));
}

/** Zero rows still have one page so the table never lands on a blank page. */
export function getTotalPages(totalRows: number, pageSize = PAGE_SIZE): number {
  const safePageSize = normalizePageSize(pageSize);
  const safeTotal = Math.max(0, Math.trunc(totalRows));
  return Math.max(1, Math.ceil(safeTotal / safePageSize));
}

export function clampPage(page: number, totalPages: number): number {
  const safeTotalPages = Math.max(1, Math.trunc(totalPages));
  return Math.min(normalizePage(page), safeTotalPages);
}

export function getPageInfo(totalRows: number, page: number, pageSize = PAGE_SIZE): PaginationInfo {
  const safePageSize = normalizePageSize(pageSize);
  const safeTotalRows = Math.max(0, Math.trunc(totalRows));
  const totalPages = getTotalPages(safeTotalRows, safePageSize);
  const safePage = clampPage(page, totalPages);

  if (safeTotalRows === 0) {
    return {
      page: 1,
      pageSize: safePageSize,
      totalRows: 0,
      totalPages,
      from: 0,
      to: 0,
    };
  }

  const from = (safePage - 1) * safePageSize + 1;
  return {
    page: safePage,
    pageSize: safePageSize,
    totalRows: safeTotalRows,
    totalPages,
    from,
    to: Math.min(safePage * safePageSize, safeTotalRows),
  };
}

/**
 * Always shows the first and last page, the current page and its neighbours.
 * A gap of two pages shows the missing page; a larger gap becomes one
 * ellipsis item, for example: 1 … 6 7 8 … 25
 */
export function getPaginationRange(currentPage: number, totalPages: number): PaginationItem[] {
  const safeTotalPages = Math.max(1, Math.trunc(totalPages));
  const current = clampPage(currentPage, safeTotalPages);
  const pages = new Set<number>([1, safeTotalPages]);

  for (let page = current - 1; page <= current + 1; page += 1) {
    if (page >= 1 && page <= safeTotalPages) {
      pages.add(page);
    }
  }

  const sortedPages = [...pages].sort((a, b) => a - b);
  const range: PaginationItem[] = [];

  sortedPages.forEach((page, index) => {
    const previousPage = sortedPages[index - 1];
    if (previousPage !== undefined) {
      const gap = page - previousPage;
      if (gap === 2) {
        range.push(previousPage + 1);
      } else if (gap > 2) {
        range.push("ellipsis");
      }
    }
    range.push(page);
  });

  return range;
}

export function getPageSlice<T>(items: readonly T[], page: number, pageSize = PAGE_SIZE): T[] {
  const safePageSize = normalizePageSize(pageSize);
  const safePage = clampPage(page, getTotalPages(items.length, safePageSize));
  const start = (safePage - 1) * safePageSize;
  return items.slice(start, start + safePageSize);
}
