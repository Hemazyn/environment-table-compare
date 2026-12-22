import {
  findIdentifierCandidate,
  normalizeIdentifierValue,
  validateIdentifierColumn,
} from "@/lib/parsing";
import { createSampleEnvironments } from "@/lib/sample-data";
import type { Environment, ImportIssue, ParsedTable, TableRow, WorkspaceState } from "@/lib/types";

export type WorkspaceUpdateResult =
  { ok: true; workspace: WorkspaceState } | { ok: false; issues: ImportIssue[] };

export function createEmptyWorkspace(): WorkspaceState {
  return {
    environments: [],
    baselineId: null,
    identifierColumn: null,
    selectedEnvironmentId: null,
    nextEnvironmentNumber: 1,
  };
}

export function getDisplayName(name: string): string {
  const trimmed = name.trim();
  return trimmed === "" ? "Untitled environment" : trimmed;
}

/** Active rows keep their original order. Deleted rows stay in the source. */
export function getActiveRows(environment: Environment): TableRow[] {
  if (environment.deletedRowIds.length === 0) {
    return environment.rows;
  }
  const deleted = new Set(environment.deletedRowIds);
  return environment.rows.filter((row) => !deleted.has(row.id));
}

export function createSampleWorkspace(): WorkspaceState {
  return {
    environments: createSampleEnvironments(),
    baselineId: "development",
    identifierColumn: "record_id",
    selectedEnvironmentId: "development",
    nextEnvironmentNumber: 4,
  };
}

export function getCommonColumns(
  environments: readonly Environment[],
  baselineId: string | null,
): string[] {
  if (environments.length === 0) {
    return [];
  }
  const reference =
    environments.find((environment) => environment.id === baselineId) ?? environments[0];
  if (!reference) {
    return [];
  }
  return reference.columns.filter((column) =>
    environments.every((environment) => environment.columns.includes(column)),
  );
}

/**
 * Adds one imported table as a new environment.
 * The first table gets an inferred identifier; later tables must contain the
 * chosen identifier column and use it without empty or repeated values.
 */
export function addImportedTable(
  workspace: WorkspaceState,
  table: ParsedTable,
  fileName: string,
): WorkspaceUpdateResult {
  let identifierColumn = workspace.identifierColumn;

  if (identifierColumn === null || workspace.environments.length === 0) {
    const candidate = findIdentifierCandidate(table.columns, table.rows);
    if (!candidate.ok) {
      return { ok: false, issues: candidate.issues };
    }
    identifierColumn = candidate.column;
  } else {
    const issues = validateIdentifierColumn(table.columns, table.rows, identifierColumn);
    if (issues.length > 0) {
      return { ok: false, issues };
    }
  }

  const environmentNumber = workspace.nextEnvironmentNumber;
  const id = `environment-${environmentNumber}`;
  const environment: Environment = {
    id,
    name: `Environment ${environmentNumber}`,
    sourceName: fileName,
    columns: [...table.columns],
    rows: table.rows,
    deletedRowIds: [],
    kind: "file",
    revision: 0,
  };

  return {
    ok: true,
    workspace: {
      environments: [...workspace.environments, environment],
      baselineId: workspace.baselineId ?? id,
      identifierColumn,
      selectedEnvironmentId: id,
      nextEnvironmentNumber: environmentNumber + 1,
    },
  };
}

/**
 * Replaces the table inside the selected environment, keeping its id and name.
 * The new table must contain the chosen identifier column with unique,
 * non-empty values. A revision bump makes the views reset stale row state.
 */
export function replaceEnvironmentTable(
  workspace: WorkspaceState,
  environmentId: string,
  table: ParsedTable,
  fileName: string,
): WorkspaceUpdateResult {
  const environment = workspace.environments.find((item) => item.id === environmentId);
  if (!environment) {
    return {
      ok: false,
      issues: [
        {
          code: "import-target",
          message:
            "The selected environment is no longer available. Import the file as a new environment.",
        },
      ],
    };
  }

  if (workspace.identifierColumn === null) {
    return {
      ok: false,
      issues: [
        {
          code: "import-target",
          message: "Choose an identifier column before replacing an environment.",
        },
      ],
    };
  }

  const issues = validateIdentifierColumn(table.columns, table.rows, workspace.identifierColumn);
  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    workspace: {
      ...workspace,
      environments: workspace.environments.map((item) =>
        item.id === environmentId
          ? {
              ...item,
              sourceName: fileName,
              columns: [...table.columns],
              rows: table.rows,
              deletedRowIds: [],
              kind: "file",
              revision: item.revision + 1,
            }
          : item,
      ),
    },
  };
}

