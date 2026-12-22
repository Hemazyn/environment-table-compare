import {
  buildRowIndex,
  compareTables,
  filterDifferences,
  getChangedIdentifiers,
  getDifferenceColumnOptions,
  getIdentifierValue,
  sortDifferences,
  summariseDifferences,
} from "@/lib/comparison";
import type { DifferenceItem, TableRow } from "@/lib/types";

function row(id: string, cells: Record<string, string>): TableRow {
  return { id, cells };
}

const baselineColumns = ["id", "name", "status", "legacy_code"];
const baselineRows = [
  row("b1", { id: "EMP-1", name: "Ada", status: "Active", legacy_code: "L1" }),
  row("b2", { id: "EMP-2", name: "Bola", status: "Active", legacy_code: "L2" }),
  row("b3", {
    id: "EMP-3",
    name: "Chidi",
    status: "Pending",
    legacy_code: "L3",
  }),
];
const environmentColumns = ["id", "name", "status", "region"];
const environmentRows = [
  row("e1", { id: "EMP-1", name: "Ada", status: "On leave", region: "West" }),
  row("e2", { id: "EMP-2", name: "Bola", status: "Active", region: "East" }),
  row("e4", { id: "EMP-4", name: "Dami", status: "Active", region: "North" }),
];

describe("compareTables", () => {
  it("finds missing rows, extra rows, changed values and column gaps", () => {
    const differences = compareTables({
      baselineColumns,
      baselineRows,
      environmentColumns,
      environmentRows,
      identifierColumn: "id",
    });

    expect(differences).toEqual([
      {
        id: "missing-row:EMP-3",
        type: "missing-row",
        identifier: "EMP-3",
        column: null,
        baselineValue: null,
        environmentValue: null,
      },
      {
        id: "extra-row:EMP-4",
        type: "extra-row",
        identifier: "EMP-4",
        column: null,
        baselineValue: null,
        environmentValue: null,
      },
      {
        id: "changed-value:EMP-1:status",
        type: "changed-value",
        identifier: "EMP-1",
        column: "status",
        baselineValue: "Active",
        environmentValue: "On leave",
      },
      {
        id: "missing-column:legacy_code",
        type: "missing-column",
        identifier: null,
        column: "legacy_code",
        baselineValue: null,
        environmentValue: null,
      },
      {
        id: "extra-column:region",
        type: "extra-column",
        identifier: null,
        column: "region",
        baselineValue: null,
        environmentValue: null,
      },
    ]);

    // The unchanged row does not become a difference just because the
    // environment has an extra column.
    expect(differences.some((item) => item.identifier === "EMP-2")).toBe(false);
    expect(differences.some((item) => item.column === "name")).toBe(false);

    expect(summariseDifferences(differences)).toEqual({
      "missing-row": 1,
      "extra-row": 1,
      "changed-value": 1,
      "missing-column": 1,
      "extra-column": 1,
    });
  });

  it("returns no differences for identical tables", () => {
    const differences = compareTables({
      baselineColumns,
      baselineRows,
      environmentColumns: baselineColumns,
      environmentRows: baselineRows,
      identifierColumn: "id",
    });
    expect(differences).toEqual([]);
    expect(summariseDifferences(differences)).toEqual({
      "missing-row": 0,
      "extra-row": 0,
      "changed-value": 0,
      "missing-column": 0,
      "extra-column": 0,
    });
  });

  it("reports every changed cell in a row and compares exact text", () => {
    const differences = compareTables({
      baselineColumns: ["id", "name", "status", "note"],
      baselineRows: [
        row("b1", { id: "A", name: "Ada", status: "Active", note: "" }),
        row("b2", { id: "B", name: "Bola", status: "Active", note: "same" }),
      ],
      environmentColumns: ["id", "name", "status", "note"],
      environmentRows: [
        row("e1", { id: " A ", name: "Ada ", status: "On leave", note: " " }),
        row("e2", { id: "B", name: "Bola", status: "Active", note: "Same" }),
      ],
      identifierColumn: "id",
    });

    expect(
      differences
        .filter((item) => item.type === "changed-value")
        .map((item) => [item.identifier, item.column]),
    ).toEqual([
      ["A", "name"],
      ["A", "status"],
      ["A", "note"],
      ["B", "note"],
    ]);
    expect(differences.some((item) => item.type === "extra-row")).toBe(false);
    expect(differences.some((item) => item.type === "missing-row")).toBe(false);
  });

  it("matches rows when the identifier is not the first column", () => {
    const differences = compareTables({
      baselineColumns: ["name", "record_id", "status"],
      baselineRows: [row("b1", { name: "Ada", record_id: "R-1", status: "A" })],
      environmentColumns: ["record_id", "name", "status"],
      environmentRows: [row("e1", { record_id: "R-1", name: "Ada", status: "B" })],
      identifierColumn: "record_id",
    });

    expect(differences).toEqual([
      {
        id: "changed-value:R-1:status",
        type: "changed-value",
        identifier: "R-1",
        column: "status",
        baselineValue: "A",
        environmentValue: "B",
      },
    ]);
  });
});

