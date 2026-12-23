import type {
  CheckCategory,
  DefinitionKind,
  EnvironmentId,
  ModuleName,
  RoutineLanguage,
} from "@/lib/types";

export interface PageRequest {
  page: number;
  pageSize: number;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RoutineSummary {
  name: string;
  module: ModuleName;
  language: RoutineLanguage;
}

export interface RoutineSource extends RoutineSummary {
  source: string;
}

export interface DefinitionSummary {
  kind: DefinitionKind;
  name: string;
  module: ModuleName;
}

export interface DefinitionRecord extends DefinitionSummary {
  /**
   * Field values use multi-value and sub-value positions:
   * fields[field][multiValueIndex][subValueIndex].
   */
  fields: Record<string, string[][]>;
}

export interface TableSummary {
  name: string;
  module: ModuleName;
}

export interface TableField {
  name: string;
  type: string;
  length: number;
  valueStructure: "single" | "multi" | "sub";
}

export interface TableStructure {
  name: string;
  module: ModuleName;
  fields: TableField[];
}

export interface ConfigRecordSummary {
  id: string;
  module: ModuleName;
}

export interface ConfigRecord extends ConfigRecordSummary {
  /** Multi-value and sub-value positions: fields[field][mvIndex][svIndex]. */
  fields: Record<string, string[][]>;
}

export interface MigrationRecordSummary {
  id: string;
  recordType: string;
  category: CheckCategory;
  module: ModuleName;
}

export interface MigrationRecord extends MigrationRecordSummary {
  /** Multi-value and sub-value positions: fields[field][mvIndex][svIndex]. */
  fields: Record<string, string[][]>;
}

/**
 * Read-only access to one T24 environment. The interface never exposes a
 * method for customer, account, balance or transaction records. A real
 * connector must implement these methods without adding write operations.
 */
export interface EnvironmentConnector {
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;

  testConnection(): Promise<void>;

  listRoutines(request: PageRequest): Promise<PageResult<RoutineSummary>>;
  getRoutine(name: string): Promise<RoutineSource>;

  listVersions(request: PageRequest): Promise<PageResult<DefinitionSummary>>;
  getVersion(name: string): Promise<DefinitionRecord>;

  listEnquiries(request: PageRequest): Promise<PageResult<DefinitionSummary>>;
  getEnquiry(name: string): Promise<DefinitionRecord>;

  listTables(request: PageRequest): Promise<PageResult<TableSummary>>;
  getTableStructure(name: string): Promise<TableStructure>;

  listConfigRecords(request: PageRequest): Promise<PageResult<ConfigRecordSummary>>;
  getConfigRecord(id: string): Promise<ConfigRecord>;

  listMigrationRecords(request: PageRequest): Promise<PageResult<MigrationRecordSummary>>;
  getMigrationRecord(id: string): Promise<MigrationRecord>;
}
