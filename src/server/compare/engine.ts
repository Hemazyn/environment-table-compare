import type {
  ComparisonStatus,
  ConfigRecordListItem,
  DefinitionKind,
  DefinitionListItem,
  MigrationCheckListItem,
  ModuleName,
  RecordDetailResponse,
  RoutineDetailResponse,
  RoutineLanguage,
  RoutineListItem,
  TableDetailResponse,
  TableListItem,
} from "@/lib/types";
import type {
  DefinitionSummary,
  EnvironmentConnector,
  PageRequest,
  PageResult,
  RoutineSummary,
  TableSummary,
} from "@/server/connectors/types";
import { diffLines, diffMultiValueFields, diffTableStructures } from "./diff";
import { compareMigrationRecords } from "./checks";

export type RoutineComparison = RoutineListItem;
export type DefinitionComparison = DefinitionListItem;
export type TableComparison = TableListItem;
export type ConfigRecordComparison = ConfigRecordListItem;
export type MigrationCheckComparison = MigrationCheckListItem;

export interface ComparisonReport {
  routines: RoutineComparison[];
  definitions: DefinitionComparison[];
  tables: TableComparison[];
  configRecords: ConfigRecordComparison[];
  migrationChecks: MigrationCheckComparison[];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function collectAll<T>(list: (request: PageRequest) => Promise<PageResult<T>>): Promise<T[]> {
  const pageSize = 100;
  const items: T[] = [];
  let page = 1;
  let total = 0;
  do {
    const result = await list({ page, pageSize });
    items.push(...result.items);
    total = result.total;
    if (result.items.length === 0) {
      break;
    }
    page += 1;
  } while (items.length < total && page <= 1000);
  return items;
}

/** Fetches the full list of routines in pages. */
export async function collectRoutineSummaries(
  connector: EnvironmentConnector,
): Promise<RoutineSummary[]> {
  return collectAll((request) => connector.listRoutines(request));
}

export async function collectTableSummaries(
  connector: EnvironmentConnector,
): Promise<TableSummary[]> {
  return collectAll((request) => connector.listTables(request));
}

export async function collectDefinitionSummaries(
  connector: EnvironmentConnector,
): Promise<DefinitionSummary[]> {
  const [versions, enquiries] = await Promise.all([
    collectAll((request) => connector.listVersions(request)),
    collectAll((request) => connector.listEnquiries(request)),
  ]);
  return [...versions, ...enquiries];
}

export async function collectConfigRecordSummaries(
  connector: EnvironmentConnector,
): Promise<{ id: string; module: ModuleName }[]> {
  return collectAll((request) => connector.listConfigRecords(request));
}

function extractionErrorMessage(sourceLabel: string, targetLabel: string, error: unknown): string {
  return `Extraction failed in ${sourceLabel} or ${targetLabel}: ${errorMessage(error)}`;
}

export async function compareRoutines(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<RoutineComparison[]> {
  const [sourceItems, targetItems] = await Promise.all([
    collectRoutineSummaries(source),
    collectRoutineSummaries(target),
  ]);
  const sourceByName = new Map(sourceItems.map((item) => [item.name, item]));
  const targetByName = new Map(targetItems.map((item) => [item.name, item]));
  const orderedNames = [
    ...sourceItems.map((item) => item.name),
    ...targetItems.map((item) => item.name).filter((name) => !sourceByName.has(name)),
  ];

  const results: RoutineComparison[] = [];
  for (const name of orderedNames) {
    const sourceSummary = sourceByName.get(name);
    const targetSummary = targetByName.get(name);
    const reference = sourceSummary ?? targetSummary;
    if (!reference) {
      continue;
    }
    const language: RoutineLanguage = reference.language;
    const moduleName = reference.module;

    if (!targetSummary) {
      results.push({
        key: `routine:${name}`,
        name,
        module: moduleName,
        status: "only-source",
        language,
        changedLines: 0,
        error: null,
      });
      continue;
    }
    if (!sourceSummary) {
      results.push({
        key: `routine:${name}`,
        name,
        module: moduleName,
        status: "only-target",
        language,
        changedLines: 0,
        error: null,
      });
      continue;
    }

    try {
      const [sourceRoutine, targetRoutine] = await Promise.all([
        source.getRoutine(name),
        target.getRoutine(name),
      ]);
      const rows = diffLines(sourceRoutine.source, targetRoutine.source);
      const changedLines = rows.filter((row) => row.changed).length;
      results.push({
        key: `routine:${name}`,
        name,
        module: moduleName,
        status: changedLines > 0 ? "different" : "matching",
        language,
        changedLines,
        error: null,
      });
    } catch (error) {
      results.push({
        key: `routine:${name}`,
        name,
        module: moduleName,
        status: "extraction-failed",
        language,
        changedLines: 0,
        error: extractionErrorMessage(source.environmentLabel, target.environmentLabel, error),
      });
    }
  }
  return results;
}

async function fetchDefinition(
  connector: EnvironmentConnector,
  kind: DefinitionKind,
  name: string,
) {
  return kind === "VERSION" ? connector.getVersion(name) : connector.getEnquiry(name);
}

export async function compareDefinitions(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<DefinitionComparison[]> {
  const [sourceItems, targetItems] = await Promise.all([
    collectDefinitionSummaries(source),
    collectDefinitionSummaries(target),
  ]);
  const keyOf = (item: DefinitionSummary) => `${item.kind}:${item.name}`;
  const sourceByKey = new Map(sourceItems.map((item) => [keyOf(item), item]));
  const targetByKey = new Map(targetItems.map((item) => [keyOf(item), item]));
  const orderedKeys = [
    ...sourceItems.map(keyOf),
    ...targetItems.map(keyOf).filter((key) => !sourceByKey.has(key)),
  ];

  const results: DefinitionComparison[] = [];
  for (const key of orderedKeys) {
    const sourceSummary = sourceByKey.get(key);
    const targetSummary = targetByKey.get(key);
    const reference = sourceSummary ?? targetSummary;
    if (!reference) {
      continue;
    }
    const itemKey = `definition:${key}`;

    if (!targetSummary) {
      results.push({
        key: itemKey,
        kind: reference.kind,
        name: reference.name,
        module: reference.module,
        status: "only-source",
        changedFields: 0,
        error: null,
      });
      continue;
    }
    if (!sourceSummary) {
      results.push({
        key: itemKey,
        kind: reference.kind,
        name: reference.name,
        module: reference.module,
        status: "only-target",
        changedFields: 0,
        error: null,
      });
      continue;
    }

    try {
      const [sourceRecord, targetRecord] = await Promise.all([
        fetchDefinition(source, reference.kind, reference.name),
        fetchDefinition(target, reference.kind, reference.name),
      ]);
      const diff = diffMultiValueFields(sourceRecord.fields, targetRecord.fields);
      results.push({
        key: itemKey,
        kind: reference.kind,
        name: reference.name,
        module: reference.module,
        status: diff.isDifferent ? "different" : "matching",
        changedFields: diff.changedFields,
        error: null,
      });
    } catch (error) {
      results.push({
        key: itemKey,
        kind: reference.kind,
        name: reference.name,
        module: reference.module,
        status: "extraction-failed",
        changedFields: 0,
        error: extractionErrorMessage(source.environmentLabel, target.environmentLabel, error),
      });
    }
  }
  return results;
}

export async function compareTables(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<TableComparison[]> {
  const [sourceItems, targetItems] = await Promise.all([
    collectTableSummaries(source),
    collectTableSummaries(target),
  ]);
  const sourceByName = new Map(sourceItems.map((item) => [item.name, item]));
  const targetByName = new Map(targetItems.map((item) => [item.name, item]));
  const orderedNames = [
    ...sourceItems.map((item) => item.name),
    ...targetItems.map((item) => item.name).filter((name) => !sourceByName.has(name)),
  ];

  const results: TableComparison[] = [];
  for (const name of orderedNames) {
    const sourceSummary = sourceByName.get(name);
    const targetSummary = targetByName.get(name);
    const reference = sourceSummary ?? targetSummary;
    if (!reference) {
      continue;
    }
    const itemKey = `table:${name}`;

    if (!targetSummary) {
      results.push({
        key: itemKey,
        name,
        module: reference.module,
        status: "only-source",
        fieldDifferences: 0,
        typeDifferences: 0,
        structureDifferences: 0,
        error: null,
      });
      continue;
    }
    if (!sourceSummary) {
      results.push({
        key: itemKey,
        name,
        module: reference.module,
        status: "only-target",
        fieldDifferences: 0,
        typeDifferences: 0,
        structureDifferences: 0,
        error: null,
      });
      continue;
    }

    try {
      const [sourceTable, targetTable] = await Promise.all([
        source.getTableStructure(name),
        target.getTableStructure(name),
      ]);
      const diff = diffTableStructures(sourceTable, targetTable);
      results.push({
        key: itemKey,
        name,
        module: reference.module,
        status: diff.isDifferent ? "different" : "matching",
        fieldDifferences: diff.fieldDifferences,
        typeDifferences: diff.typeDifferences,
        structureDifferences: diff.structureDifferences,
        error: null,
      });
    } catch (error) {
      results.push({
        key: itemKey,
        name,
        module: reference.module,
        status: "extraction-failed",
        fieldDifferences: 0,
        typeDifferences: 0,
        structureDifferences: 0,
        error: extractionErrorMessage(source.environmentLabel, target.environmentLabel, error),
      });
    }
  }
  return results;
}

export async function compareConfigRecords(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<ConfigRecordComparison[]> {
  const [sourceItems, targetItems] = await Promise.all([
    collectConfigRecordSummaries(source),
    collectConfigRecordSummaries(target),
  ]);
  const sourceById = new Map(sourceItems.map((item) => [item.id, item]));
  const targetById = new Map(targetItems.map((item) => [item.id, item]));
  const orderedIds = [
    ...sourceItems.map((item) => item.id),
    ...targetItems.map((item) => item.id).filter((id) => !sourceById.has(id)),
  ];

  const results: ConfigRecordComparison[] = [];
  for (const id of orderedIds) {
    const sourceSummary = sourceById.get(id);
    const targetSummary = targetById.get(id);
    const reference = sourceSummary ?? targetSummary;
    if (!reference) {
      continue;
    }
    const itemKey = `config-record:${id}`;

    if (!targetSummary) {
      results.push({
        key: itemKey,
        id,
        module: reference.module,
        status: "only-source",
        changedPositions: 0,
        error: null,
      });
      continue;
    }
    if (!sourceSummary) {
      results.push({
        key: itemKey,
        id,
        module: reference.module,
        status: "only-target",
        changedPositions: 0,
        error: null,
      });
      continue;
    }

    try {
      const [sourceRecord, targetRecord] = await Promise.all([
        source.getConfigRecord(id),
        target.getConfigRecord(id),
      ]);
      const diff = diffMultiValueFields(sourceRecord.fields, targetRecord.fields);
      results.push({
        key: itemKey,
        id,
        module: reference.module,
        status: diff.isDifferent ? "different" : "matching",
        changedPositions: diff.changedPositions,
        error: null,
      });
    } catch (error) {
      results.push({
        key: itemKey,
        id,
        module: reference.module,
        status: "extraction-failed",
        changedPositions: 0,
        error: extractionErrorMessage(source.environmentLabel, target.environmentLabel, error),
      });
    }
  }
  return results;
}

export async function buildReport(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<ComparisonReport> {
  const [routines, definitions, tables, configRecords, migrationChecks] = await Promise.all([
    compareRoutines(source, target),
    compareDefinitions(source, target),
    compareTables(source, target),
    compareConfigRecords(source, target),
    compareMigrationRecords(source, target),
  ]);
  return { routines, definitions, tables, configRecords, migrationChecks };
}

type Attempt<T> = { ok: true; value: T } | { ok: false; error: string };

async function attempt<T>(promise: Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function getRoutineDetail(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
  name: string,
): Promise<RoutineDetailResponse | null> {
  const [sourceItems, targetItems] = await Promise.all([
    collectRoutineSummaries(source),
    collectRoutineSummaries(target),
  ]);
  const sourceSummary = sourceItems.find((item) => item.name === name) ?? null;
  const targetSummary = targetItems.find((item) => item.name === name) ?? null;
  const reference = sourceSummary ?? targetSummary;
  if (!reference) {
    return null;
  }
  const key = `routine:${name}`;
  const language = reference.language;
  const moduleName = reference.module;

  if (!targetSummary && sourceSummary) {
    const result = await attempt(source.getRoutine(name));
    if (!result.ok) {
      return {
        key,
        name,
        module: moduleName,
        status: "extraction-failed",
        language,
        error: `Extraction failed in ${source.environmentLabel}: ${result.error}`,
        rows: [],
      };
    }
    return {
      key,
      name,
      module: moduleName,
      status: "only-source",
      language,
      error: null,
      rows: diffLines(result.value.source, ""),
    };
  }
  if (!sourceSummary && targetSummary) {
    const result = await attempt(target.getRoutine(name));
    if (!result.ok) {
      return {
        key,
        name,
        module: moduleName,
        status: "extraction-failed",
        language,
        error: `Extraction failed in ${target.environmentLabel}: ${result.error}`,
        rows: [],
      };
    }
    return {
      key,
      name,
      module: moduleName,
      status: "only-target",
      language,
      error: null,
      rows: diffLines("", result.value.source),
    };
  }

  const [sourceResult, targetResult] = await Promise.all([
    attempt(source.getRoutine(name)),
    attempt(target.getRoutine(name)),
  ]);
  if (!sourceResult.ok || !targetResult.ok) {
    const errors = [
      !sourceResult.ok ? `${source.environmentLabel}: ${sourceResult.error}` : null,
      !targetResult.ok ? `${target.environmentLabel}: ${targetResult.error}` : null,
    ]
      .filter((item): item is string => item !== null)
      .join(" ");
    return {
      key,
      name,
      module: moduleName,
      status: "extraction-failed",
      language,
      error: `Extraction failed. ${errors}`,
      rows: [],
    };
  }
  const rows = diffLines(sourceResult.value.source, targetResult.value.source);
  const isDifferent = rows.some((row) => row.changed);
  return {
    key,
    name,
    module: moduleName,
    status: isDifferent ? "different" : "matching",
    language,
    error: null,
    rows,
  };
}

async function getRecordDetail(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
  kind: DefinitionKind,
  name: string,
): Promise<RecordDetailResponse | null> {
  const [sourceItems, targetItems] = await Promise.all([
    collectDefinitionSummaries(source),
    collectDefinitionSummaries(target),
  ]);
  const sourceSummary =
    sourceItems.find((item) => item.kind === kind && item.name === name) ?? null;
  const targetSummary =
    targetItems.find((item) => item.kind === kind && item.name === name) ?? null;
  const reference = sourceSummary ?? targetSummary;
  if (!reference) {
    return null;
  }
  const key = `definition:${kind}:${name}`;
  const moduleName = reference.module;

  const build = (
    status: ComparisonStatus,
    error: string | null,
    fields: RecordDetailResponse["fields"],
  ): RecordDetailResponse => ({ key, name, module: moduleName, status, error, fields });

  if (!targetSummary && sourceSummary) {
    const result = await attempt(fetchDefinition(source, kind, name));
    if (!result.ok) {
      return build(
        "extraction-failed",
        `Extraction failed in ${source.environmentLabel}: ${result.error}`,
        [],
      );
    }
    const diff = diffMultiValueFields(result.value.fields, {});
    return build("only-source", null, diff.fields);
  }
  if (!sourceSummary && targetSummary) {
    const result = await attempt(fetchDefinition(target, kind, name));
    if (!result.ok) {
      return build(
        "extraction-failed",
        `Extraction failed in ${target.environmentLabel}: ${result.error}`,
        [],
      );
    }
    const diff = diffMultiValueFields({}, result.value.fields);
    return build("only-target", null, diff.fields);
  }

  const [sourceResult, targetResult] = await Promise.all([
    attempt(fetchDefinition(source, kind, name)),
    attempt(fetchDefinition(target, kind, name)),
  ]);
  if (!sourceResult.ok || !targetResult.ok) {
    const errors = [
      !sourceResult.ok ? `${source.environmentLabel}: ${sourceResult.error}` : null,
      !targetResult.ok ? `${target.environmentLabel}: ${targetResult.error}` : null,
    ]
      .filter((item): item is string => item !== null)
      .join(" ");
    return build("extraction-failed", `Extraction failed. ${errors}`, []);
  }
  const diff = diffMultiValueFields(sourceResult.value.fields, targetResult.value.fields);
  return build(diff.isDifferent ? "different" : "matching", null, diff.fields);
}

export async function getDefinitionDetail(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
  kind: DefinitionKind,
  name: string,
): Promise<RecordDetailResponse | null> {
  return getRecordDetail(source, target, kind, name);
}

export async function getConfigRecordDetail(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
  id: string,
): Promise<RecordDetailResponse | null> {
  const [sourceItems, targetItems] = await Promise.all([
    collectConfigRecordSummaries(source),
    collectConfigRecordSummaries(target),
  ]);
  const sourceSummary = sourceItems.find((item) => item.id === id) ?? null;
  const targetSummary = targetItems.find((item) => item.id === id) ?? null;
  const reference = sourceSummary ?? targetSummary;
  if (!reference) {
    return null;
  }
  const key = `config-record:${id}`;
  const moduleName = reference.module;
  const build = (
    status: ComparisonStatus,
    error: string | null,
    fields: RecordDetailResponse["fields"],
  ): RecordDetailResponse => ({ key, name: id, module: moduleName, status, error, fields });

  if (!targetSummary && sourceSummary) {
    const result = await attempt(source.getConfigRecord(id));
    if (!result.ok) {
      return build(
        "extraction-failed",
        `Extraction failed in ${source.environmentLabel}: ${result.error}`,
        [],
      );
    }
    return build("only-source", null, diffMultiValueFields(result.value.fields, {}).fields);
  }
  if (!sourceSummary && targetSummary) {
    const result = await attempt(target.getConfigRecord(id));
    if (!result.ok) {
      return build(
        "extraction-failed",
        `Extraction failed in ${target.environmentLabel}: ${result.error}`,
        [],
      );
    }
    return build("only-target", null, diffMultiValueFields({}, result.value.fields).fields);
  }

  const [sourceResult, targetResult] = await Promise.all([
    attempt(source.getConfigRecord(id)),
    attempt(target.getConfigRecord(id)),
  ]);
  if (!sourceResult.ok || !targetResult.ok) {
    const errors = [
      !sourceResult.ok ? `${source.environmentLabel}: ${sourceResult.error}` : null,
      !targetResult.ok ? `${target.environmentLabel}: ${targetResult.error}` : null,
    ]
      .filter((item): item is string => item !== null)
      .join(" ");
    return build("extraction-failed", `Extraction failed. ${errors}`, []);
  }
  const diff = diffMultiValueFields(sourceResult.value.fields, targetResult.value.fields);
  return build(diff.isDifferent ? "different" : "matching", null, diff.fields);
}

export async function getTableDetail(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
  name: string,
): Promise<TableDetailResponse | null> {
  const [sourceItems, targetItems] = await Promise.all([
    collectTableSummaries(source),
    collectTableSummaries(target),
  ]);
  const sourceSummary = sourceItems.find((item) => item.name === name) ?? null;
  const targetSummary = targetItems.find((item) => item.name === name) ?? null;
  const reference = sourceSummary ?? targetSummary;
  if (!reference) {
    return null;
  }
  const key = `table:${name}`;
  const moduleName = reference.module;

  if (!targetSummary && sourceSummary) {
    const result = await attempt(source.getTableStructure(name));
    if (!result.ok) {
      return {
        key,
        name,
        module: moduleName,
        status: "extraction-failed",
        error: `Extraction failed in ${source.environmentLabel}: ${result.error}`,
        rows: [],
      };
    }
    return {
      key,
      name,
      module: moduleName,
      status: "only-source",
      error: null,
      rows: diffTableStructures(result.value, { name, module: moduleName, fields: [] }).rows,
    };
  }
  if (!sourceSummary && targetSummary) {
    const result = await attempt(target.getTableStructure(name));
    if (!result.ok) {
      return {
        key,
        name,
        module: moduleName,
        status: "extraction-failed",
        error: `Extraction failed in ${target.environmentLabel}: ${result.error}`,
        rows: [],
      };
    }
    return {
      key,
      name,
      module: moduleName,
      status: "only-target",
      error: null,
      rows: diffTableStructures({ name, module: moduleName, fields: [] }, result.value).rows,
    };
  }

  const [sourceResult, targetResult] = await Promise.all([
    attempt(source.getTableStructure(name)),
    attempt(target.getTableStructure(name)),
  ]);
  if (!sourceResult.ok || !targetResult.ok) {
    const errors = [
      !sourceResult.ok ? `${source.environmentLabel}: ${sourceResult.error}` : null,
      !targetResult.ok ? `${target.environmentLabel}: ${targetResult.error}` : null,
    ]
      .filter((item): item is string => item !== null)
      .join(" ");
    return {
      key,
      name,
      module: moduleName,
      status: "extraction-failed",
      error: `Extraction failed. ${errors}`,
      rows: [],
    };
  }
  const diff = diffTableStructures(sourceResult.value, targetResult.value);
  return {
    key,
    name,
    module: moduleName,
    status: diff.isDifferent ? "different" : "matching",
    error: null,
    rows: diff.rows,
  };
}
