import { PAGE_SIZE, getPageInfo, getPageSlice } from "@/lib/pagination";
import { STATUS_LABELS } from "@/lib/constants";
import type {
  CompareSummary,
  ComponentListItem,
  ComponentListResponse,
  ComponentType,
  ExportResponse,
  ExportScope,
  ModuleName,
  StatusFilter,
  SortDirection,
} from "@/lib/types";
import { createConnector } from "@/server/config";
import type { EnvironmentId } from "@/lib/types";
import { buildReport, type ComparisonReport } from "./engine";

const SUMMARY_KEY: Record<ComponentListItem["status"], keyof CompareSummary> = {
  matching: "matching",
  different: "different",
  "only-source": "onlySource",
  "only-target": "onlyTarget",
  "extraction-failed": "failed",
};

export interface ListOptions {
  source: EnvironmentId;
  target: EnvironmentId;
  query: string;
  status: StatusFilter;
  module: ModuleName | "all";
  sort: string;
  direction: SortDirection;
  page: number;
  dismissed: ReadonlySet<string>;
}

export async function buildReportForEnvironments(
  source: EnvironmentId,
  target: EnvironmentId,
): Promise<ComparisonReport> {
  const sourceConnector = createConnector(source);
  const targetConnector = createConnector(target);
  await Promise.all([sourceConnector.testConnection(), targetConnector.testConnection()]);
  return buildReport(sourceConnector, targetConnector);
}

export function summariseReport(
  report: ComparisonReport,
  dismissed: ReadonlySet<string>,
): CompareSummary {
  const summary: CompareSummary = {
    matching: 0,
    different: 0,
    onlySource: 0,
    onlyTarget: 0,
    failed: 0,
  };
  const all = [
    ...report.routines,
    ...report.definitions,
    ...report.tables,
    ...report.configRecords,
    ...report.migrationChecks,
  ];
  for (const item of all) {
    if (dismissed.has(item.key)) {
      continue;
    }
    summary[SUMMARY_KEY[item.status]] += 1;
  }
  return summary;
}

export function getComponentItems(
  report: ComparisonReport,
  type: ComponentType,
): ComponentListItem[] {
  switch (type) {
    case "routines":
      return report.routines;
    case "definitions":
      return report.definitions;
    case "tables":
      return report.tables;
    case "config-records":
      return report.configRecords;
    case "t24-checks":
      return report.migrationChecks;
  }
}

function getItemName(item: ComponentListItem): string {
  if ("id" in item) {
    return item.id;
  }
  return item.name;
}

function getSearchText(item: ComponentListItem): string {
  const base = [getItemName(item), item.module, STATUS_LABELS[item.status], item.error ?? ""];
  if ("language" in item) {
    base.push(item.language, String(item.changedLines));
  } else if ("kind" in item) {
    base.push(item.kind, String(item.changedFields));
  } else if ("fieldDifferences" in item) {
    base.push(
      String(item.fieldDifferences),
      String(item.typeDifferences),
      String(item.structureDifferences),
    );
  } else if ("changedPositions" in item) {
    base.push(String(item.changedPositions));
  } else if ("componentType" in item) {
    base.push(
      item.componentType,
      item.category,
      String(item.errors),
      String(item.warnings),
      String(item.infos),
      ...item.findings.map((finding) => finding.message),
    );
  }
  return base.join(" ").toLocaleLowerCase();
}

function getSortValue(type: ComponentType, item: ComponentListItem, sort: string): string | number {
  if (sort === "status") {
    return item.status;
  }
  if (sort === "module") {
    return item.module;
  }
  if (sort === "name") {
    return getItemName(item);
  }
  if (type === "routines" && "language" in item && sort === "language") {
    return item.language;
  }
  if (type === "routines" && "changedLines" in item && sort === "changedLines") {
    return item.changedLines;
  }
  if (type === "definitions" && "kind" in item && sort === "kind") {
    return item.kind;
  }
  if (type === "definitions" && "changedFields" in item && sort === "changedFields") {
    return item.changedFields;
  }
  if (type === "tables" && "fieldDifferences" in item && sort === "fieldDifferences") {
    return item.fieldDifferences;
  }
  if (type === "tables" && "typeDifferences" in item && sort === "typeDifferences") {
    return item.typeDifferences;
  }
  if (type === "tables" && "structureDifferences" in item && sort === "structureDifferences") {
    return item.structureDifferences;
  }
  if (type === "config-records" && "changedPositions" in item && sort === "changedPositions") {
    return item.changedPositions;
  }
  if (type === "t24-checks" && "componentType" in item) {
    if (sort === "componentType") {
      return item.componentType;
    }
    if (sort === "category") {
      return item.category;
    }
    if (sort === "errors") {
      return item.errors;
    }
    if (sort === "warnings") {
      return item.warnings;
    }
    if (sort === "infos") {
      return item.infos;
    }
  }
  return getItemName(item);
}

