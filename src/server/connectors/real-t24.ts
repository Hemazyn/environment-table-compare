import type { EnvironmentId } from "@/lib/types";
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

export interface RealConnectorSettings {
  environmentId: EnvironmentId;
  environmentLabel: string;
  baseUrl: string;
  username: string;
  password: string;
}

/**
 * Documented stub for a real Temenos Transact (T24) connector.
 *
 * A real integration must be read-only and must implement:
 * - testConnection: open a read-only session to the T24/Temenos Transact
 *   service for this environment. The access method (TAFJ, Temenos Service,
 *   or a read-only export API) is not chosen here. The project owner must
 *   decide it and document it.
 * - listRoutines / getRoutine: list InfoBasic and Java extension sources and
 *   fetch one routine source. Do not return compiled or write operations.
 * - listVersions / getVersion, listEnquiries / getEnquiry: list and fetch
 *   VERSION and ENQUIRY records with their fields, including every
 *   multi-value and sub-value position.
 * - listTables / getTableStructure: list table definitions and fetch fields,
 *   field types, lengths and value structure. Never read table data.
 * - listConfigRecords / getConfigRecord: list and fetch configuration
 *   records only. Never read customer, account, balance or transaction records.
 * - listMigrationRecords / getMigrationRecord: list and fetch the T24
 *   migration records used by the checks: LOCAL.TABLE, LOCAL.REF.TABLE,
 *   STANDARD.SELECTION, EB.API, PGM.FILE, FILE.CONTROL, VERSION.CONTROL,
 *   COMPANY, INTERCO.PARAMETER, TSA.SERVICE, TSA.WORKLOAD.PROFILE, BATCH,
 *   OFS.SOURCE, IRIS metadata, reference data and user/security profiles.
 *   Return metadata only. Never return passwords, API keys or certificates.
 *
 * Connection settings come from server environment variables only. They must
 * never be returned to the browser or logged.
 */
export class RealT24Connector implements EnvironmentConnector {
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;
  private readonly settings: RealConnectorSettings;

  constructor(settings: RealConnectorSettings) {
    this.environmentId = settings.environmentId;
    this.environmentLabel = settings.environmentLabel;
    this.settings = settings;
  }

  private notImplemented(operation: string): never {
    throw new Error(
      `The real T24 connector is not implemented. ${operation} needs a read-only Temenos Transact integration for ${this.environmentLabel}. Check the server connection settings and the connector documentation.`,
    );
  }

  async testConnection(): Promise<void> {
    this.notImplemented("testConnection");
  }

  async listRoutines(_request: PageRequest): Promise<PageResult<RoutineSummary>> {
    void _request;
    this.notImplemented("listRoutines");
  }

  async getRoutine(_name: string): Promise<RoutineSource> {
    void _name;
    this.notImplemented("getRoutine");
  }

  async listVersions(_request: PageRequest): Promise<PageResult<DefinitionSummary>> {
    void _request;
    this.notImplemented("listVersions");
  }

  async getVersion(_name: string): Promise<DefinitionRecord> {
    void _name;
    this.notImplemented("getVersion");
  }

  async listEnquiries(_request: PageRequest): Promise<PageResult<DefinitionSummary>> {
    void _request;
    this.notImplemented("listEnquiries");
  }

  async getEnquiry(_name: string): Promise<DefinitionRecord> {
    void _name;
    this.notImplemented("getEnquiry");
  }

  async listTables(_request: PageRequest): Promise<PageResult<TableSummary>> {
    void _request;
    this.notImplemented("listTables");
  }

  async getTableStructure(_name: string): Promise<TableStructure> {
    void _name;
    this.notImplemented("getTableStructure");
  }

  async listConfigRecords(_request: PageRequest): Promise<PageResult<ConfigRecordSummary>> {
    void _request;
    this.notImplemented("listConfigRecords");
  }

  async getConfigRecord(_id: string): Promise<ConfigRecord> {
    void _id;
    this.notImplemented("getConfigRecord");
  }

  async listMigrationRecords(_request: PageRequest): Promise<PageResult<MigrationRecordSummary>> {
    void _request;
    this.notImplemented("listMigrationRecords");
  }

  async getMigrationRecord(_id: string): Promise<MigrationRecord> {
    void _id;
    this.notImplemented("getMigrationRecord");
  }
}
