/** @jest-environment node */

jest.mock("next/server", () => ({
  connection: jest.fn(async () => undefined),
}));

import { GET as getEnvironments } from "@/app/api/environments/route";
import { POST as compareRoute } from "@/app/api/compare/route";
import { POST as routinesRoute } from "@/app/api/compare/routines/route";
import { POST as definitionsRoute } from "@/app/api/compare/definitions/route";
import { POST as tablesRoute } from "@/app/api/compare/tables/route";
import { POST as configRecordsRoute } from "@/app/api/compare/config-records/route";
import { POST as t24ChecksRoute } from "@/app/api/compare/t24-checks/route";
import { POST as t24CheckDetailRoute } from "@/app/api/compare/t24-check-detail/route";
import { POST as routineDetailRoute } from "@/app/api/compare/routine-detail/route";
import { POST as definitionDetailRoute } from "@/app/api/compare/definition-detail/route";
import { POST as tableDetailRoute } from "@/app/api/compare/table-detail/route";
import { POST as configRecordDetailRoute } from "@/app/api/compare/config-record-detail/route";
import { POST as exportRoute } from "@/app/api/compare/export/route";
import type {
  ComponentListResponse,
  CompareStreamEvent,
  DefinitionListItem,
  MigrationCheckDetailResponse,
  MigrationCheckListItem,
  RecordDetailResponse,
  RoutineDetailResponse,
  RoutineListItem,
  TableDetailResponse,
  TableListItem,
} from "@/lib/types";

function post(body: unknown, url = "http://localhost/api/compare"): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const base = { source: "development", target: "sit" };

