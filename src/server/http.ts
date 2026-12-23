import { COMPONENT_TYPES, MODULE_NAMES, STATUSES } from "@/lib/constants";
import type {
  ComponentType,
  DefinitionKind,
  EnvironmentId,
  ExportScope,
  ModuleName,
  SortDirection,
  StatusFilter,
} from "@/lib/types";
import { isEnvironmentId } from "@/server/config";
import type { ListOptions } from "@/server/compare/report";

export function jsonError(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

type BodyRecord = Record<string, unknown>;

function asRecord(value: unknown): BodyRecord | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as BodyRecord;
}

export type SourceTargetResult =
  { ok: true; source: EnvironmentId; target: EnvironmentId } | { ok: false; error: string };

export function parseSourceTarget(body: unknown): SourceTargetResult {
  const record = asRecord(body);
  if (!record) {
    return { ok: false, error: "The request body must be a JSON object." };
  }
  if (!isEnvironmentId(record.source)) {
    return { ok: false, error: "Choose a valid source environment." };
  }
  if (!isEnvironmentId(record.target)) {
    return { ok: false, error: "Choose a valid target environment." };
  }
  if (record.source === record.target) {
    return { ok: false, error: "Source and target environments must differ." };
  }
  return { ok: true, source: record.source, target: record.target };
}

function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is string => typeof item === "string" && item.length > 0)
    .slice(0, 5000);
}

function parseListOptions(
  record: BodyRecord,
  source: EnvironmentId,
  target: EnvironmentId,
): ListOptions {
  const query = typeof record.query === "string" ? record.query.slice(0, 200) : "";
  const rawStatus = typeof record.status === "string" ? record.status : "all";
  const status: StatusFilter = (STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as StatusFilter)
    : "all";
  const rawModule = typeof record.module === "string" ? record.module : "all";
  const selectedModule: ModuleName | "all" = (MODULE_NAMES as readonly string[]).includes(rawModule)
    ? (rawModule as ModuleName)
    : "all";
  const sort = typeof record.sort === "string" ? record.sort.slice(0, 40) : "name";
  const direction: SortDirection = record.direction === "desc" ? "desc" : "asc";
  const rawPage = typeof record.page === "number" ? record.page : Number(record.page);
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.trunc(rawPage)) : 1;
  const dismissed = new Set(parseStringArray(record.dismissed));
  return {
    source,
    target,
    query,
    status,
    module: selectedModule,
    sort,
    direction,
    page,
    dismissed,
  };
}

export type ListRequestResult = { ok: true; value: ListOptions } | { ok: false; error: string };

export function parseListRequest(body: unknown): ListRequestResult {
  const record = asRecord(body);
  if (!record) {
    return { ok: false, error: "The request body must be a JSON object." };
  }
  const base = parseSourceTarget(record);
  if (!base.ok) {
    return base;
  }
  return { ok: true, value: parseListOptions(record, base.source, base.target) };
}

export type ExportRequestResult =
  | {
      ok: true;
      type: ComponentType;
      scope: ExportScope;
      selectedKeys: Set<string>;
      options: ListOptions;
    }
  | { ok: false; error: string };

export function parseExportRequest(body: unknown): ExportRequestResult {
  const record = asRecord(body);
  if (!record) {
    return { ok: false, error: "The request body must be a JSON object." };
  }
  const base = parseSourceTarget(record);
  if (!base.ok) {
    return base;
  }
  const type = record.component;
  if (typeof type !== "string" || !(COMPONENT_TYPES as readonly string[]).includes(type)) {
    return { ok: false, error: "Choose a valid component type." };
  }
  const scope: ExportScope = record.scope === "selected" ? "selected" : "filtered";
  return {
    ok: true,
    type: type as ComponentType,
    scope,
    selectedKeys: new Set(parseStringArray(record.selectedKeys)),
    options: parseListOptions(record, base.source, base.target),
  };
}

export type DetailRequestResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseRoutineDetailRequest(body: unknown): DetailRequestResult<{
  source: EnvironmentId;
  target: EnvironmentId;
  name: string;
}> {
  const record = asRecord(body);
  if (!record) {
    return { ok: false, error: "The request body must be a JSON object." };
  }
  const base = parseSourceTarget(record);
  if (!base.ok) {
    return base;
  }
  if (typeof record.name !== "string" || record.name.trim() === "") {
    return { ok: false, error: "Choose a routine name." };
  }
  return { ok: true, value: { ...base, name: record.name } };
}

export function parseDefinitionDetailRequest(body: unknown): DetailRequestResult<{
  source: EnvironmentId;
  target: EnvironmentId;
  kind: DefinitionKind;
  name: string;
}> {
  const record = asRecord(body);
  if (!record) {
    return { ok: false, error: "The request body must be a JSON object." };
  }
  const base = parseSourceTarget(record);
  if (!base.ok) {
    return base;
  }
  if (record.kind !== "VERSION" && record.kind !== "ENQUIRY") {
    return { ok: false, error: "Choose a VERSION or ENQUIRY definition." };
  }
  if (typeof record.name !== "string" || record.name.trim() === "") {
    return { ok: false, error: "Choose a definition name." };
  }
  return { ok: true, value: { ...base, kind: record.kind, name: record.name } };
}

export function parseTableDetailRequest(body: unknown): DetailRequestResult<{
  source: EnvironmentId;
  target: EnvironmentId;
  name: string;
}> {
  return parseRoutineDetailRequest(body);
}

export function parseConfigRecordDetailRequest(body: unknown): DetailRequestResult<{
  source: EnvironmentId;
  target: EnvironmentId;
  id: string;
}> {
  const record = asRecord(body);
  if (!record) {
    return { ok: false, error: "The request body must be a JSON object." };
  }
  const base = parseSourceTarget(record);
  if (!base.ok) {
    return base;
  }
  if (typeof record.id !== "string" || record.id.trim() === "") {
    return { ok: false, error: "Choose a configuration record @ID." };
  }
  return { ok: true, value: { ...base, id: record.id } };
}
