/** @jest-environment node */

import { MockConnector } from "@/server/connectors/mock";
import { RealT24Connector } from "@/server/connectors/real-t24";
import { createConnector, getEnvironmentOptions } from "@/server/config";
import type { PageRequest } from "@/server/connectors/types";

async function collect<T>(
  list: (request: PageRequest) => Promise<{ items: T[]; total: number }>,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  for (;;) {
    const result = await list({ page, pageSize: 100 });
    items.push(...result.items);
    if (result.items.length === 0 || items.length >= result.total) {
      break;
    }
    page += 1;
  }
  return items;
}

describe("MockConnector", () => {
  it("lists at least 500 routines and 100 tables per environment in pages", async () => {
    for (const env of ["development", "sit", "uat"] as const) {
      const connector = new MockConnector(env, env);
      await expect(connector.testConnection()).resolves.toBeUndefined();

      const routines = await collect((request) => connector.listRoutines(request));
      expect(routines.length).toBeGreaterThanOrEqual(500);
      expect(new Set(routines.map((routine) => routine.name)).size).toBe(routines.length);

      const tables = await collect((request) => connector.listTables(request));
      expect(tables.length).toBeGreaterThanOrEqual(100);
      expect(new Set(tables.map((table) => table.name)).size).toBe(tables.length);

      const definitions = [
        ...(await collect((request) => connector.listVersions(request))),
        ...(await collect((request) => connector.listEnquiries(request))),
      ];
      expect(definitions.length).toBeGreaterThan(50);
      expect(new Set(definitions.map((item) => `${item.kind}:${item.name}`)).size).toBe(
        definitions.length,
      );

      const configRecords = await collect((request) => connector.listConfigRecords(request));
      expect(configRecords.length).toBeGreaterThan(50);

      const migrationRecords = await collect((request) => connector.listMigrationRecords(request));
      expect(migrationRecords.length).toBeGreaterThan(50);
      expect(new Set(migrationRecords.map((record) => record.id)).size).toBe(
        migrationRecords.length,
      );
    }
  });

  it("returns migration records with multi-value fields and no real credentials", async () => {
    const connector = new MockConnector("development", "Development");
    const records = await collect((request) => connector.listMigrationRecords(request));
    const outbound = await connector.getMigrationRecord("OFS.SOURCE.OUTBOUND");
    expect(outbound.recordType).toBe("OFS.SOURCE");
    expect(outbound.category).toBe("Environment parameters");
    expect((outbound.fields["RESPONSE.MAPPING"] ?? []).length).toBeGreaterThan(1);
    expect((outbound.fields["RESPONSE.MAPPING"] ?? [])[1]?.length).toBeGreaterThan(1);
    expect(outbound.fields["ENDPOINT.URL"]?.[0]?.[0]).toContain("dev.");
    expect(records.some((record) => record.recordType === "TSA.SERVICE")).toBe(true);
    expect(JSON.stringify(outbound.fields)).not.toMatch(/password|secret/i);
  });

  it("paginates by page size and returns stable seeded data", async () => {
    const first = new MockConnector("development", "Development");
    const second = new MockConnector("development", "Development");

    const pageOne = await first.listRoutines({ page: 1, pageSize: 20 });
    const pageTwo = await first.listRoutines({ page: 2, pageSize: 20 });
    const again = await second.listRoutines({ page: 1, pageSize: 20 });

    expect(pageOne.items).toHaveLength(20);
    expect(pageOne.total).toBeGreaterThanOrEqual(500);
    expect(pageTwo.items[0]?.name).not.toBe(pageOne.items[0]?.name);
    expect(pageOne.items).toEqual(again.items);

    const routine = await first.getRoutine(pageOne.items[0]?.name ?? "");
    expect(routine.source.length).toBeGreaterThan(0);
    expect(["InfoBasic", "Java"]).toContain(routine.language);
  });

  it("returns multi-value and sub-value configuration field positions", async () => {
    const connector = new MockConnector("development", "Development");
    const records = await collect((request) => connector.listConfigRecords(request));
    const record = await connector.getConfigRecord(records[0]?.id ?? "");

    expect(Array.isArray(record.fields.PARAMETERS)).toBe(true);
    expect((record.fields.PARAMETERS ?? []).length).toBeGreaterThan(1);
    expect((record.fields["ALLOWED.PRODUCTS"] ?? [])[0]?.length).toBeGreaterThan(1);
  });

  it("simulates deliberate extraction failures for some items", async () => {
    const connector = new MockConnector("sit", "System Integration Testing (SIT)");
    const routines = await collect((request) => connector.listRoutines(request));
    let failures = 0;
    for (const routine of routines) {
      try {
        await connector.getRoutine(routine.name);
      } catch {
        failures += 1;
      }
    }
    expect(failures).toBeGreaterThan(0);
  });

  it("declares a documented real connector stub and environment choices", () => {
    const stub = new RealT24Connector({
      environmentId: "development",
      environmentLabel: "Development",
      baseUrl: "https://example.test",
      username: "user",
      password: "secret",
    });
    return expect(stub.testConnection())
      .rejects.toThrow(/not implemented/i)
      .then(async () => {
        await expect(stub.listRoutines({ page: 1, pageSize: 20 })).rejects.toThrow(
          /not implemented/i,
        );
        await expect(stub.listMigrationRecords({ page: 1, pageSize: 20 })).rejects.toThrow(
          /not implemented/i,
        );
        const options = getEnvironmentOptions();
        expect(options.map((option) => option.id)).toEqual(["development", "sit", "uat"]);
        expect(options.every((option) => option.demo)).toBe(true);
        expect(JSON.stringify(options)).not.toMatch(/password|secret|baseUrl/i);
        expect(createConnector("development")).toBeInstanceOf(MockConnector);
      });
  });
});