describe("route handlers", () => {
  it("lists environment choices with a demo flag and no credentials", async () => {
    const previous = process.env.T24_DEV_PASSWORD;
    process.env.T24_DEV_PASSWORD = "super-secret";
    try {
      const response = await getEnvironments();
      expect(response.status).toBe(200);
      const text = await response.text();
      expect(text).toContain("Development");
      expect(text).toContain("System Integration Testing (SIT)");
      expect(text).toContain("User Acceptance Testing (UAT)");
      expect(text).toContain('"demo":true');
      expect(text).not.toContain("super-secret");
      expect(text).not.toMatch(/password|username|baseUrl/i);
    } finally {
      if (previous === undefined) {
        delete process.env.T24_DEV_PASSWORD;
      } else {
        process.env.T24_DEV_PASSWORD = previous;
      }
    }
  });

  it("rejects invalid compare requests", async () => {
    const same = await compareRoute(post({ source: "development", target: "development" }));
    expect(same.status).toBe(400);
    expect((await same.json()) as { error: string }).toMatchObject({
      error: expect.stringMatching(/differ/i),
    });

    const missing = await routinesRoute(post({ source: "development" }));
    expect(missing.status).toBe(400);
  });

  it("streams compare progress steps and a summary", async () => {
    const response = await compareRoute(post(base));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");

    const events = (await response.text())
      .split("\n")
      .filter((line) => line.trim() !== "")
      .map((line) => JSON.parse(line) as CompareStreamEvent);

    const steps = events
      .filter(
        (event): event is Extract<CompareStreamEvent, { type: "progress" }> =>
          event.type === "progress",
      )
      .map((event) => event.step);
    expect(steps).toEqual([
      "connecting",
      "extracting-routines",
      "extracting-definitions",
      "extracting-tables",
      "extracting-config-records",
      "extracting-t24-checks",
      "comparing",
    ]);

    const result = events.find((event) => event.type === "result");
    expect(result?.type).toBe("result");
    if (result?.type === "result") {
      expect(result.summary.matching).toBeGreaterThan(0);
      expect(result.summary.different).toBeGreaterThan(0);
      expect(result.summary.onlySource).toBeGreaterThan(0);
      expect(result.summary.onlyTarget).toBeGreaterThan(0);
      expect(result.summary.failed).toBeGreaterThan(0);
    }
    expect(events[events.length - 1]).toEqual({ type: "done" });
  });

  it("returns server-side filtered and paged lists from each tab route", async () => {
    const routines = await routinesRoute(
      post(
        { ...base, status: "extraction-failed", page: 1 },
        "http://localhost/api/compare/routines",
      ),
    );
    expect(routines.status).toBe(200);
    const routinesBody = (await routines.json()) as ComponentListResponse<RoutineListItem>;
    expect(routinesBody.items.length).toBeGreaterThan(0);
    expect(routinesBody.items.every((item) => item.status === "extraction-failed")).toBe(true);
    expect(routinesBody.summary.failed).toBeGreaterThan(0);

    const definitions = await definitionsRoute(
      post({ ...base, module: "Customer" }, "http://localhost/api/compare/definitions"),
    );
    const definitionsBody = (await definitions.json()) as ComponentListResponse;
    expect(definitionsBody.items.every((item) => item.module === "Customer")).toBe(true);

    const tables = await tablesRoute(
      post(
        { ...base, status: "different", sort: "fieldDifferences", direction: "desc" },
        "http://localhost/api/compare/tables",
      ),
    );
    const tablesBody = (await tables.json()) as ComponentListResponse<TableListItem>;
    expect(tablesBody.items.length).toBeGreaterThan(0);

    const configRecords = await configRecordsRoute(
      post({ ...base, page: 2 }, "http://localhost/api/compare/config-records"),
    );
    const configBody = (await configRecords.json()) as ComponentListResponse;
    expect(configBody.pageInfo.page).toBe(2);
    expect(configBody.items).toHaveLength(20);

    const t24Checks = await t24ChecksRoute(
      post(
        { ...base, sort: "errors", direction: "desc", page: 1 },
        "http://localhost/api/compare/t24-checks",
      ),
    );
    expect(t24Checks.status).toBe(200);
    const t24Body = (await t24Checks.json()) as ComponentListResponse<MigrationCheckListItem>;
    expect(t24Body.items.length).toBeGreaterThan(0);
    expect(t24Body.items[0]?.errors ?? 0).toBeGreaterThan(0);
    expect(t24Body.pageInfo.pageSize).toBe(20);
  });

  it("returns routine, definition, table and configuration detail with highlighted changes", async () => {
    const routineList = (await (
      await routinesRoute(
        post({ ...base, status: "different" }, "http://localhost/api/compare/routines"),
      )
    ).json()) as ComponentListResponse<RoutineListItem>;
    const firstRoutine = routineList.items[0];
    if (!firstRoutine) {
      throw new Error("Expected a different routine.");
    }
    const routineResponse = await routineDetailRoute(
      post({ ...base, name: firstRoutine.name }, "http://localhost/api/compare/routine-detail"),
    );
    expect(routineResponse.status).toBe(200);
    const routineDetail = (await routineResponse.json()) as RoutineDetailResponse;
    expect(routineDetail.status).toBe("different");
    expect(routineDetail.rows.some((row) => row.changed)).toBe(true);

    const definitionList = (await (
      await definitionsRoute(
        post({ ...base, status: "different" }, "http://localhost/api/compare/definitions"),
      )
    ).json()) as ComponentListResponse<DefinitionListItem>;
    const firstDefinition = definitionList.items[0];
    if (!firstDefinition) {
      throw new Error("Expected a different definition.");
    }
    const definitionResponse = await definitionDetailRoute(
      post(
        { ...base, kind: firstDefinition.kind, name: firstDefinition.name },
        "http://localhost/api/compare/definition-detail",
      ),
    );
    const definitionDetail = (await definitionResponse.json()) as RecordDetailResponse;
    expect(definitionDetail.fields.some((field) => field.kind !== "same")).toBe(true);

    const tableList = (await (
      await tablesRoute(
        post({ ...base, status: "different" }, "http://localhost/api/compare/tables"),
      )
    ).json()) as ComponentListResponse<TableListItem>;
    const firstTable = tableList.items[0];
    if (!firstTable) {
      throw new Error("Expected a different table.");
    }
    const tableResponse = await tableDetailRoute(
      post({ ...base, name: firstTable.name }, "http://localhost/api/compare/table-detail"),
    );
    const tableDetail = (await tableResponse.json()) as TableDetailResponse;
    expect(tableDetail.status).toBe("different");
    expect(tableDetail.rows.some((row) => row.changes.length > 0)).toBe(true);

    const configList = (await (
      await configRecordsRoute(
        post({ ...base, status: "different" }, "http://localhost/api/compare/config-records"),
      )
    ).json()) as ComponentListResponse;
    const firstConfig = configList.items[0];
    if (!firstConfig || !("id" in firstConfig)) {
      throw new Error("Expected a different configuration record.");
    }
    const configResponse = await configRecordDetailRoute(
      post({ ...base, id: firstConfig.id }, "http://localhost/api/compare/config-record-detail"),
    );
    const configDetail = (await configResponse.json()) as RecordDetailResponse;
    expect(
      configDetail.fields.some((field) =>
        field.positions.some((position) => position.kind !== "same"),
      ),
    ).toBe(true);

    const t24DetailResponse = await t24CheckDetailRoute(
      post(
        { ...base, name: "OFS.SOURCE.OUTBOUND" },
        "http://localhost/api/compare/t24-check-detail",
      ),
    );
    expect(t24DetailResponse.status).toBe(200);
    const t24Detail = (await t24DetailResponse.json()) as MigrationCheckDetailResponse;
    expect(t24Detail.componentType).toBe("OFS.SOURCE");
    expect(t24Detail.findings.some((finding) => finding.severity === "error")).toBe(true);
    expect(
      t24Detail.fields.some((field) =>
        field.positions.some((position) => position.kind !== "same"),
      ),
    ).toBe(true);

    const notFound = await routineDetailRoute(
      post({ ...base, name: "NOT.A.ROUTINE" }, "http://localhost/api/compare/routine-detail"),
    );
    expect(notFound.status).toBe(404);

    const t24NotFound = await t24CheckDetailRoute(
      post({ ...base, name: "NOT.A.RECORD" }, "http://localhost/api/compare/t24-check-detail"),
    );
    expect(t24NotFound.status).toBe(404);
  });

  it("exports selected and filtered results from the export route", async () => {
    const list = (await (
      await routinesRoute(
        post({ ...base, status: "extraction-failed" }, "http://localhost/api/compare/routines"),
      )
    ).json()) as ComponentListResponse<RoutineListItem>;
    const first = list.items[0];
    if (!first) {
      throw new Error("Expected a failed routine.");
    }

    const selected = await exportRoute(
      post(
        {
          ...base,
          component: "routines",
          status: "extraction-failed",
          scope: "selected",
          selectedKeys: [first.key],
        },
        "http://localhost/api/compare/export",
      ),
    );
    expect(selected.status).toBe(200);
    const selectedBody = (await selected.json()) as { columns: string[]; rows: string[][] };
    expect(selectedBody.columns[0]).toBe("Name");
    expect(selectedBody.rows).toHaveLength(1);
    expect(selectedBody.rows[0]?.[0]).toBe(first.name);
    expect(selectedBody.rows[0]?.[3]).toBe("Extraction failed");

    const filtered = await exportRoute(
      post(
        {
          ...base,
          component: "tables",
          status: "different",
          scope: "filtered",
        },
        "http://localhost/api/compare/export",
      ),
    );
    const filteredBody = (await filtered.json()) as { columns: string[]; rows: string[][] };
    expect(filteredBody.columns).toContain("Value structure differences");
    expect(filteredBody.rows.length).toBeGreaterThan(0);

    const t24Export = await exportRoute(
      post(
        { ...base, component: "t24-checks", status: "all", scope: "filtered" },
        "http://localhost/api/compare/export",
      ),
    );
    const t24Body = (await t24Export.json()) as { columns: string[]; rows: string[][] };
    expect(t24Body.columns).toContain("Findings");
    expect(t24Body.rows.length).toBeGreaterThan(0);
  });
});
