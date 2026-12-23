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

const columns = ["Name", "Language", "Detail"];
const rows: string[][] = [
  ["CUST.CHECK", "=SUM(A1:A2)", "+cmd|' /C calc'!A0"],
  ["ACCT.POST", "-2+3", "@SUM(1,2)"],
  ["FT.RUN", "\t=1+1", "safe"],
  ["LD.LIMIT", " =2+2", 'quoted, "text"\nnext line'],
  ["SO.CREATE", "\r=1", ""],
  ["COB.START", "Normal value", "A-B"],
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
    const matrix = buildExportMatrix(["=header", "Name"], [["@value", "-1"]]);
    expect(matrix).toEqual([
      ["'=header", "Name"],
      ["'@value", "'-1"],
    ]);
  });
});

describe("CSV export", () => {
  it("parses back with escaped quotes, commas and newlines", () => {
    const csv = serializeCsv(columns, rows);
    const parsed = Papa.parse<string[]>(csv, { delimiter: "," });
    expect(parsed.errors).toEqual([]);
    expect(parsed.data[0]).toEqual(["Name", "Language", "Detail"]);
    expect(parsed.data[1]).toEqual(["CUST.CHECK", "'=SUM(A1:A2)", "'+cmd|' /C calc'!A0"]);
    expect(parsed.data[2]).toEqual(["ACCT.POST", "'-2+3", "'@SUM(1,2)"]);
    expect(parsed.data[3]).toEqual(["FT.RUN", "'\t=1+1", "safe"]);
    expect(parsed.data[4]).toEqual(["LD.LIMIT", "' =2+2", 'quoted, "text"\nnext line']);
    expect(parsed.data[5]?.[1]?.startsWith("'")).toBe(true);
    expect(parsed.data[6]).toEqual(["COB.START", "Normal value", "A-B"]);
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

    expect(worksheet?.getCell(1, 1).value).toBe("Name");
    expect(worksheet?.getCell(2, 2).value).toBe("'=SUM(A1:A2)");
    expect(worksheet?.getCell(2, 3).value).toBe("'+cmd|' /C calc'!A0");
    expect(worksheet?.getCell(3, 2).value).toBe("'-2+3");
    expect(worksheet?.getCell(3, 3).value).toBe("'@SUM(1,2)");
    expect(worksheet?.getCell(4, 2).value).toBe("'\t=1+1");
    expect(worksheet?.getCell(5, 2).value).toBe("' =2+2");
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
        source: "System Integration Testing (SIT)",
        target: "User Acceptance Testing (UAT)",
        component: "routines",
        format: "csv",
        scope: "filtered",
      }),
    ).toBe("system-integration-testing-sit-vs-user-acceptance-testing-uat-routines-filtered.csv");

    expect(
      buildExportFilename({
        source: "Development",
        target: "SIT",
        component: "config-records",
        format: "xlsx",
        scope: "selected",
        count: 3,
      }),
    ).toBe("development-vs-sit-config-records-selected-3.xlsx");

    expect(
      buildExportFilename({
        source: "  ",
        target: "",
        component: "tables",
        format: "csv",
        scope: "filtered",
      }),
    ).toBe("source-vs-target-tables-filtered.csv");
  });
});
