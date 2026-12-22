/** @jest-environment node */

import { Workbook } from "exceljs";
import {
  findIdentifierCandidate,
  getFileExtension,
  isSupportedFileName,
  normalizeIdentifierValue,
  parseCsvText,
  parseXlsxData,
  validateIdentifierColumn,
} from "@/lib/parsing";
import type { ParsedTable, TableRow } from "@/lib/types";

function row(id: string, cells: Record<string, string>): TableRow {
  return { id, cells };
}

function expectTable(result: ReturnType<typeof parseCsvText>): ParsedTable {
  if (!result.ok) {
    throw new Error(result.issues.map((issue) => issue.message).join("; "));
  }
  return result.table;
}

type CellInput =
  | string
  | number
  | boolean
  | Date
  | null
  | { formula: string; result?: number | string | boolean | Date };

async function createWorkbookBuffer(rows: CellInput[][]): Promise<ArrayBuffer> {
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet("Data");
  worksheet.addRows(rows);
  return workbook.xlsx.writeBuffer();
}

describe("CSV parsing", () => {
  it("reads headers, quoted values, BOM and blank rows", () => {
    const csv =
      '\uFEFF id , name , note\r\n1,Ada,"Likes commas, quotes ""and"" code"\r\n\r\n2,Bola,\r\n';
    const table = expectTable(parseCsvText(csv));

    expect(table.columns).toEqual(["id", "name", "note"]);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]).toEqual({
      id: "row-1",
      cells: {
        id: "1",
        name: "Ada",
        note: 'Likes commas, quotes "and" code',
      },
    });
    expect(table.rows[1]).toEqual({
      id: "row-2",
      cells: { id: "2", name: "Bola", note: "" },
    });
  });

  it("reports empty files and tables without data", () => {
    expect(parseCsvText("")).toEqual({
      ok: false,
      issues: [
        {
          code: "empty-file",
          message: "The file is empty. Add a header row and at least one data row.",
        },
      ],
    });
    expect(parseCsvText("  \n \n")).toMatchObject({
      ok: false,
      issues: [{ code: "empty-file" }],
    });
    expect(parseCsvText("id,name\n\n")).toMatchObject({
      ok: false,
      issues: [{ code: "empty-table" }],
    });
  });

  it("reports repeated and empty column names", () => {
    const repeated = parseCsvText("id,name,Name\n1,Ada,A");
    expect(repeated).toMatchObject({
      ok: false,
      issues: [{ code: "duplicate-column" }],
    });
    if (!repeated.ok) {
      expect(repeated.issues[0]?.message).toContain('"Name"');
    }

    const emptyHeader = parseCsvText("id,,name\n1,x,Ada");
    expect(emptyHeader).toMatchObject({
      ok: false,
      issues: [{ code: "empty-header" }],
    });
    // A line made only of empty cells is skipped as a blank line.
    expect(parseCsvText(",,\n,")).toMatchObject({
      ok: false,
      issues: [{ code: "empty-file" }],
    });
  });

  it("reports data past the last named column", () => {
    const result = parseCsvText("id,name\n1,Ada,extra\n2,Bola");
    expect(result).toMatchObject({
      ok: false,
      issues: [{ code: "extra-values" }],
    });
    if (!result.ok) {
      expect(result.issues[0]?.message).toContain("Row 2");
    }

    // A trailing comma on the header is not a real column.
    const trailing = expectTable(parseCsvText("id,name,\n1,Ada,"));
    expect(trailing.columns).toEqual(["id", "name"]);
    expect(trailing.rows[0]?.cells).toEqual({ id: "1", name: "Ada" });
  });

  it("reports malformed CSV text", () => {
    const result = parseCsvText('id,name\n1,"Ada');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]?.code).toBe("parse-error");
    }
  });
});

