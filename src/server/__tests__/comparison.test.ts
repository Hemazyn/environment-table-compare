/** @jest-environment node */

import { createConnector } from "@/server/config";
import { diffLines, diffMultiValueFields, diffTableStructures } from "@/server/compare/diff";
import {
  buildReport,
  collectRoutineSummaries,
  compareRoutines,
  compareConfigRecords,
  type ComparisonReport,
} from "@/server/compare/engine";
import { compareMigrationRecords, getMigrationCheckDetail } from "@/server/compare/checks";
import {
  buildExport,
  listComponents,
  summariseReport,
  type ListOptions,
} from "@/server/compare/report";
import type { MultiValueFieldDiff } from "@/lib/types";

function baseOptions(overrides: Partial<ListOptions> = {}): ListOptions {
  return {
    source: "development",
    target: "sit",
    query: "",
    status: "all",
    module: "all",
    sort: "name",
    direction: "asc",
    page: 1,
    dismissed: new Set<string>(),
    ...overrides,
  };
}

describe("line diff", () => {
  it("marks equal lines as unchanged and pairs changed lines", () => {
    const rows = diffLines("one\ntwo\nthree", "one\nTWO\nthree");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ changed: false, sourceText: "one", targetText: "one" });
    expect(rows[1]).toMatchObject({
      changed: true,
      sourceText: "two",
      targetText: "TWO",
    });
    expect(rows[2]).toMatchObject({ changed: false });
  });

  it("handles added and removed lines", () => {
    const rows = diffLines("a\nb", "a\nb\nc");
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({
      changed: true,
      sourceLine: null,
      sourceText: null,
      targetLine: 3,
      targetText: "c",
    });
  });
});

