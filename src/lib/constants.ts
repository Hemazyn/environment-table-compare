import type {
  ComparisonStatus,
  ComponentType,
  ModuleName,
  ProgressStep,
  StatusFilter,
} from "@/lib/types";

export const MODULE_NAMES: readonly ModuleName[] = [
  "Customer",
  "Account",
  "Arrangement Architecture",
  "Lending",
  "Funds Transfer",
  "Standing Orders",
  "Close of Business",
  "Other",
];

export const COMPONENT_TYPES: readonly ComponentType[] = [
  "routines",
  "definitions",
  "tables",
  "config-records",
  "t24-checks",
];

export const COMPONENT_LABELS: Record<ComponentType, string> = {
  routines: "Routines",
  definitions: "VERSION and ENQUIRY definitions",
  tables: "Table structures",
  "config-records": "Configuration records",
  "t24-checks": "T24 migration checks",
};

export const COMPONENT_SHORT_LABELS: Record<ComponentType, string> = {
  routines: "Routines",
  definitions: "Definitions",
  tables: "Tables",
  "config-records": "Config records",
  "t24-checks": "T24 checks",
};

export const COMPONENT_EXPORT_SHEETS: Record<ComponentType, string> = {
  routines: "Routines",
  definitions: "Definitions",
  tables: "Tables",
  "config-records": "Config records",
  "t24-checks": "T24 checks",
};

export const CHECK_CATEGORY_NAMES = [
  "Environment parameters",
  "Code packaging",
  "Local fields & metadata",
  "Batch & services",
  "Reference & security data",
] as const;

export const STATUSES: readonly ComparisonStatus[] = [
  "matching",
  "different",
  "only-source",
  "only-target",
  "extraction-failed",
];

export const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "All statuses",
  matching: "Matching",
  different: "Different",
  "only-source": "Only in source",
  "only-target": "Only in target",
  "extraction-failed": "Extraction failed",
};

export const PROGRESS_STEPS: readonly ProgressStep[] = [
  "connecting",
  "extracting-routines",
  "extracting-definitions",
  "extracting-tables",
  "extracting-config-records",
  "extracting-t24-checks",
  "comparing",
];

export const PROGRESS_STEP_LABELS: Record<ProgressStep, string> = {
  connecting: "Connecting to environments",
  "extracting-routines": "Extracting routines",
  "extracting-definitions": "Extracting VERSION and ENQUIRY definitions",
  "extracting-tables": "Extracting table structures",
  "extracting-config-records": "Extracting configuration records",
  "extracting-t24-checks": "Extracting T24 migration records",
  comparing: "Comparing results",
};
