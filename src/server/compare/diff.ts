import type {
  DiffKind,
  MultiValueFieldDiff,
  MultiValuePositionDiff,
  RoutineDiffRow,
  TableFieldChange,
  TableFieldDiffRow,
  TableFieldView,
} from "@/lib/types";
import type { TableField, TableStructure } from "@/server/connectors/types";

type LineOperation =
  | { kind: "equal"; sourceLine: number; targetLine: number; text: string }
  | { kind: "delete"; sourceLine: number; targetLine: null; text: string }
  | { kind: "insert"; sourceLine: null; targetLine: number; text: string };

/** Side-by-side line diff with paired changes. Empty text has no lines. */
export function diffLines(source: string, target: string): RoutineDiffRow[] {
  const sourceLines = source === "" ? [] : source.split(/\r?\n/);
  const targetLines = target === "" ? [] : target.split(/\r?\n/);
  const n = sourceLines.length;
  const m = targetLines.length;

  const lengths: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = lengths[i];
    const nextRow = lengths[i + 1];
    if (!row || !nextRow) {
      continue;
    }
    for (let j = m - 1; j >= 0; j -= 1) {
      if (sourceLines[i] === targetLines[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const operations: LineOperation[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (sourceLines[i] === targetLines[j]) {
      operations.push({
        kind: "equal",
        sourceLine: i + 1,
        targetLine: j + 1,
        text: sourceLines[i] ?? "",
      });
      i += 1;
      j += 1;
    } else if ((lengths[i + 1]?.[j] ?? 0) >= (lengths[i]?.[j + 1] ?? 0)) {
      operations.push({
        kind: "delete",
        sourceLine: i + 1,
        targetLine: null,
        text: sourceLines[i] ?? "",
      });
      i += 1;
    } else {
      operations.push({
        kind: "insert",
        sourceLine: null,
        targetLine: j + 1,
        text: targetLines[j] ?? "",
      });
      j += 1;
    }
  }
  while (i < n) {
    operations.push({
      kind: "delete",
      sourceLine: i + 1,
      targetLine: null,
      text: sourceLines[i] ?? "",
    });
    i += 1;
  }
  while (j < m) {
    operations.push({
      kind: "insert",
      sourceLine: null,
      targetLine: j + 1,
      text: targetLines[j] ?? "",
    });
    j += 1;
  }

  const rows: RoutineDiffRow[] = [];
  let index = 0;
  while (index < operations.length) {
    const operation = operations[index];
    if (!operation) {
      break;
    }
    if (operation.kind === "equal") {
      rows.push({
        sourceLine: operation.sourceLine,
        sourceText: operation.text,
        targetLine: operation.targetLine,
        targetText: operation.text,
        changed: false,
      });
      index += 1;
      continue;
    }

    const next = operations[index + 1];
    if (operation.kind === "delete" && next?.kind === "insert") {
      rows.push({
        sourceLine: operation.sourceLine,
        sourceText: operation.text,
        targetLine: next.targetLine,
        targetText: next.text,
        changed: true,
      });
      index += 2;
      continue;
    }
    if (operation.kind === "insert" && next?.kind === "delete") {
      rows.push({
        sourceLine: next.sourceLine,
        sourceText: next.text,
        targetLine: operation.targetLine,
        targetText: operation.text,
        changed: true,
      });
      index += 2;
      continue;
    }

    rows.push({
      sourceLine: operation.sourceLine,
      sourceText: operation.kind === "delete" ? operation.text : null,
      targetLine: operation.targetLine,
      targetText: operation.kind === "insert" ? operation.text : null,
      changed: true,
    });
    index += 1;
  }

  return rows;
}

function enumeratePositions(
  values: readonly (readonly string[])[],
  kind: "only-source" | "only-target",
): MultiValuePositionDiff[] {
  const positions: MultiValuePositionDiff[] = [];
  values.forEach((subValues, multiIndex) => {
    subValues.forEach((value, subIndex) => {
      positions.push({
        multiValue: multiIndex + 1,
        subValue: subIndex + 1,
        source: kind === "only-source" ? value : null,
        target: kind === "only-target" ? value : null,
        kind,
      });
    });
  });
  return positions;
}

function diffField(
  field: string,
  sourceValues: readonly (readonly string[])[] | undefined,
  targetValues: readonly (readonly string[])[] | undefined,
): MultiValueFieldDiff | null {
  if (sourceValues === undefined && targetValues === undefined) {
    return null;
  }
  if (sourceValues === undefined) {
    return {
      field,
      kind: "only-target",
      positions: enumeratePositions(targetValues ?? [], "only-target"),
    };
  }
  if (targetValues === undefined) {
    return {
      field,
      kind: "only-source",
      positions: enumeratePositions(sourceValues, "only-source"),
    };
  }

  const positions: MultiValuePositionDiff[] = [];
  const multiValueCount = Math.max(sourceValues.length, targetValues.length);
  for (let multiIndex = 0; multiIndex < multiValueCount; multiIndex += 1) {
    const sourceSubValues = sourceValues[multiIndex] ?? [];
    const targetSubValues = targetValues[multiIndex] ?? [];
    const subValueCount = Math.max(sourceSubValues.length, targetSubValues.length);
    for (let subIndex = 0; subIndex < subValueCount; subIndex += 1) {
      const source = subIndex < sourceSubValues.length ? (sourceSubValues[subIndex] ?? null) : null;
      const target = subIndex < targetSubValues.length ? (targetSubValues[subIndex] ?? null) : null;
      if (source === null && target === null) {
        continue;
      }
      let kind: DiffKind;
      if (source === null) {
        kind = "only-target";
      } else if (target === null) {
        kind = "only-source";
      } else {
        kind = source === target ? "same" : "different";
      }
      positions.push({
        multiValue: multiIndex + 1,
        subValue: subIndex + 1,
        source,
        target,
        kind,
      });
    }
  }

  const kind: DiffKind = positions.every((position) => position.kind === "same")
    ? "same"
    : "different";
  return { field, kind, positions };
}

export interface MultiValueDiffResult {
  fields: MultiValueFieldDiff[];
  changedFields: number;
  changedPositions: number;
  isDifferent: boolean;
}

/**
 * Compares multi-value and sub-value fields position by position. A value is
 * identified by field name, multi-value position and sub-value position, not
 * by one joined string.
 */
export function diffMultiValueFields(
  source: Record<string, string[][]>,
  target: Record<string, string[][]>,
): MultiValueDiffResult {
  const orderedFields = [
    ...Object.keys(source),
    ...Object.keys(target).filter((field) => !Object.hasOwn(source, field)),
  ];

  const fields: MultiValueFieldDiff[] = [];
  for (const field of orderedFields) {
    const diff = diffField(field, source[field], target[field]);
    if (diff) {
      fields.push(diff);
    }
  }

  let changedFields = 0;
  let changedPositions = 0;
  for (const field of fields) {
    if (field.kind !== "same") {
      changedFields += 1;
    }
    changedPositions += field.positions.filter((position) => position.kind !== "same").length;
  }

  return {
    fields,
    changedFields,
    changedPositions,
    isDifferent: fields.some((field) => field.kind !== "same"),
  };
}

export interface TableDiffResult {
  rows: TableFieldDiffRow[];
  fieldDifferences: number;
  typeDifferences: number;
  structureDifferences: number;
  isDifferent: boolean;
}

function toView(field: TableField): TableFieldView {
  return {
    name: field.name,
    type: field.type,
    length: field.length,
    valueStructure: field.valueStructure,
  };
}

/**
 * Compares table fields, field types, lengths and value structure. Table data
 * is never read or compared.
 */
export function diffTableStructures(
  source: TableStructure,
  target: TableStructure,
): TableDiffResult {
  const targetByView = new Map(target.fields.map((field) => [field.name, field]));
  const sourceNames = new Set(source.fields.map((field) => field.name));
  const rows: TableFieldDiffRow[] = [];
  let fieldDifferences = 0;
  let typeDifferences = 0;
  let structureDifferences = 0;

  const addRow = (name: string, sourceField: TableField | null, targetField: TableField | null) => {
    const changes: TableFieldChange[] = [];
    if (sourceField && !targetField) {
      changes.push("missing-in-target");
    } else if (!sourceField && targetField) {
      changes.push("missing-in-source");
    } else if (sourceField && targetField) {
      if (sourceField.type !== targetField.type) {
        changes.push("type");
      }
      if (sourceField.length !== targetField.length) {
        changes.push("length");
      }
      if (sourceField.valueStructure !== targetField.valueStructure) {
        changes.push("value-structure");
      }
    }

    if (!sourceField || !targetField) {
      fieldDifferences += 1;
    } else if (changes.includes("type") || changes.includes("length")) {
      typeDifferences += 1;
    }
    if (changes.includes("value-structure")) {
      structureDifferences += 1;
    }

    rows.push({
      name,
      source: sourceField ? toView(sourceField) : null,
      target: targetField ? toView(targetField) : null,
      changes,
    });
  };

  source.fields.forEach((field) => {
    addRow(field.name, field, targetByView.get(field.name) ?? null);
  });
  target.fields.forEach((field) => {
    if (!sourceNames.has(field.name)) {
      addRow(field.name, null, field);
    }
  });

  return {
    rows,
    fieldDifferences,
    typeDifferences,
    structureDifferences,
    isDifferent: rows.some((row) => row.changes.length > 0),
  };
}