describe("multi-value and sub-value comparison", () => {
  it("compares positions, not one joined string", () => {
    const source = { FIELDS: [["A", "B"]] };
    const target = { FIELDS: [["A"], ["B"]] };
    const result = diffMultiValueFields(source, target);
    expect(result.isDifferent).toBe(true);
    expect(result.changedFields).toBe(1);
    expect(result.changedPositions).toBe(2);

    const positions = result.fields[0]?.positions ?? [];
    expect(positions).toEqual(
      expect.arrayContaining([
        { multiValue: 1, subValue: 1, source: "A", target: "A", kind: "same" },
        { multiValue: 1, subValue: 2, source: "B", target: null, kind: "only-source" },
        { multiValue: 2, subValue: 1, source: null, target: "B", kind: "only-target" },
      ]),
    );
  });

  it("flags only the changed sub-value position", () => {
    const source = {
      DESCRIPTION: [["Config"]],
      LIST: [["A", "B"], ["C"]],
    };
    const target = {
      DESCRIPTION: [["Config"]],
      LIST: [["A", "CHANGED"], ["C"]],
    };
    const result = diffMultiValueFields(source, target);
    expect(result.isDifferent).toBe(true);
    expect(result.changedFields).toBe(1);
    expect(result.changedPositions).toBe(1);

    const list = result.fields.find((field) => field.field === "LIST");
    expect(list?.kind).toBe("different");
    const changed = list?.positions.filter((position) => position.kind === "different") ?? [];
    expect(changed).toEqual([
      { multiValue: 1, subValue: 2, source: "B", target: "CHANGED", kind: "different" },
    ]);
    expect(
      list?.positions
        .filter((position) => position.kind === "same")
        .map((position) => [position.multiValue, position.subValue]),
    ).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  it("marks fields that exist on only one side", () => {
    const source = { SHARED: [["X"]], ONLY_SOURCE: [["Y"]] };
    const target = { SHARED: [["X"]], ONLY_TARGET: [["Z"]] };
    const result = diffMultiValueFields(source, target);
    const byField = new Map<string, MultiValueFieldDiff>(
      result.fields.map((field) => [field.field, field]),
    );
    expect(byField.get("SHARED")?.kind).toBe("same");
    expect(byField.get("ONLY_SOURCE")?.kind).toBe("only-source");
    expect(byField.get("ONLY_TARGET")?.kind).toBe("only-target");
    expect(result.changedFields).toBe(2);
  });
});

describe("table structure comparison", () => {
  it("reports field, type and value structure differences", () => {
    const result = diffTableStructures(
      {
        name: "F.CUST.PARAMETER",
        module: "Customer",
        fields: [
          { name: "ID", type: "A", length: 10, valueStructure: "single" },
          { name: "AMOUNT", type: "AMT", length: 18, valueStructure: "single" },
          { name: "LIST", type: "A", length: 35, valueStructure: "multi" },
          { name: "ONLY.SOURCE", type: "A", length: 5, valueStructure: "single" },
        ],
      },
      {
        name: "F.CUST.PARAMETER",
        module: "Customer",
        fields: [
          { name: "ID", type: "N", length: 12, valueStructure: "single" },
          { name: "AMOUNT", type: "AMT", length: 18, valueStructure: "single" },
          { name: "LIST", type: "A", length: 35, valueStructure: "sub" },
          { name: "ONLY.TARGET", type: "A", length: 5, valueStructure: "single" },
        ],
      },
    );

    expect(result.isDifferent).toBe(true);
    expect(result.fieldDifferences).toBe(2);
    expect(result.typeDifferences).toBe(1);
    expect(result.structureDifferences).toBe(1);

    const idRow = result.rows.find((row) => row.name === "ID");
    expect(idRow?.changes).toEqual(["type", "length"]);
    const listRow = result.rows.find((row) => row.name === "LIST");
    expect(listRow?.changes).toEqual(["value-structure"]);
    expect(result.rows.find((row) => row.name === "ONLY.SOURCE")?.changes).toEqual([
      "missing-in-target",
    ]);
    expect(result.rows.find((row) => row.name === "ONLY.TARGET")?.changes).toEqual([
      "missing-in-source",
    ]);
  });
});

describe("environment comparison", () => {
  let report: ComparisonReport;

  beforeAll(async () => {
    report = await buildReport(createConnector("development"), createConnector("sit"));
  });

  it("produces every status and keeps extraction failures out of matching", () => {
    const all = [
      ...report.routines,
      ...report.definitions,
      ...report.tables,
      ...report.configRecords,
      ...report.migrationChecks,
    ];
    const statuses = new Set(all.map((item) => item.status));
    expect(statuses).toEqual(
      new Set(["matching", "different", "only-source", "only-target", "extraction-failed"]),
    );

    const failed = all.filter((item) => item.status === "extraction-failed");
    expect(failed.length).toBeGreaterThan(0);
    failed.forEach((item) => {
      expect(item.error).toBeTruthy();
      expect(item.status).not.toBe("matching");
    });
  });

  it("summarises all five component types and excludes dismissed results", () => {
    const summary = summariseReport(report, new Set());
    const total =
      report.routines.length +
      report.definitions.length +
      report.tables.length +
      report.configRecords.length +
      report.migrationChecks.length;
    expect(
      summary.matching +
        summary.different +
        summary.onlySource +
        summary.onlyTarget +
        summary.failed,
    ).toBe(total);
    expect(summary.failed).toBeGreaterThan(0);

    const first = report.routines[0];
    if (!first) {
      throw new Error("Expected at least one routine.");
    }
    const afterDismiss = summariseReport(report, new Set([first.key]));
    const beforeTotal =
      summary.matching +
      summary.different +
      summary.onlySource +
      summary.onlyTarget +
      summary.failed;
    const afterTotal =
      afterDismiss.matching +
      afterDismiss.different +
      afterDismiss.onlySource +
      afterDismiss.onlyTarget +
      afterDismiss.failed;
    expect(afterTotal).toBe(beforeTotal - 1);
  });

  it("keeps table extraction to structures only and collects list pages", async () => {
    const connector = createConnector("development");
    const routines = await collectRoutineSummaries(connector);
    expect(routines.length).toBeGreaterThanOrEqual(500);
    expect(report.tables.every((item) => !("rows" in item))).toBe(true);
  });

  it("finds routines that differ and reports extraction failures", async () => {
    const comparisons = await compareRoutines(
      createConnector("development"),
      createConnector("sit"),
    );
    const different = comparisons.find((item) => item.status === "different");
    expect(different?.changedLines).toBeGreaterThan(0);
    const failed = comparisons.find((item) => item.status === "extraction-failed");
    expect(failed?.error).toMatch(/extraction failed/i);
  });

  it("compares configuration records position by position", async () => {
    const comparisons = await compareConfigRecords(
      createConnector("development"),
      createConnector("sit"),
    );
    const different = comparisons.find((item) => item.status === "different");
    expect(different?.changedPositions).toBeGreaterThan(0);
  });

  it("compares T24 migration records and flags environment-specific risks", async () => {
    const checks = await compareMigrationRecords(
      createConnector("development"),
      createConnector("sit"),
    );
    const componentTypes = new Set(checks.map((item) => item.componentType));
    for (const type of [
      "LOCAL.REF.TABLE",
      "LOCAL.TABLE",
      "STANDARD.SELECTION",
      "EB.API",
      "PGM.FILE",
      "FILE.CONTROL",
      "VERSION.CONTROL",
      "COMPANY",
      "INTERCO.PARAMETER",
      "TSA.SERVICE",
      "TSA.WORKLOAD.PROFILE",
      "BATCH",
      "OFS.SOURCE",
      "IRIS.METADATA",
      "CURRENCY",
      "COUNTRY",
      "CATEGORY",
      "TRANSACTION",
      "FT.TXN.TYPE.CONDITION",
      "USER",
      "USER.SMS.GROUP",
      "OVERRIDE.CLASS.DETAILS",
    ]) {
      expect(componentTypes.has(type)).toBe(true);
    }

    const failed = checks.filter((item) => item.status === "extraction-failed");
    expect(failed).toHaveLength(1);
    expect(failed[0]?.name).toBe("OFS.SOURCE.IRIS.IN");
    expect(failed[0]?.error).toMatch(/extraction failed/i);
    expect(failed[0]?.errors).toBeGreaterThan(0);

    const endpoint = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "OFS.SOURCE.OUTBOUND",
    );
    expect(endpoint?.status).toBe("different");
    expect(
      endpoint?.findings.some(
        (finding) => finding.severity === "error" && /development value/i.test(finding.message),
      ),
    ).toBe(true);

    const localField = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "LOCAL.REF.TABLE.CUSTOMER.02",
    );
    expect(
      localField?.findings.some(
        (finding) => finding.severity === "error" && /slot position differs/i.test(finding.message),
      ),
    ).toBe(true);
    expect(
      localField?.findings.some(
        (finding) => finding.severity === "error" && /slot collision/i.test(finding.message),
      ),
    ).toBe(true);

    const selection = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "STANDARD.SELECTION.CUSTOMER",
    );
    expect(
      selection?.findings.some(
        (finding) =>
          finding.severity === "error" && /rebuild status is PENDING/i.test(finding.message),
      ),
    ).toBe(true);

    const security = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "USER.TESTUSER",
    );
    expect(
      security?.findings.some(
        (finding) => finding.severity === "warning" && /do not overwrite/i.test(finding.message),
      ),
    ).toBe(true);

    const service = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "TSA.SERVICE.OFS.PROCESS",
    );
    expect(
      service?.findings.some(
        (finding) =>
          finding.severity === "warning" && /service control status differs/i.test(finding.message),
      ),
    ).toBe(true);

    const workload = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "TSA.WORKLOAD.PROFILE.DEFAULT",
    );
    expect(
      workload?.findings.some(
        (finding) => finding.severity === "warning" && /target capacity/i.test(finding.message),
      ),
    ).toBe(true);

    const reference = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "CURRENCY.EUR",
    );
    expect(
      reference?.findings.some(
        (finding) =>
          finding.severity === "warning" && /reference data differs/i.test(finding.message),
      ),
    ).toBe(true);

    const missing = await getMigrationCheckDetail(
      createConnector("development"),
      createConnector("sit"),
      "EB.API.ACCT.VALIDATE",
    );
    expect(missing?.status).toBe("only-source");
    expect(
      missing?.findings.some(
        (finding) => finding.severity === "error" && /missing in/i.test(finding.message),
      ),
    ).toBe(true);
  });
});

