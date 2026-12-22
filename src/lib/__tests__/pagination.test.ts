import {
  PAGE_SIZE,
  clampPage,
  getPageInfo,
  getPageSlice,
  getPaginationRange,
  getTotalPages,
} from "@/lib/pagination";

describe("pagination", () => {
  it("uses 20 rows per page", () => {
    expect(PAGE_SIZE).toBe(20);
    expect(getTotalPages(0)).toBe(1);
    expect(getTotalPages(20)).toBe(1);
    expect(getTotalPages(21)).toBe(2);
    expect(getTotalPages(500)).toBe(25);
  });

  it("shows 121 to 140 of 500 on page 7", () => {
    expect(getPageInfo(500, 7)).toEqual({
      page: 7,
      pageSize: 20,
      totalRows: 500,
      totalPages: 25,
      from: 121,
      to: 140,
    });
  });

  it("clamps a page past the end and handles zero rows", () => {
    expect(getPageInfo(500, 99)).toMatchObject({
      page: 25,
      from: 481,
      to: 500,
    });
    expect(getPageInfo(500, 0)).toMatchObject({
      page: 1,
      from: 1,
      to: 20,
    });
    expect(getPageInfo(0, 9)).toEqual({
      page: 1,
      pageSize: 20,
      totalRows: 0,
      totalPages: 1,
      from: 0,
      to: 0,
    });
    expect(clampPage(8, 5)).toBe(5);
    expect(clampPage(0, 5)).toBe(1);
  });

  it("returns the expected ranges with ellipsis gaps", () => {
    expect(getPaginationRange(7, 25)).toEqual([1, "ellipsis", 6, 7, 8, "ellipsis", 25]);
    expect(getPaginationRange(1, 25)).toEqual([1, 2, "ellipsis", 25]);
    expect(getPaginationRange(2, 25)).toEqual([1, 2, 3, "ellipsis", 25]);
    expect(getPaginationRange(3, 25)).toEqual([1, 2, 3, 4, "ellipsis", 25]);
    expect(getPaginationRange(4, 25)).toEqual([1, 2, 3, 4, 5, "ellipsis", 25]);
    expect(getPaginationRange(20, 25)).toEqual([1, "ellipsis", 19, 20, 21, "ellipsis", 25]);
    expect(getPaginationRange(25, 25)).toEqual([1, "ellipsis", 24, 25]);
  });

  it("handles short and invalid ranges", () => {
    expect(getPaginationRange(1, 1)).toEqual([1]);
    expect(getPaginationRange(1, 2)).toEqual([1, 2]);
    expect(getPaginationRange(4, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationRange(99, 25)).toEqual([1, "ellipsis", 24, 25]);
    expect(getPaginationRange(1, 0)).toEqual([1]);
  });

  it("slices a page and never returns an empty page when rows exist", () => {
    const items = Array.from({ length: 45 }, (_, index) => index + 1);
    expect(getPageSlice(items, 1)).toHaveLength(20);
    expect(getPageSlice(items, 3)).toEqual([41, 42, 43, 44, 45]);
    expect(getPageSlice(items, 99)).toEqual([41, 42, 43, 44, 45]);
    expect(getPageSlice([], 4)).toEqual([]);
  });
});