/**
 * Adds rows from an imported table to the selected environment. The columns
 * must match. A row whose identifier matches a stored row updates that row in
 * place, including a row deleted in this session (the row becomes active
 * again). Rows with new identifiers are appended at the end.
 */
export function addRowsToEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
  table: ParsedTable,
  fileName: string,
): WorkspaceUpdateResult {
  const environment = workspace.environments.find((item) => item.id === environmentId);
  if (!environment) {
    return {
      ok: false,
      issues: [
        {
          code: "import-target",
          message:
            "The selected environment is no longer available. Import the file as a new environment.",
        },
      ],
    };
  }

  if (workspace.identifierColumn === null) {
    return {
      ok: false,
      issues: [
        {
          code: "import-target",
          message: "Choose an identifier column before adding rows to an environment.",
        },
      ],
    };
  }

  const incomingColumns = new Set(table.columns);
  const existingColumns = new Set(environment.columns);
  const missingColumns = environment.columns.filter((column) => !incomingColumns.has(column));
  const extraColumns = table.columns.filter((column) => !existingColumns.has(column));
  if (missingColumns.length > 0 || extraColumns.length > 0) {
    const details: string[] = [];
    if (missingColumns.length > 0) {
      details.push(`missing ${missingColumns.map((column) => `"${column}"`).join(", ")}`);
    }
    if (extraColumns.length > 0) {
      details.push(`extra ${extraColumns.map((column) => `"${column}"`).join(", ")}`);
    }
    return {
      ok: false,
      issues: [
        {
          code: "column-mismatch",
          message: `The file columns must match ${getDisplayName(environment.name)} (${details.join("; ")}).`,
        },
      ],
    };
  }

  const identifierColumn = workspace.identifierColumn;
  const fileIssues = validateIdentifierColumn(table.columns, table.rows, identifierColumn);
  if (fileIssues.length > 0) {
    return { ok: false, issues: fileIssues };
  }

  const rowIdByIdentifier = new Map<string, string>();
  environment.rows.forEach((row) => {
    const identifier = normalizeIdentifierValue(row.cells[identifierColumn]);
    if (identifier !== "") {
      rowIdByIdentifier.set(identifier, row.id);
    }
  });

  const usedIds = new Set(environment.rows.map((row) => row.id));
  let nextId = environment.rows.length + 1;
  const updates = new Map<string, Record<string, string>>();
  const appendedRows: TableRow[] = [];

  table.rows.forEach((row) => {
    const identifier = normalizeIdentifierValue(row.cells[identifierColumn]);
    const cells: Record<string, string> = {};
    environment.columns.forEach((column) => {
      cells[column] = column === identifierColumn ? identifier : (row.cells[column] ?? "");
    });

    const existingRowId = rowIdByIdentifier.get(identifier);
    if (existingRowId) {
      updates.set(existingRowId, cells);
      return;
    }

    let id = `added-${nextId}`;
    while (usedIds.has(id)) {
      nextId += 1;
      id = `added-${nextId}`;
    }
    usedIds.add(id);
    nextId += 1;
    appendedRows.push({ id, cells });
    rowIdByIdentifier.set(identifier, id);
  });

  const mergedRows = environment.rows.map((row) => {
    const cells = updates.get(row.id);
    return cells ? { ...row, cells } : row;
  });
  const deletedRowIds =
    updates.size > 0
      ? environment.deletedRowIds.filter((rowId) => !updates.has(rowId))
      : environment.deletedRowIds;

  const baseSource = environment.kind === "sample" ? "Sample data" : environment.sourceName;
  const sourceName = baseSource.split(" + ").includes(fileName)
    ? baseSource
    : `${baseSource} + ${fileName}`;

  return {
    ok: true,
    workspace: {
      ...workspace,
      environments: workspace.environments.map((item) =>
        item.id === environmentId
          ? {
              ...item,
              sourceName,
              rows: [...mergedRows, ...appendedRows],
              deletedRowIds,
              kind: "file",
            }
          : item,
      ),
    },
  };
}

