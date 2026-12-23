export type SortDirection = "asc" | "desc";

export type ModuleName =
  | "Customer"
  | "Account"
  | "Arrangement Architecture"
  | "Lending"
  | "Funds Transfer"
  | "Standing Orders"
  | "Close of Business"
  | "Other";

export type EnvironmentId = "development" | "sit" | "uat";

export interface EnvironmentOption {
  id: EnvironmentId;
  label: string;
  demo: boolean;
}

export type ComparisonStatus =
  "matching" | "different" | "only-source" | "only-target" | "extraction-failed";

export type StatusFilter = "all" | ComparisonStatus;

export interface CompareSummary {
  matching: number;
  different: number;
  onlySource: number;
  onlyTarget: number;
  failed: number;
}

export type ComponentType = "routines" | "definitions" | "tables" | "config-records" | "t24-checks";

export type CheckCategory =
  | "Environment parameters"
  | "Code packaging"
  | "Local fields & metadata"
  | "Batch & services"
  | "Reference & security data";

export type CheckSeverity = "info" | "warning" | "error";

export interface CheckFinding {
  severity: CheckSeverity;
  message: string;
}

export type RoutineLanguage = "InfoBasic" | "Java";

export type DefinitionKind = "VERSION" | "ENQUIRY";

export type DiffKind = "same" | "different" | "only-source" | "only-target";

export interface PaginationInfo {
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
  from: number;
  to: number;
}

export interface MultiValuePositionDiff {
  /** 1-based multi-value position. */
  multiValue: number;
  /** 1-based sub-value position. */
  subValue: number;
  source: string | null;
  target: string | null;
  kind: DiffKind;
}

export interface MultiValueFieldDiff {
  field: string;
  kind: DiffKind;
  positions: MultiValuePositionDiff[];
}

export interface RoutineDiffRow {
  sourceLine: number | null;
  sourceText: string | null;
  targetLine: number | null;
  targetText: string | null;
  changed: boolean;
}

export interface TableFieldView {
  name: string;
  type: string;
  length: number;
  valueStructure: "single" | "multi" | "sub";
}

export type TableFieldChange =
  "missing-in-source" | "missing-in-target" | "type" | "length" | "value-structure";

export interface TableFieldDiffRow {
  name: string;
  source: TableFieldView | null;
  target: TableFieldView | null;
  changes: TableFieldChange[];
}

export interface RoutineListItem {
  key: string;
  name: string;
  module: ModuleName;
  status: ComparisonStatus;
  language: RoutineLanguage;
  changedLines: number;
  error: string | null;
}

export interface DefinitionListItem {
  key: string;
  kind: DefinitionKind;
  name: string;
  module: ModuleName;
  status: ComparisonStatus;
  changedFields: number;
  error: string | null;
}

export interface TableListItem {
  key: string;
  name: string;
  module: ModuleName;
  status: ComparisonStatus;
  fieldDifferences: number;
  typeDifferences: number;
  structureDifferences: number;
  error: string | null;
}

export interface ConfigRecordListItem {
  key: string;
  id: string;
  module: ModuleName;
  status: ComparisonStatus;
  changedPositions: number;
  error: string | null;
}

export interface MigrationCheckListItem {
  key: string;
  name: string;
  componentType: string;
  category: CheckCategory;
  module: ModuleName;
  status: ComparisonStatus;
  errors: number;
  warnings: number;
  infos: number;
  findings: CheckFinding[];
  error: string | null;
}

export type ComponentListItem =
  | RoutineListItem
  | DefinitionListItem
  | TableListItem
  | ConfigRecordListItem
  | MigrationCheckListItem;

export interface ComponentListRequest {
  source: EnvironmentId;
  target: EnvironmentId;
  query?: string;
  status?: StatusFilter;
  module?: ModuleName | "all";
  sort?: string;
  direction?: SortDirection;
  page?: number;
  dismissed?: string[];
}

export interface ComponentListResponse<T extends ComponentListItem = ComponentListItem> {
  items: T[];
  pageInfo: PaginationInfo;
  totalFiltered: number;
  summary: CompareSummary;
  /** Keys of every item that matches the current search, filter and dismissal. */
  filteredKeys: string[];
}

export interface CompareRequest {
  source: EnvironmentId;
  target: EnvironmentId;
}

export type ProgressStep =
  | "connecting"
  | "extracting-routines"
  | "extracting-definitions"
  | "extracting-tables"
  | "extracting-config-records"
  | "extracting-t24-checks"
  | "comparing";

export type CompareStreamEvent =
  | { type: "progress"; step: ProgressStep }
  | { type: "result"; summary: CompareSummary }
  | { type: "error"; message: string }
  | { type: "done" };

export interface RoutineDetailRequest {
  source: EnvironmentId;
  target: EnvironmentId;
  name: string;
}

export interface RoutineDetailResponse {
  key: string;
  name: string;
  module: ModuleName;
  status: ComparisonStatus;
  language: RoutineLanguage;
  error: string | null;
  rows: RoutineDiffRow[];
}

export interface DefinitionDetailRequest {
  source: EnvironmentId;
  target: EnvironmentId;
  kind: DefinitionKind;
  name: string;
}

export interface ConfigRecordDetailRequest {
  source: EnvironmentId;
  target: EnvironmentId;
  id: string;
}

export interface RecordDetailResponse {
  key: string;
  name: string;
  module: ModuleName;
  status: ComparisonStatus;
  error: string | null;
  fields: MultiValueFieldDiff[];
}

export interface MigrationCheckDetailRequest {
  source: EnvironmentId;
  target: EnvironmentId;
  name: string;
}

export interface MigrationCheckDetailResponse {
  key: string;
  name: string;
  componentType: string;
  category: CheckCategory;
  module: ModuleName;
  status: ComparisonStatus;
  error: string | null;
  fields: MultiValueFieldDiff[];
  findings: CheckFinding[];
}

export interface TableDetailRequest {
  source: EnvironmentId;
  target: EnvironmentId;
  name: string;
}

export interface TableDetailResponse {
  key: string;
  name: string;
  module: ModuleName;
  status: ComparisonStatus;
  error: string | null;
  rows: TableFieldDiffRow[];
}

export type PaginationItem = number | "ellipsis";

export type ExportScope = "filtered" | "selected";

export interface ExportRequest extends ComponentListRequest {
  component: ComponentType;
  scope: ExportScope;
  selectedKeys?: string[];
}

export interface ExportResponse {
  columns: string[];
  rows: string[][];
}

export type ExportFormat = "csv" | "xlsx";

export interface ExportFilenameInput {
  source: string;
  target: string;
  component: ComponentType;
  format: ExportFormat;
  scope: ExportScope;
  count?: number;
}
