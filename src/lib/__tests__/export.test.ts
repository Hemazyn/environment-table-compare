/** @jest-environment node */

import Papa from "papaparse";
import { Workbook } from "exceljs";
import {
  CSV_MIME_TYPE,
  XLSX_MIME_TYPE,
  buildExportFilename,
  buildExportMatrix,
  createExportBlob,
  createXlsxBlob,
  sanitizeSheetName,
  sanitizeSpreadsheetCell,
  serializeCsv,
} from "@/lib/export";
import type { TableRow } from "@/lib/types";

const columns = ["id", "name", "note"];
const rows: TableRow[] = [
  {
    id: "row-1",
    cells: { id: "1", name: "=SUM(A1:A2)", note: "+cmd|' /C calc'!A0" },
  },
  {
    id: "row-2",
    cells: { id: "2", name: "-2+3", note: "@SUM(1,2)" },
  },
  {
    id: "row-3",
    cells: { id: "3", name: "\t=1+1", note: "safe" },
  },
  {
    id: "row-4",
    cells: { id: "4", name: " =2+2", note: 'quoted, "text"\nnext line' },
  },
  {
    id: "row-5",
    cells: { id: "5", name: "\r=1", note: "" },
  },
  {
    id: "row-6",
    cells: { id: "6", name: "Normal value", note: "A-B" },
  },
];

describe("formula injection protection", () => {
  it("prefixes dangerous leading characters with an apostrophe", () => {
    expect(sanitizeSpreadsheetCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell("+1+2")).toBe("'+1+2");
    expect(sanitizeSpreadsheetCell("-2+3")).toBe("'-2+3");
    expect(sanitizeSpreadsheetCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeSpreadsheetCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetCell("\r=1")).toBe("'\r=1");
    expect(sanitizeSpreadsheetCell(" =2+2")).toBe("' =2+2");
    expect(sanitizeSpreadsheetCell("  @cmd")).toBe("'  @cmd");
    expect(sanitizeSpreadsheetCell("\n=1")).toBe("'\n=1");
  });

  it("leaves safe text unchanged", () => {
    expect(sanitizeSpreadsheetCell("Normal value")).toBe("Normal value");
    expect(sanitizeSpreadsheetCell("A-B")).toBe("A-B");
    expect(sanitizeSpreadsheetCell("")).toBe("");
    expect(sanitizeSpreadsheetCell("'already text")).toBe("'already text");
  });

  it("sanitizes headers and body cells", () => {
    const matrix = buildExportMatrix(
      ["=header", "id"],
      [{ id: "row-1", cells: { "=header": "@value", id: "-1" } }],
    );
    expect(matrix).toEqual([
      ["'=header", "id"],
      ["'@value", "'-1"],
    ]);
  });
});

describe("CSV export", () => {
  it("parses back with escaped quotes, commas and newlines", () => {
    const csv = serializeCsv(columns, rows);
    const parsed = Papa.parse<string[]>(csv, { delimiter: "," });
    expect(parsed.errors).toEqual([]);
    expect(parsed.data[0]).toEqual(["id", "name", "note"]);
    expect(parsed.data[1]).toEqual(["1", "'=SUM(A1:A2)", "'+cmd|' /C calc'!A0"]);
    expect(parsed.data[2]).toEqual(["2", "'-2+3", "'@SUM(1,2)"]);
    expect(parsed.data[3]).toEqual(["3", "'\t=1+1", "safe"]);
    expect(parsed.data[4]).toEqual(["4", "' =2+2", 'quoted, "text"\nnext line']);
    expect(parsed.data[5]?.[1]?.startsWith("'")).toBe(true);
    expect(parsed.data[6]).toEqual(["6", "Normal value", "A-B"]);
  });

  it("creates a CSV blob with the right MIME type", async () => {
    const blob = await createExportBlob(columns, rows, "csv");
    expect(blob.type).toBe(CSV_MIME_TYPE);
    expect(await blob.text()).toContain("'=SUM(A1:A2)");
  });
});

describe("XLSX export", () => {
  it("writes sanitized text cells, not formulas", async () => {
    const blob = await createXlsxBlob(columns, rows, "Export/Test");
    expect(blob.type).toBe(XLSX_MIME_TYPE);

    const workbook = new Workbook();
    await workbook.xlsx.load(await blob.arrayBuffer());
    const worksheet = workbook.worksheets[0];
    expect(worksheet?.name).toBe("Export Test");

    expect(worksheet?.getCell(1, 1).value).toBe("id");
    expect(worksheet?.getCell(2, 2).value).toBe("'=SUM(A1:A2)");
    expect(worksheet?.getCell(2, 3).value).toBe("'+cmd|' /C calc'!A0");
    expect(worksheet?.getCell(3, 2).value).toBe("'-2+3");
    expect(worksheet?.getCell(3, 3).value).toBe("'@SUM(1,2)");
    expect(worksheet?.getCell(4, 2).value).toBe("'\t=1+1");
    expect(worksheet?.getCell(5, 2).value).toBe("' =2+2");
    // Excel normalizes a carriage return to a line feed, but the leading
    // apostrophe still protects the cell from formula injection.
    expect(worksheet?.getCell(6, 2).value).toBe("'\n=1");
    expect(worksheet?.getCell(7, 2).value).toBe("Normal value");
    expect(worksheet?.getCell(7, 3).value).toBe("A-B");

    for (const address of ["B2", "C2", "B3", "C3", "B7"]) {
      expect(typeof worksheet?.getCell(address).value).toBe("string");
    }
  });

  it("cleans sheet names and falls back to Data", () => {
    expect(sanitizeSheetName("Finance [Q1]: draft?/\\*")).toBe("Finance Q1 draft");
    expect(sanitizeSheetName("   ")).toBe("Data");
    expect(sanitizeSheetName("A".repeat(40))).toHaveLength(31);
  });
});

describe("export filenames", () => {
  it("builds safe names for each scope", () => {
    expect(
      buildExportFilename({
        environmentName: "System Integration Testing (SIT)",
        format: "csv",
        scope: "filtered",
      }),
    ).toBe("system-integration-testing-sit-filtered.csv");

    expect(
      buildExportFilename({
        environmentName: "Development",
        format: "xlsx",
        scope: "row",
        rowIdentifier: "EMP/001",
      }),
    ).toBe("development-row-emp-001.xlsx");

    expect(
      buildExportFilename({
        environmentName: "User Acceptance Testing (UAT)",
        format: "csv",
        scope: "selected",
        count: 3,
      }),
    ).toBe("user-acceptance-testing-uat-selected-3.csv");

    expect(
      buildExportFilename({
        environmentName: "  ",
        format: "csv",
        scope: "filtered",
      }),
    ).toBe("environment-filtered.csv");
  });
});