describe("server-side list, search, filter, sort and export", () => {
  it("paginates by 20 and clamps pages", async () => {
    const first = await listComponents("routines", baseOptions());
    expect(first.items).toHaveLength(20);
    expect(first.pageInfo).toMatchObject({ page: 1, pageSize: 20 });
    expect(first.totalFiltered).toBeGreaterThanOrEqual(500);
    expect(first.filteredKeys).toHaveLength(first.totalFiltered);

    const lastPage = await listComponents(
      "routines",
      baseOptions({ page: 9999, sort: "changedLines", direction: "desc" }),
    );
    expect(lastPage.pageInfo.page).toBe(lastPage.pageInfo.totalPages);
    expect(lastPage.items.length).toBeGreaterThan(0);
  });

  it("filters by status, module and search query on the server", async () => {
    const failed = await listComponents("routines", baseOptions({ status: "extraction-failed" }));
    expect(failed.totalFiltered).toBeGreaterThan(0);
    failed.items.forEach((item) => expect(item.status).toBe("extraction-failed"));

    const customer = await listComponents("definitions", baseOptions({ module: "Customer" }));
    expect(customer.totalFiltered).toBeGreaterThan(0);
    customer.items.forEach((item) => expect(item.module).toBe("Customer"));
    expect(customer.filteredKeys.length).toBe(customer.totalFiltered);

    const target = failed.items[0] as { key: string; name?: string } | undefined;
    if (!target) {
      throw new Error("Expected a failed routine.");
    }
    const searched = await listComponents(
      "routines",
      baseOptions({ query: target.name ?? "", status: "all" }),
    );
    expect(searched.items.some((item) => item.key === target.key)).toBe(true);
  });

  it("lists, filters, sorts and exports T24 migration checks on the server", async () => {
    const failed = await listComponents("t24-checks", baseOptions({ status: "extraction-failed" }));
    expect(failed.items).toHaveLength(1);
    expect(failed.items[0]).toMatchObject({
      name: "OFS.SOURCE.IRIS.IN",
      componentType: "OFS.SOURCE",
    });
    expect(failed.summary.failed).toBeGreaterThan(0);

    const errors = await listComponents(
      "t24-checks",
      baseOptions({ query: "slot collision", sort: "errors", direction: "desc" }),
    );
    expect(errors.totalFiltered).toBeGreaterThan(0);
    expect(
      errors.items.some(
        (item) =>
          "name" in item &&
          item.name === "LOCAL.REF.TABLE.CUSTOMER.02" &&
          "errors" in item &&
          item.errors > 0,
      ),
    ).toBe(true);

    const byComponent = await listComponents(
      "t24-checks",
      baseOptions({ query: "TSA.SERVICE", page: 1 }),
    );
    expect(byComponent.totalFiltered).toBeGreaterThan(0);

    const exported = await buildExport(
      "t24-checks",
      baseOptions({ status: "all" }),
      "filtered",
      new Set(),
    );
    expect(exported.columns).toContain("Findings");
    expect(exported.rows.length).toBeGreaterThan(50);
    expect(exported.rows.every((row) => row.length === exported.columns.length)).toBe(true);
    expect(exported.rows.some((row) => /slot collision/i.test(row.join(" ")))).toBe(true);
  });

  it("dismisses results without changing the environments", async () => {
    const before = await listComponents("tables", baseOptions());
    const first = before.items[0];
    if (!first) {
      throw new Error("Expected a table result.");
    }
    const after = await listComponents("tables", baseOptions({ dismissed: new Set([first.key]) }));
    expect(after.items.some((item) => item.key === first.key)).toBe(false);
    expect(after.filteredKeys).not.toContain(first.key);
    const beforeTotal = Object.values(before.summary).reduce((sum, value) => sum + value, 0);
    const afterTotal = Object.values(after.summary).reduce((sum, value) => sum + value, 0);
    expect(afterTotal).toBe(beforeTotal - 1);

    const again = await listComponents("tables", baseOptions());
    expect(again.items.some((item) => item.key === first.key)).toBe(true);
  });

  it("exports filtered and selected rows", async () => {
    const failedRoutines = await listComponents(
      "routines",
      baseOptions({ status: "extraction-failed" }),
    );
    const filteredExport = await buildExport(
      "routines",
      baseOptions({ status: "extraction-failed" }),
      "filtered",
      new Set(),
    );
    expect(filteredExport.columns).toEqual([
      "Name",
      "Language",
      "Module",
      "Status",
      "Changed lines",
      "Error",
    ]);
    expect(filteredExport.rows).toHaveLength(failedRoutines.totalFiltered);
    expect(filteredExport.rows.every((row) => row[3] === "Extraction failed")).toBe(true);

    const selectedKeys = new Set(failedRoutines.items.slice(0, 1).map((item) => item.key));
    const selectedExport = await buildExport(
      "routines",
      baseOptions({ status: "matching" }),
      "selected",
      selectedKeys,
    );
    expect(selectedExport.rows).toHaveLength(1);
    expect(selectedExport.rows[0]?.[0]).toBe(
      (failedRoutines.items[0] as { name?: string } | undefined)?.name,
    );
  });
});