describe("XLSX parsing", () => {
  it("normalizes text, numbers, booleans, dates and formula results", async () => {
    const buffer = await createWorkbookBuffer([
      ["id", "name", "active", "start_date", "score", "double"],
      ["A1", "Ada", true, new Date(Date.UTC(2024, 0, 15)), 12.5, { formula: "B2", result: 25 }],
      ["A2", "Bola", false, null, null, null],
    ]);

    const result = await parseXlsxData(buffer);
    if (!result.ok) {
      throw new Error(result.issues.map((issue) => issue.message).join("; "));
    }

    expect(result.table.columns).toEqual(["id", "name", "active", "start_date", "score", "double"]);
    expect(result.table.rows[0]?.cells).toEqual({
      id: "A1",
      name: "Ada",
      active: "TRUE",
      start_date: "2024-01-15",
      score: "12.5",
      double: "25",
    });
    expect(result.table.rows[1]?.cells).toEqual({
      id: "A2",
      name: "Bola",
      active: "FALSE",
      start_date: "",
      score: "",
      double: "",
    });
  });

  it("rejects repeated columns and extra values", async () => {
    const repeated = await parseXlsxData(
      await createWorkbookBuffer([
        ["id", "name", "name"],
        ["A1", "Ada", "A"],
      ]),
    );
    expect(repeated).toMatchObject({
      ok: false,
      issues: [{ code: "duplicate-column" }],
    });

    const extra = await parseXlsxData(
      await createWorkbookBuffer([
        ["id", "name"],
        ["A1", "Ada", "extra"],
      ]),
    );
    expect(extra).toMatchObject({
      ok: false,
      issues: [{ code: "extra-values" }],
    });
  });

  it("returns a clear error for data that is not a workbook", async () => {
    const result = await parseXlsxData(new ArrayBuffer(4));
    expect(result).toMatchObject({
      ok: false,
      issues: [{ code: "read-error" }],
    });
  });
});

describe("identifier checks", () => {
  it("accepts a valid identifier column", () => {
    expect(
      validateIdentifierColumn(
        ["id", "name"],
        [row("1", { id: "A", name: "Ada" }), row("2", { id: "B", name: "Bola" })],
        "id",
      ),
    ).toEqual([]);
  });

  it("reports a missing identifier column", () => {
    const issues = validateIdentifierColumn(["name"], [row("1", { name: "Ada" })], "id");
    expect(issues).toMatchObject([{ code: "missing-identifier-column" }]);
    expect(issues[0]?.message).toContain('"id"');
  });

  it("reports empty and repeated identifiers, ignoring outer spaces", () => {
    const rows = [
      row("1", { id: "A" }),
      row("2", { id: " A " }),
      row("3", { id: "" }),
      row("4", { id: "B" }),
      row("5", { id: "   " }),
    ];
    const issues = validateIdentifierColumn(["id"], rows, "id");

    expect(issues.map((issue) => issue.code)).toEqual(["empty-identifier", "duplicate-identifier"]);
    expect(issues[0]?.message).toContain("2 empty identifier values");
    expect(issues[1]?.message).toContain('"A" (2 times)');
  });

  it("finds an identifier candidate, preferring common names", () => {
    const preferred = findIdentifierCandidate(
      ["name", "record_id"],
      [row("1", { name: "Ada", record_id: "R-1" }), row("2", { name: "Bola", record_id: "R-2" })],
    );
    expect(preferred).toEqual({ ok: true, column: "record_id" });

    const fallback = findIdentifierCandidate(
      ["group", "email"],
      [
        row("1", { group: "A", email: "ada@example.test" }),
        row("2", { group: "A", email: "bola@example.test" }),
      ],
    );
    expect(fallback).toEqual({ ok: true, column: "email" });
  });

  it("lists identifier problems when no column is usable", () => {
    const result = findIdentifierCandidate(
      ["group", "name"],
      [row("1", { group: "A", name: "Ada" }), row("2", { group: "A", name: "Ada" })],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.code === "duplicate-identifier")).toBe(true);
      expect(result.issues.at(-1)?.code).toBe("no-identifier-candidate");
    }
  });

  it("normalizes identifier values and file extensions", () => {
    expect(normalizeIdentifierValue("  A-1 ")).toBe("A-1");
    expect(normalizeIdentifierValue(undefined)).toBe("");
    expect(getFileExtension("Report.CSV")).toBe(".csv");
    expect(getFileExtension("folder/export.final.XLSX")).toBe(".xlsx");
    expect(getFileExtension("no-extension")).toBe("");
    expect(isSupportedFileName("table.csv")).toBe(true);
    expect(isSupportedFileName("table.xlsx")).toBe(true);
    expect(isSupportedFileName("table.xls")).toBe(false);
    expect(isSupportedFileName("table.txt")).toBe(false);
  });
});