/** Updates one row's values in place. The row keeps its stable internal id. */
export function updateRowInEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
  rowId: string,
  cells: Record<string, string>,
): WorkspaceState {
  let changed = false;

  const environments = workspace.environments.map((environment) => {
    if (environment.id !== environmentId) {
      return environment;
    }
    const rows = environment.rows.map((row) => {
      if (row.id !== rowId) {
        return row;
      }
      changed = true;
      const nextCells: Record<string, string> = {};
      environment.columns.forEach((column) => {
        nextCells[column] = cells[column] ?? "";
      });
      return { ...row, cells: nextCells };
    });
    return changed ? { ...environment, rows } : environment;
  });

  return changed ? { ...workspace, environments } : workspace;
}

export function renameEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
  name: string,
): WorkspaceState {
  return {
    ...workspace,
    environments: workspace.environments.map((environment) =>
      environment.id === environmentId ? { ...environment, name } : environment,
    ),
  };
}

export function selectEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
): WorkspaceState {
  if (!workspace.environments.some((environment) => environment.id === environmentId)) {
    return workspace;
  }
  return { ...workspace, selectedEnvironmentId: environmentId };
}

export function setBaseline(workspace: WorkspaceState, environmentId: string): WorkspaceState {
  if (!workspace.environments.some((environment) => environment.id === environmentId)) {
    return workspace;
  }
  return { ...workspace, baselineId: environmentId };
}

/** Validates a new identifier against every environment before applying it. */
export function setIdentifierColumn(
  workspace: WorkspaceState,
  column: string,
): WorkspaceUpdateResult {
  const issues: ImportIssue[] = [];

  workspace.environments.forEach((environment) => {
    const environmentIssues = validateIdentifierColumn(
      environment.columns,
      environment.rows,
      column,
    );
    environmentIssues.forEach((issue) => {
      issues.push({
        code: issue.code,
        message: `${getDisplayName(environment.name)}: ${issue.message}`,
      });
    });
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return { ok: true, workspace: { ...workspace, identifierColumn: column } };
}

export function removeEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
): WorkspaceState {
  const remaining = workspace.environments.filter(
    (environment) => environment.id !== environmentId,
  );
  if (remaining.length === workspace.environments.length) {
    return workspace;
  }
  if (remaining.length === 0) {
    return {
      ...workspace,
      environments: [],
      baselineId: null,
      identifierColumn: null,
      selectedEnvironmentId: null,
    };
  }

  const firstRemaining = remaining[0];
  const baselineId =
    workspace.baselineId !== null &&
    remaining.some((environment) => environment.id === workspace.baselineId)
      ? workspace.baselineId
      : firstRemaining.id;
  const selectedEnvironmentId =
    workspace.selectedEnvironmentId !== null &&
    remaining.some((environment) => environment.id === workspace.selectedEnvironmentId)
      ? workspace.selectedEnvironmentId
      : baselineId;

  return {
    ...workspace,
    environments: remaining,
    baselineId,
    selectedEnvironmentId,
  };
}

/** Marks rows as deleted without removing them from the parsed source rows. */
export function deleteRowsFromEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
  rowIds: readonly string[],
): WorkspaceState {
  const requested = new Set(rowIds);
  let changed = false;

  const environments = workspace.environments.map((environment) => {
    if (environment.id !== environmentId) {
      return environment;
    }
    const existingIds = new Set(environment.rows.map((row) => row.id));
    const alreadyDeleted = new Set(environment.deletedRowIds);
    const additions = [...requested].filter(
      (rowId) => existingIds.has(rowId) && !alreadyDeleted.has(rowId),
    );
    if (additions.length === 0) {
      return environment;
    }
    changed = true;
    return {
      ...environment,
      deletedRowIds: [...environment.deletedRowIds, ...additions],
    };
  });

  return changed ? { ...workspace, environments } : workspace;
}

/** Undo: restores rows to their original positions. */
export function restoreRowsToEnvironment(
  workspace: WorkspaceState,
  environmentId: string,
  rowIds: readonly string[],
): WorkspaceState {
  const restored = new Set(rowIds);
  let changed = false;

  const environments = workspace.environments.map((environment) => {
    if (environment.id !== environmentId) {
      return environment;
    }
    const deletedRowIds = environment.deletedRowIds.filter((rowId) => !restored.has(rowId));
    if (deletedRowIds.length === environment.deletedRowIds.length) {
      return environment;
    }
    changed = true;
    return { ...environment, deletedRowIds };
  });

  return changed ? { ...workspace, environments } : workspace;
}
