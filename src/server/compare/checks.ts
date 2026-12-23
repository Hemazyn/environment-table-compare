import type {
  CheckFinding,
  CheckSeverity,
  ComparisonStatus,
  EnvironmentId,
  MigrationCheckDetailResponse,
  MigrationCheckListItem,
} from "@/lib/types";
import type {
  EnvironmentConnector,
  MigrationRecord,
  MigrationRecordSummary,
  PageResult,
} from "@/server/connectors/types";
import { diffMultiValueFields, type MultiValueDiffResult } from "./diff";

const SUPPORTING_TYPES = new Set([
  "LOCAL.REF.TABLE",
  "LOCAL.TABLE",
  "STANDARD.SELECTION",
  "EB.API",
  "PGM.FILE",
  "FILE.CONTROL",
  "VERSION.CONTROL",
]);

const SENSITIVE_TYPES = new Set(["USER", "USER.SMS.GROUP", "OVERRIDE.CLASS.DETAILS"]);

const REFERENCE_TYPES = new Set([
  "CURRENCY",
  "COUNTRY",
  "CATEGORY",
  "TRANSACTION",
  "FT.TXN.TYPE.CONDITION",
]);

const CACHE_TYPES = new Set([
  "STANDARD.SELECTION",
  "LOCAL.TABLE",
  "LOCAL.REF.TABLE",
  "VERSION.CONTROL",
  "OVERRIDE.CLASS.DETAILS",
]);

const ENV_PARAMETER_FIELD = /ENDPOINT|QUEUE|FILE\.PATH|CREDENTIAL|URL/i;
const STALE_DEVELOPMENT_VALUE = /(^|[./:_\-\s])dev([./:_\-\s]|$)|development|localhost/i;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function collectSummaries(
  connector: EnvironmentConnector,
): Promise<MigrationRecordSummary[]> {
  const pageSize = 100;
  const items: MigrationRecordSummary[] = [];
  let page = 1;
  let total = 0;
  do {
    const result: PageResult<MigrationRecordSummary> = await connector.listMigrationRecords({
      page,
      pageSize,
    });
    items.push(...result.items);
    total = result.total;
    if (result.items.length === 0) {
      break;
    }
    page += 1;
  } while (items.length < total && page <= 1000);
  return items;
}

type Attempt<T> = { ok: true; value: T } | { ok: false; error: string };

