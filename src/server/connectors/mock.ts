import type { EnvironmentId } from "@/lib/types";
import { buildMockData, type MockData } from "./mock-data";
import type {
  ConfigRecord,
  ConfigRecordSummary,
  DefinitionRecord,
  DefinitionSummary,
  EnvironmentConnector,
  MigrationRecord,
  MigrationRecordSummary,
  PageRequest,
  PageResult,
  RoutineSource,
  RoutineSummary,
  TableStructure,
  TableSummary,
} from "./types";

function normalizePageRequest(request: PageRequest): { page: number; pageSize: number } {
  const page = Number.isFinite(request.page) ? Math.max(1, Math.trunc(request.page)) : 1;
  const pageSize = Number.isFinite(request.pageSize)
    ? Math.min(500, Math.max(1, Math.trunc(request.pageSize)))
    : 20;
  return { page, pageSize };
}

function paginate<T>(items: readonly T[], request: PageRequest): PageResult<T> {
  const { page, pageSize } = normalizePageRequest(request);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

/**
 * Seeded demo connector. Every environment gets invented routines, VERSION
 * and ENQUIRY definitions, table structures and configuration records.
 * Data is built for each connector instance, so no state is kept between
 * serverless requests.
 */
export class MockConnector implements EnvironmentConnector {
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;
  private data: MockData | null = null;

  constructor(environmentId: EnvironmentId, environmentLabel: string) {
    this.environmentId = environmentId;
    this.environmentLabel = environmentLabel;
  }

  private getData(): MockData {
    if (!this.data) {
      this.data = buildMockData(this.environmentId);
    }
    return this.data;
  }

  async testConnection(): Promise<void> {
    this.getData();
  }

  async listRoutines(request: PageRequest): Promise<PageResult<RoutineSummary>> {
    const summaries: RoutineSummary[] = [...this.getData().routines.values()].map((routine) => ({
      name: routine.name,
      module: routine.module,
      language: routine.language,
    }));
    return paginate(summaries, request);
  }

  async getRoutine(name: string): Promise<RoutineSource> {
    const data = this.getData();
    if (data.failures.routines.has(name)) {
      throw new Error("Simulated T24 read timeout while fetching the routine source.");
    }
    const routine = data.routines.get(name);
    if (!routine) {
      throw new Error(`Routine "${name}" was not found in ${this.environmentLabel}.`);
    }
    return routine;
  }

  async listVersions(request: PageRequest): Promise<PageResult<DefinitionSummary>> {
    const summaries: DefinitionSummary[] = [...this.getData().versions.values()].map((version) => ({
      kind: "VERSION",
      name: version.name,
      module: version.module,
    }));
    return paginate(summaries, request);
  }

  async getVersion(name: string): Promise<DefinitionRecord> {
    const data = this.getData();
    if (data.failures.versions.has(name)) {
      throw new Error("Simulated T24 read timeout while fetching the VERSION definition.");
    }
    const version = data.versions.get(name);
    if (!version) {
      throw new Error(`VERSION "${name}" was not found in ${this.environmentLabel}.`);
    }
    return version;
  }

  async listEnquiries(request: PageRequest): Promise<PageResult<DefinitionSummary>> {
    const summaries: DefinitionSummary[] = [...this.getData().enquiries.values()].map(
      (enquiry) => ({
        kind: "ENQUIRY",
        name: enquiry.name,
        module: enquiry.module,
      }),
    );
    return paginate(summaries, request);
  }

  async getEnquiry(name: string): Promise<DefinitionRecord> {
    const data = this.getData();
    if (data.failures.enquiries.has(name)) {
      throw new Error("Simulated T24 read timeout while fetching the ENQUIRY definition.");
    }
    const enquiry = data.enquiries.get(name);
    if (!enquiry) {
      throw new Error(`ENQUIRY "${name}" was not found in ${this.environmentLabel}.`);
    }
    return enquiry;
  }

  async listTables(request: PageRequest): Promise<PageResult<TableSummary>> {
    const summaries: TableSummary[] = [...this.getData().tables.values()].map((table) => ({
      name: table.name,
      module: table.module,
    }));
    return paginate(summaries, request);
  }

  async getTableStructure(name: string): Promise<TableStructure> {
    const data = this.getData();
    if (data.failures.tables.has(name)) {
      throw new Error("Simulated T24 read timeout while fetching the table structure.");
    }
    const table = data.tables.get(name);
    if (!table) {
      throw new Error(`Table "${name}" was not found in ${this.environmentLabel}.`);
    }
    return table;
  }

  async listConfigRecords(request: PageRequest): Promise<PageResult<ConfigRecordSummary>> {
    const summaries: ConfigRecordSummary[] = [...this.getData().configRecords.values()].map(
      (record) => ({ id: record.id, module: record.module }),
    );
    return paginate(summaries, request);
  }

  async getConfigRecord(id: string): Promise<ConfigRecord> {
    const data = this.getData();
    if (data.failures.configRecords.has(id)) {
      throw new Error("Simulated T24 read timeout while fetching the configuration record.");
    }
    const record = data.configRecords.get(id);
    if (!record) {
      throw new Error(`Configuration record "${id}" was not found in ${this.environmentLabel}.`);
    }
    return record;
  }

  async listMigrationRecords(request: PageRequest): Promise<PageResult<MigrationRecordSummary>> {
    const summaries: MigrationRecordSummary[] = [...this.getData().migrationRecords.values()].map(
      (record) => ({
        id: record.id,
        recordType: record.recordType,
        category: record.category,
        module: record.module,
      }),
    );
    return paginate(summaries, request);
  }

  async getMigrationRecord(id: string): Promise<MigrationRecord> {
    const data = this.getData();
    if (data.failures.migrationRecords.has(id)) {
      throw new Error("Simulated T24 read timeout while fetching the migration record.");
    }
    const record = data.migrationRecords.get(id);
    if (!record) {
      throw new Error(`Migration record "${id}" was not found in ${this.environmentLabel}.`);
    }
    return record;
  }
}