function sortComponentItems(
  type: ComponentType,
  items: readonly ComponentListItem[],
  sort: string,
  direction: SortDirection,
): ComponentListItem[] {
  const sorted = items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const a = getSortValue(type, left.item, sort);
      const b = getSortValue(type, right.item, sort);
      let result: number;
      if (typeof a === "number" && typeof b === "number") {
        result = a - b;
      } else {
        result = String(a).localeCompare(String(b), undefined, {
          numeric: true,
          sensitivity: "base",
        });
      }
      if (result === 0) {
        const byName = getItemName(left.item).localeCompare(getItemName(right.item), undefined, {
          numeric: true,
          sensitivity: "base",
        });
        if (byName !== 0) {
          result = byName;
        } else {
          return left.index - right.index;
        }
      }
      return direction === "asc" ? result : -result;
    });
  return sorted.map(({ item }) => item);
}

function filterComponentItems(
  items: readonly ComponentListItem[],
  options: ListOptions,
): ComponentListItem[] {
  const query = options.query.trim().toLocaleLowerCase();
  return items.filter((item) => {
    if (options.dismissed.has(item.key)) {
      return false;
    }
    if (options.status !== "all" && item.status !== options.status) {
      return false;
    }
    if (options.module !== "all" && item.module !== options.module) {
      return false;
    }
    if (query !== "" && !getSearchText(item).includes(query)) {
      return false;
    }
    return true;
  });
}

export async function listComponents(
  type: ComponentType,
  options: ListOptions,
): Promise<ComponentListResponse> {
  const report = await buildReportForEnvironments(options.source, options.target);
  const summary = summariseReport(report, options.dismissed);
  const items = getComponentItems(report, type);
  const filtered = filterComponentItems(items, options);
  const sorted = sortComponentItems(type, filtered, options.sort, options.direction);
  const pageInfo = getPageInfo(sorted.length, options.page, PAGE_SIZE);
  const pageItems = getPageSlice(sorted, pageInfo.page, PAGE_SIZE);

  return {
    items: pageItems,
    pageInfo,
    totalFiltered: sorted.length,
    summary,
    filteredKeys: sorted.map((item) => item.key),
  };
}

const EXPORT_COLUMNS: Record<ComponentType, string[]> = {
  routines: ["Name", "Language", "Module", "Status", "Changed lines", "Error"],
  definitions: ["Kind", "Name", "Module", "Status", "Changed fields", "Error"],
  tables: [
    "Name",
    "Module",
    "Status",
    "Field differences",
    "Type differences",
    "Value structure differences",
    "Error",
  ],
  "config-records": ["@ID", "Module", "Status", "Changed positions", "Error"],
  "t24-checks": [
    "Record",
    "Component",
    "Category",
    "Module",
    "Status",
    "Errors",
    "Warnings",
    "Findings",
    "Error",
  ],
};

function toExportRow(type: ComponentType, item: ComponentListItem): string[] {
  const status = STATUS_LABELS[item.status];
  if (type === "routines" && "language" in item) {
    return [
      item.name,
      item.language,
      item.module,
      status,
      String(item.changedLines),
      item.error ?? "",
    ];
  }
  if (type === "definitions" && "kind" in item) {
    return [
      item.kind,
      item.name,
      item.module,
      status,
      String(item.changedFields),
      item.error ?? "",
    ];
  }
  if (type === "tables" && "fieldDifferences" in item) {
    return [
      item.name,
      item.module,
      status,
      String(item.fieldDifferences),
      String(item.typeDifferences),
      String(item.structureDifferences),
      item.error ?? "",
    ];
  }
  if (type === "config-records" && "changedPositions" in item) {
    return [item.id, item.module, status, String(item.changedPositions), item.error ?? ""];
  }
  if (type === "t24-checks" && "componentType" in item) {
    return [
      item.name,
      item.componentType,
      item.category,
      item.module,
      status,
      String(item.errors),
      String(item.warnings),
      item.findings.map((finding) => `[${finding.severity}] ${finding.message}`).join("; ") ||
        "No checklist findings",
      item.error ?? "",
    ];
  }
  return [getItemName(item), item.module, status];
}

export async function buildExport(
  type: ComponentType,
  options: ListOptions,
  scope: ExportScope,
  selectedKeys: ReadonlySet<string>,
): Promise<ExportResponse> {
  const report = await buildReportForEnvironments(options.source, options.target);
  const items = getComponentItems(report, type);
  const selectedItems =
    scope === "selected"
      ? items.filter((item) => selectedKeys.has(item.key) && !options.dismissed.has(item.key))
      : filterComponentItems(items, options);
  const sorted = sortComponentItems(type, selectedItems, options.sort, options.direction);
  return {
    columns: EXPORT_COLUMNS[type],
    rows: sorted.map((item) => toExportRow(type, item)),
  };
}