describe("difference helpers", () => {
  const differences: DifferenceItem[] = [
    {
      id: "missing-row:EMP-3",
      type: "missing-row",
      identifier: "EMP-3",
      column: null,
      baselineValue: null,
      environmentValue: null,
    },
    {
      id: "extra-row:EMP-4",
      type: "extra-row",
      identifier: "EMP-4",
      column: null,
      baselineValue: null,
      environmentValue: null,
    },
    {
      id: "changed-value:EMP-1:status",
      type: "changed-value",
      identifier: "EMP-1",
      column: "status",
      baselineValue: "Active",
      environmentValue: "On leave",
    },
    {
      id: "changed-value:EMP-2:status",
      type: "changed-value",
      identifier: "EMP-2",
      column: "status",
      baselineValue: "Active",
      environmentValue: "Probation",
    },
    {
      id: "missing-column:legacy_code",
      type: "missing-column",
      identifier: null,
      column: "legacy_code",
      baselineValue: null,
      environmentValue: null,
    },
    {
      id: "extra-column:region",
      type: "extra-column",
      identifier: null,
      column: "region",
      baselineValue: null,
      environmentValue: null,
    },
  ];

  it("sorts by type, identifier and value, with empty values last", () => {
    expect(sortDifferences(differences, "type", "asc").map((item) => item.type)).toEqual([
      "missing-row",
      "extra-row",
      "changed-value",
      "changed-value",
      "missing-column",
      "extra-column",
    ]);

    const byIdentifier = sortDifferences(differences, "identifier", "desc");
    expect(byIdentifier.slice(0, 4).map((item) => item.identifier)).toEqual([
      "EMP-4",
      "EMP-3",
      "EMP-2",
      "EMP-1",
    ]);
    expect(byIdentifier.slice(-2).map((item) => item.identifier)).toEqual([null, null]);

    const byEnvironmentValue = sortDifferences(differences, "environment", "asc");
    expect(byEnvironmentValue[0]?.environmentValue).toBe("On leave");
    expect(byEnvironmentValue[1]?.environmentValue).toBe("Probation");
    expect(byEnvironmentValue.slice(2).every((item) => item.environmentValue === null)).toBe(true);
  });

  it("filters by type, column and search text", () => {
    expect(
      filterDifferences(differences, {
        query: "",
        type: "changed-value",
        column: "all",
      }),
    ).toHaveLength(2);
    expect(
      filterDifferences(differences, {
        query: "",
        type: "all",
        column: "region",
      }).map((item) => item.type),
    ).toEqual(["extra-column"]);
    expect(
      filterDifferences(differences, {
        query: "probation",
        type: "all",
        column: "all",
      }).map((item) => item.identifier),
    ).toEqual(["EMP-2"]);
    expect(
      filterDifferences(differences, {
        query: "missing row",
        type: "all",
        column: "all",
      }).map((item) => item.type),
    ).toEqual(["missing-row"]);
    expect(
      filterDifferences(differences, {
        query: "nothing here",
        type: "all",
        column: "all",
      }),
    ).toEqual([]);
  });

  it("builds changed identifier sets and column options", () => {
    expect([...getChangedIdentifiers(differences)]).toEqual(["EMP-1", "EMP-2"]);
    expect(getDifferenceColumnOptions(["id", "name", "status"], ["id", "region"])).toEqual([
      "id",
      "name",
      "status",
      "region",
    ]);
  });

  it("reads trimmed identifiers and indexes rows", () => {
    const rows = [
      row("r1", { id: " A ", name: "first" }),
      row("r2", { id: "A", name: "second" }),
      row("r3", { id: "B", name: "third" }),
    ];
    expect(getIdentifierValue(rows[0] as TableRow, "id")).toBe("A");
    const index = buildRowIndex(rows, "id");
    expect(index.get("A")?.id).toBe("r1");
    expect(index.get("B")?.id).toBe("r3");
  });
});