async function attempt<T>(promise: Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

interface LoadedMigrationData {
  sourceSummaries: MigrationRecordSummary[];
  targetSummaries: MigrationRecordSummary[];
  sourceById: Map<string, MigrationRecordSummary>;
  targetById: Map<string, MigrationRecordSummary>;
  sourceRecords: Map<string, MigrationRecord>;
  targetRecords: Map<string, MigrationRecord>;
  sourceErrors: Map<string, string>;
  targetErrors: Map<string, string>;
}

async function loadMigrationData(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<LoadedMigrationData> {
  const [sourceSummaries, targetSummaries] = await Promise.all([
    collectSummaries(source),
    collectSummaries(target),
  ]);
  const sourceById = new Map(sourceSummaries.map((item) => [item.id, item]));
  const targetById = new Map(targetSummaries.map((item) => [item.id, item]));

  const [sourceLoaded, targetLoaded] = await Promise.all([
    Promise.all(
      sourceSummaries.map(async (summary) => ({
        id: summary.id,
        result: await attempt(source.getMigrationRecord(summary.id)),
      })),
    ),
    Promise.all(
      targetSummaries.map(async (summary) => ({
        id: summary.id,
        result: await attempt(target.getMigrationRecord(summary.id)),
      })),
    ),
  ]);

  const sourceRecords = new Map<string, MigrationRecord>();
  const sourceErrors = new Map<string, string>();
  for (const { id, result } of sourceLoaded) {
    if (result.ok) {
      sourceRecords.set(id, result.value);
    } else {
      sourceErrors.set(id, result.error);
    }
  }

  const targetRecords = new Map<string, MigrationRecord>();
  const targetErrors = new Map<string, string>();
  for (const { id, result } of targetLoaded) {
    if (result.ok) {
      targetRecords.set(id, result.value);
    } else {
      targetErrors.set(id, result.error);
    }
  }

  return {
    sourceSummaries,
    targetSummaries,
    sourceById,
    targetById,
    sourceRecords,
    targetRecords,
    sourceErrors,
    targetErrors,
  };
}

function fieldText(fields: Record<string, string[][]> | null | undefined, field: string): string {
  if (!fields) {
    return "";
  }
  const positions = fields[field];
  if (!positions) {
    return "";
  }
  return positions
    .flat()
    .filter((value) => value !== "")
    .join(", ");
}

function fieldValues(
  fields: Record<string, string[][]> | null | undefined,
  field: string,
): string[] {
  if (!fields) {
    return [];
  }
  return (fields[field] ?? []).flat().filter((value) => value !== "");
}

function changedFieldNames(diff: MultiValueDiffResult): Set<string> {
  return new Set(diff.fields.filter((field) => field.kind !== "same").map((field) => field.field));
}

function localFieldsForTable(
  table: string,
  records: Map<string, MigrationRecord>,
): MigrationRecord[] {
  return [...records.values()].filter(
    (record) =>
      (record.recordType === "LOCAL.REF.TABLE" || record.recordType === "LOCAL.TABLE") &&
      (fieldText(record.fields, "APPLICATION") === table ||
        fieldText(record.fields, "TABLE.NAME") === table ||
        fieldText(record.fields, "STANDARD.SELECTION") === table),
  );
}

function localFieldsChanged(
  table: string,
  sourceRecords: Map<string, MigrationRecord>,
  targetRecords: Map<string, MigrationRecord>,
): boolean {
  const sourceFields = localFieldsForTable(table, sourceRecords);
  const targetFields = localFieldsForTable(table, targetRecords);
  const ids = new Set([
    ...sourceFields.map((record) => record.id),
    ...targetFields.map((record) => record.id),
  ]);
  for (const id of ids) {
    const sourceRecord = sourceRecords.get(id);
    const targetRecord = targetRecords.get(id);
    if (!sourceRecord || !targetRecord) {
      return true;
    }
    if (diffMultiValueFields(sourceRecord.fields, targetRecord.fields).isDifferent) {
      return true;
    }
  }
  return false;
}

interface FindingContext {
  recordId: string;
  recordType: string;
  status: ComparisonStatus;
  sourceRecord: MigrationRecord | null;
  targetRecord: MigrationRecord | null;
  diff: MultiValueDiffResult | null;
  sourceEnvId: EnvironmentId;
  targetEnvId: EnvironmentId;
  sourceLabel: string;
  targetLabel: string;
  sourceRecords: Map<string, MigrationRecord>;
  targetRecords: Map<string, MigrationRecord>;
}

function buildFindings(context: FindingContext): CheckFinding[] {
  const {
    recordId,
    recordType,
    status,
    sourceRecord,
    targetRecord,
    sourceEnvId,
    targetEnvId,
    sourceLabel,
    targetLabel,
    sourceRecords,
    targetRecords,
  } = context;
  const findings: CheckFinding[] = [];
  const addCacheNote = () => {
    if (CACHE_TYPES.has(recordType)) {
      findings.push({
        severity: "info",
        message:
          "Clear TAFJ and application server caches after deployment so stale metadata is not served.",
      });
    }
  };

  if (status === "extraction-failed") {
    return [
      {
        severity: "error",
        message:
          "Extraction failed. This check could not be completed; the record is not reported as matching.",
      },
    ];
  }

  if (status === "only-source") {
    if (SUPPORTING_TYPES.has(recordType)) {
      findings.push({
        severity: "error",
        message: `${recordType} record is missing in ${targetLabel}. Package it with the release before deployment.`,
      });
    } else {
      findings.push({
        severity: "warning",
        message: `Record exists only in ${sourceLabel}. Confirm it should not be deployed to ${targetLabel}.`,
      });
    }
    addCacheNote();
    return findings;
  }

  if (status === "only-target") {
    findings.push({
      severity: "warning",
      message: SUPPORTING_TYPES.has(recordType)
        ? `${recordType} record exists only in ${targetLabel}. Confirm it is an approved target-only change and is not overwritten.`
        : `Record exists only in ${targetLabel}. Confirm the target-only record is expected.`,
    });
    addCacheNote();
    return findings;
  }

  const diff = context.diff;
  const changed = diff ? changedFieldNames(diff) : new Set<string>();
  const sourceFields = sourceRecord?.fields ?? null;
  const targetFields = targetRecord?.fields ?? null;

  // Environment-specific parameters: endpoints, queues, file paths and credentials.
  const targetFieldNames = targetFields ? Object.keys(targetFields) : [];
  for (const field of targetFieldNames) {
    if (!ENV_PARAMETER_FIELD.test(field)) {
      continue;
    }
    const targetValues = fieldValues(targetFields, field);
    if (targetEnvId !== "development") {
      const stale = targetValues.find((value) => STALE_DEVELOPMENT_VALUE.test(value));
      if (stale) {
        findings.push({
          severity: "error",
          message: `Target ${field} points to a development value (${stale}). Update it for ${targetLabel}.`,
        });
        continue;
      }
      const sourceValues = fieldValues(sourceFields, field).join(", ");
      const targetValueText = targetValues.join(", ");
      if (
        sourceEnvId !== targetEnvId &&
        targetValues.length > 0 &&
        sourceValues !== "" &&
        sourceValues === targetValueText
      ) {
        findings.push({
          severity: "warning",
          message: `Target ${field} matches the source value. Confirm it is correct for ${targetLabel}.`,
        });
      }
    }
  }

  if (recordType === "TSA.SERVICE") {
    const sourceControl = fieldText(sourceFields, "SERVICE.CONTROL");
    const targetControl = fieldText(targetFields, "SERVICE.CONTROL");
    if (sourceControl !== targetControl) {
      findings.push({
        severity: "warning",
        message: `Service control status differs (source ${sourceControl || "not set"}, target ${targetControl || "not set"}). Confirm the target start mode for cutover.`,
      });
    } else if (targetEnvId === "uat" && targetControl === "AUTO") {
      findings.push({
        severity: "warning",
        message:
          "Service is set to AUTO in UAT. Confirm it should start automatically before cutover.",
      });
    }
  }

  if (recordType === "TSA.WORKLOAD.PROFILE") {
    const sourceAgents = fieldText(sourceFields, "AGENT.COUNT");
    const targetAgents = fieldText(targetFields, "AGENT.COUNT");
    const sourceThreads = fieldText(sourceFields, "THREAD.COUNT");
    const targetThreads = fieldText(targetFields, "THREAD.COUNT");
    const sourceMax = fieldText(sourceFields, "MAX.AGENTS");
    const targetMax = fieldText(targetFields, "MAX.AGENTS");
    if (
      sourceAgents !== targetAgents ||
      sourceThreads !== targetThreads ||
      sourceMax !== targetMax
    ) {
      findings.push({
        severity: "warning",
        message: `Agent or thread counts differ (source agents ${sourceAgents || "not set"}, threads ${sourceThreads || "not set"}; target agents ${targetAgents || "not set"}, threads ${targetThreads || "not set"}). Confirm the target capacity.`,
      });
    }
  }

  if (recordType === "BATCH") {
    const sourceFrequency = fieldText(sourceFields, "FREQUENCY");
    const targetFrequency = fieldText(targetFields, "FREQUENCY");
    const sourcePredecessor = fieldText(sourceFields, "PREDECESSOR");
    const targetPredecessor = fieldText(targetFields, "PREDECESSOR");
    const sourceSuccessor = fieldText(sourceFields, "SUCCESSOR");
    const targetSuccessor = fieldText(targetFields, "SUCCESSOR");
    const sourceVerification = fieldText(sourceFields, "VERIFICATION.ROUTINE");
    const targetVerification = fieldText(targetFields, "VERIFICATION.ROUTINE");
    if (
      sourceFrequency !== targetFrequency ||
      sourcePredecessor !== targetPredecessor ||
      sourceSuccessor !== targetSuccessor ||
      sourceVerification !== targetVerification
    ) {
      findings.push({
        severity: "warning",
        message: `Batch frequency, dependency or verification routine differs (source ${sourceFrequency || "not set"} / ${sourcePredecessor || "not set"}, target ${targetFrequency || "not set"} / ${targetPredecessor || "not set"}). Confirm the target business calendar.`,
      });
    }
  }

  if (recordType === "LOCAL.REF.TABLE" || recordType === "LOCAL.TABLE") {
    const sourceSlot = fieldText(sourceFields, "SLOT.POSITION");
    const targetSlot = fieldText(targetFields, "SLOT.POSITION");
    const application =
      fieldText(targetFields, "APPLICATION") || fieldText(targetFields, "TABLE.NAME");
    if (sourceSlot !== "" && targetSlot !== "" && sourceSlot !== targetSlot) {
      findings.push({
        severity: "error",
        message: `Local field slot position differs (source ${sourceSlot}, target ${targetSlot}). Check for slot collisions in ${targetLabel}.`,
      });
    }
    if (application !== "" && targetSlot !== "") {
      const collisions = [...targetRecords.values()]
        .filter((record) => {
          if (record.id === recordId || record.recordType !== recordType) {
            return false;
          }
          const recordApplication =
            fieldText(record.fields, "APPLICATION") || fieldText(record.fields, "TABLE.NAME");
          return (
            recordApplication === application &&
            fieldText(record.fields, "SLOT.POSITION") === targetSlot
          );
        })
        .map((record) => record.id)
        .sort();
      if (collisions.length > 0) {
        findings.push({
          severity: "error",
          message: `Target slot ${targetSlot} for ${application} is also used by ${collisions.join(", ")}. Resolve the local field slot collision.`,
        });
      }
    }
  }

  if (recordType === "STANDARD.SELECTION") {
    const rebuildStatus = fieldText(targetFields, "REBUILD.STATUS");
    if (rebuildStatus !== "REBUILT") {
      findings.push({
        severity: "error",
        message: `Target STANDARD.SELECTION rebuild status is ${rebuildStatus || "not set"}. Rebuild it after local reference field changes.`,
      });
    } else {
      const table = fieldText(targetFields, "TABLE.NAME");
      if (table !== "" && localFieldsChanged(table, sourceRecords, targetRecords)) {
        findings.push({
          severity: "warning",
          message: `Local fields for ${table} differ. Rebuild STANDARD.SELECTION.${table} in ${targetLabel} after deployment.`,
        });
      }
    }
  }

  if (
    SUPPORTING_TYPES.has(recordType) &&
    recordType !== "STANDARD.SELECTION" &&
    recordType !== "LOCAL.REF.TABLE" &&
    recordType !== "LOCAL.TABLE" &&
    (status === "different" || changed.size > 0)
  ) {
    findings.push({
      severity: "warning",
      message: `${recordType} record differs from ${sourceLabel}. Include it in the deployment package and verify ${targetLabel}.`,
    });
  }

  if (SENSITIVE_TYPES.has(recordType) && (status === "different" || changed.size > 0)) {
    findings.push({
      severity: "warning",
      message: `Security or user profile differs. Do not overwrite ${targetLabel} from a lower environment; review privileges manually.`,
    });
  }

  if (REFERENCE_TYPES.has(recordType) && (status === "different" || changed.size > 0)) {
    findings.push({
      severity: "warning",
      message:
        "Reference data differs. Synchronize it before deploying dependent versions or enquiries.",
    });
  }

  if (
    (recordType === "COMPANY" || recordType === "INTERCO.PARAMETER") &&
    (status === "different" || changed.size > 0)
  ) {
    findings.push({
      severity: "warning",
      message: "Multi-company setup differs. Confirm the company mnemonic and shared components.",
    });
  }

  addCacheNote();
  return findings;
}

function countFindings(findings: readonly CheckFinding[]): Record<CheckSeverity, number> {
  const counts: Record<CheckSeverity, number> = { error: 0, warning: 0, info: 0 };
  for (const finding of findings) {
    counts[finding.severity] += 1;
  }
  return counts;
}

function detailError(label: string, error: unknown): string {
  return `Extraction failed in ${label}: ${errorMessage(error)}`;
}

export async function compareMigrationRecords(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
): Promise<MigrationCheckListItem[]> {
  const data = await loadMigrationData(source, target);
  const orderedIds = [
    ...data.sourceSummaries.map((item) => item.id),
    ...data.targetSummaries.map((item) => item.id).filter((id) => !data.sourceById.has(id)),
  ];

  const results: MigrationCheckListItem[] = [];
  for (const id of orderedIds) {
    const sourceSummary = data.sourceById.get(id);
    const targetSummary = data.targetById.get(id);
    const reference = sourceSummary ?? targetSummary;
    if (!reference) {
      continue;
    }
    const key = `t24-check:${id}`;
    const recordType = reference.recordType;
    const base = {
      key,
      name: id,
      componentType: recordType,
      category: reference.category,
      module: reference.module,
    };
    const contextBase = {
      recordId: id,
      recordType,
      sourceEnvId: source.environmentId,
      targetEnvId: target.environmentId,
      sourceLabel: source.environmentLabel,
      targetLabel: target.environmentLabel,
      sourceRecords: data.sourceRecords,
      targetRecords: data.targetRecords,
    };

    if (!targetSummary) {
      const findings = buildFindings({
        ...contextBase,
        status: "only-source",
        sourceRecord: data.sourceRecords.get(id) ?? null,
        targetRecord: null,
        diff: null,
      });
      const counts = countFindings(findings);
      results.push({
        ...base,
        status: "only-source",
        errors: counts.error,
        warnings: counts.warning,
        infos: counts.info,
        findings,
        error: null,
      });
      continue;
    }
    if (!sourceSummary) {
      const findings = buildFindings({
        ...contextBase,
        status: "only-target",
        sourceRecord: null,
        targetRecord: data.targetRecords.get(id) ?? null,
        diff: null,
      });
      const counts = countFindings(findings);
      results.push({
        ...base,
        status: "only-target",
        errors: counts.error,
        warnings: counts.warning,
        infos: counts.info,
        findings,
        error: null,
      });
      continue;
    }

    const sourceError = data.sourceErrors.get(id);
    const targetError = data.targetErrors.get(id);
    if (sourceError !== undefined || targetError !== undefined) {
      const errors = [
        sourceError !== undefined ? `${source.environmentLabel}: ${sourceError}` : null,
        targetError !== undefined ? `${target.environmentLabel}: ${targetError}` : null,
      ]
        .filter((item): item is string => item !== null)
        .join(" ");
      const findings = buildFindings({
        ...contextBase,
        status: "extraction-failed",
        sourceRecord: data.sourceRecords.get(id) ?? null,
        targetRecord: data.targetRecords.get(id) ?? null,
        diff: null,
      });
      const counts = countFindings(findings);
      results.push({
        ...base,
        status: "extraction-failed",
        errors: counts.error,
        warnings: counts.warning,
        infos: counts.info,
        findings,
        error: `Extraction failed. ${errors}`,
      });
      continue;
    }

    const sourceRecord = data.sourceRecords.get(id);
    const targetRecord = data.targetRecords.get(id);
    if (!sourceRecord || !targetRecord) {
      results.push({
        ...base,
        status: "extraction-failed",
        errors: 1,
        warnings: 0,
        infos: 0,
        findings: [
          {
            severity: "error",
            message:
              "Extraction failed. This check could not be completed; the record is not reported as matching.",
          },
        ],
        error: `Extraction failed in ${source.environmentLabel} or ${target.environmentLabel}.`,
      });
      continue;
    }
    const diff = diffMultiValueFields(sourceRecord.fields, targetRecord.fields);
    const status: ComparisonStatus = diff.isDifferent ? "different" : "matching";
    const findings = buildFindings({
      ...contextBase,
      status,
      sourceRecord,
      targetRecord,
      diff,
    });
    const counts = countFindings(findings);
    results.push({
      ...base,
      status,
      errors: counts.error,
      warnings: counts.warning,
      infos: counts.info,
      findings,
      error: null,
    });
  }
  return results;
}

export async function getMigrationCheckDetail(
  source: EnvironmentConnector,
  target: EnvironmentConnector,
  id: string,
): Promise<MigrationCheckDetailResponse | null> {
  const data = await loadMigrationData(source, target);
  const sourceSummary = data.sourceById.get(id);
  const targetSummary = data.targetById.get(id);
  const reference = sourceSummary ?? targetSummary;
  if (!reference) {
    return null;
  }
  const key = `t24-check:${id}`;
  const base = {
    key,
    name: id,
    componentType: reference.recordType,
    category: reference.category,
    module: reference.module,
  };
  const contextBase = {
    recordId: id,
    recordType: reference.recordType,
    sourceEnvId: source.environmentId,
    targetEnvId: target.environmentId,
    sourceLabel: source.environmentLabel,
    targetLabel: target.environmentLabel,
    sourceRecords: data.sourceRecords,
    targetRecords: data.targetRecords,
  };

  const extractionFailed = (label: string, error: unknown): MigrationCheckDetailResponse => {
    const findings = buildFindings({
      ...contextBase,
      status: "extraction-failed",
      sourceRecord: data.sourceRecords.get(id) ?? null,
      targetRecord: data.targetRecords.get(id) ?? null,
      diff: null,
    });
    return {
      ...base,
      status: "extraction-failed",
      error: detailError(label, error),
      fields: [],
      findings,
    };
  };

  if (!targetSummary && sourceSummary) {
    const sourceError = data.sourceErrors.get(id);
    if (sourceError !== undefined) {
      return extractionFailed(source.environmentLabel, sourceError);
    }
    const sourceRecord = data.sourceRecords.get(id) ?? null;
    const diff = diffMultiValueFields(sourceRecord?.fields ?? {}, {});
    return {
      ...base,
      status: "only-source",
      error: null,
      fields: diff.fields,
      findings: buildFindings({
        ...contextBase,
        status: "only-source",
        sourceRecord,
        targetRecord: null,
        diff,
      }),
    };
  }
  if (!sourceSummary && targetSummary) {
    const targetError = data.targetErrors.get(id);
    if (targetError !== undefined) {
      return extractionFailed(target.environmentLabel, targetError);
    }
    const targetRecord = data.targetRecords.get(id) ?? null;
    const diff = diffMultiValueFields({}, targetRecord?.fields ?? {});
    return {
      ...base,
      status: "only-target",
      error: null,
      fields: diff.fields,
      findings: buildFindings({
        ...contextBase,
        status: "only-target",
        sourceRecord: null,
        targetRecord,
        diff,
      }),
    };
  }

  const sourceError = data.sourceErrors.get(id);
  const targetError = data.targetErrors.get(id);
  if (sourceError !== undefined || targetError !== undefined) {
    const error = [
      sourceError !== undefined ? `${source.environmentLabel}: ${sourceError}` : null,
      targetError !== undefined ? `${target.environmentLabel}: ${targetError}` : null,
    ]
      .filter((item): item is string => item !== null)
      .join(" ");
    const findings = buildFindings({
      ...contextBase,
      status: "extraction-failed",
      sourceRecord: data.sourceRecords.get(id) ?? null,
      targetRecord: data.targetRecords.get(id) ?? null,
      diff: null,
    });
    return {
      ...base,
      status: "extraction-failed",
      error: `Extraction failed. ${error}`,
      fields: [],
      findings,
    };
  }

  const sourceRecord = data.sourceRecords.get(id);
  const targetRecord = data.targetRecords.get(id);
  if (!sourceRecord || !targetRecord) {
    return {
      ...base,
      status: "extraction-failed",
      error: `Extraction failed in ${source.environmentLabel} or ${target.environmentLabel}.`,
      fields: [],
      findings: buildFindings({
        ...contextBase,
        status: "extraction-failed",
        sourceRecord: sourceRecord ?? null,
        targetRecord: targetRecord ?? null,
        diff: null,
      }),
    };
  }
  const diff = diffMultiValueFields(sourceRecord.fields, targetRecord.fields);
  const status: ComparisonStatus = diff.isDifferent ? "different" : "matching";
  return {
    ...base,
    status,
    error: null,
    fields: diff.fields,
    findings: buildFindings({
      ...contextBase,
      status,
      sourceRecord,
      targetRecord,
      diff,
    }),
  };
}
