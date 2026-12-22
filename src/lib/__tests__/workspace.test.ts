import { compareTables, summariseDifferences } from "@/lib/comparison";
import { createTableFromColumns, validateIdentifierColumn } from "@/lib/parsing";
import { createSampleEnvironments } from "@/lib/sample-data";
import type { Environment, TableRow, WorkspaceState } from "@/lib/types";
import {
  addImportedTable,
  addRowsToEnvironment,
  createEmptyWorkspace,
  createSampleWorkspace,
  deleteRowsFromEnvironment,
  getActiveRows,
  getCommonColumns,
  getDisplayName,
  removeEnvironment,
  renameEnvironment,
  replaceEnvironmentTable,
  restoreRowsToEnvironment,
  selectEnvironment,
  setBaseline,
  setIdentifierColumn,
  updateRowInEnvironment,
} from "@/lib/workspace";

function requireEnvironment(workspace: WorkspaceState, environmentId: string): Environment {
  const environment = workspace.environments.find((item) => item.id === environmentId);
  if (!environment) {
    throw new Error(`Environment ${environmentId} not found.`);
  }
  return environment;
}

function addTable(
  workspace: WorkspaceState,
  columns: string[],
  rows: string[][],
  fileName: string,
): WorkspaceState {
  const result = addImportedTable(workspace, createTableFromColumns(columns, rows), fileName);
  if (!result.ok) {
    throw new Error(result.issues.map((issue) => issue.message).join("; "));
  }
  return result.workspace;
}

describe("sample data", () => {
  it("creates 500 unique records for each of three environments", () => {
    const environments = createSampleEnvironments();
    expect(environments).toHaveLength(3);
    expect(environments.map((environment) => environment.name)).toEqual([
      "Development",
      "System Integration Testing (SIT)",
      "User Acceptance Testing (UAT)",
    ]);

    for (const environment of environments) {
      expect(environment.rows).toHaveLength(500);
      expect(environment.deletedRowIds).toEqual([]);
      expect(validateIdentifierColumn(environment.columns, environment.rows, "record_id")).toEqual(
        [],
      );
    }

    const development = environments[0];
    const sit = environments[1];
    const uat = environments[2];
    if (!development || !sit || !uat) {
      throw new Error("Sample environments are missing.");
    }

    expect(development.rows[0]?.cells.record_id).toBe("EMP-0001");
    expect(development.rows[499]?.cells.record_id).toBe("EMP-0500");
    expect(development.columns).not.toContain("integration_batch");
    expect(sit.columns).toContain("integration_batch");
    expect(uat.columns).not.toContain("manager");
    expect(uat.columns).toContain("acceptance_notes");
    expect(sit.rows.some((row) => row.cells.record_id === "EMP-9001")).toBe(true);
    expect(uat.rows.some((row) => row.cells.record_id === "EMP-9101")).toBe(true);
  });

  it("uses a fixed seed and includes every kind of row difference", () => {
    const first = createSampleEnvironments();
    const second = createSampleEnvironments();
    expect(first).toEqual(second);

    const development = first[0];
    const sit = first[1];
    const uat = first[2];
    if (!development || !sit || !uat) {
      throw new Error("Sample environments are missing.");
    }

    const sitSummary = summariseDifferences(
      compareTables({
        baselineColumns: development.columns,
        baselineRows: development.rows,
        environmentColumns: sit.columns,
        environmentRows: sit.rows,
        identifierColumn: "record_id",
      }),
    );
    expect(sitSummary).toMatchObject({
      "missing-row": 12,
      "extra-row": 12,
      "missing-column": 0,
      "extra-column": 1,
    });
    expect(sitSummary["changed-value"]).toBeGreaterThanOrEqual(34);

    const uatSummary = summariseDifferences(
      compareTables({
        baselineColumns: development.columns,
        baselineRows: development.rows,
        environmentColumns: uat.columns,
        environmentRows: uat.rows,
        identifierColumn: "record_id",
      }),
    );
    expect(uatSummary).toMatchObject({
      "missing-row": 8,
      "extra-row": 8,
      "missing-column": 1,
      "extra-column": 1,
    });
    expect(uatSummary["changed-value"]).toBeGreaterThanOrEqual(26);
  });

  it("builds a ready sample workspace", () => {
    const workspace = createSampleWorkspace();
    expect(workspace.environments).toHaveLength(3);
    expect(workspace.baselineId).toBe("development");
    expect(workspace.selectedEnvironmentId).toBe("development");
    expect(workspace.identifierColumn).toBe("record_id");
    expect(workspace.nextEnvironmentNumber).toBe(4);
  });
});

describe("imported environment state", () => {
  it("infers an identifier for the first file and validates later files", () => {
    let workspace = createEmptyWorkspace();
    workspace = addTable(
      workspace,
      ["name", "id", "group"],
      [
        ["Ada", "A1", "Team X"],
        ["Bola", "A2", "Team X"],
        ["Chidi", "A3", "Team Y"],
      ],
      "development.csv",
    );

    expect(workspace.identifierColumn).toBe("id");
    expect(workspace.baselineId).toBe("environment-1");
    expect(workspace.selectedEnvironmentId).toBe("environment-1");
    expect(workspace.environments[0]).toMatchObject({
      name: "Environment 1",
      sourceName: "development.csv",
      kind: "file",
    });

    workspace = addTable(
      workspace,
      ["id", "name", "group", "sit_only"],
      [
        ["A1", "Ada", "Team X", "1"],
        ["A2", "Bola", "Team X", "1"],
      ],
      "sit.csv",
    );

    expect(workspace.baselineId).toBe("environment-1");
    expect(workspace.selectedEnvironmentId).toBe("environment-2");
    expect(workspace.environments[1]?.name).toBe("Environment 2");
    expect(getCommonColumns(workspace.environments, workspace.baselineId)).toEqual([
      "name",
      "id",
      "group",
    ]);

    const missingColumn = addImportedTable(
      workspace,
      createTableFromColumns(["name"], [["Ada"]]),
      "uat.csv",
    );
    expect(missingColumn).toMatchObject({
      ok: false,
      issues: [{ code: "missing-identifier-column" }],
    });

    const repeatedIdentifier = addImportedTable(
      workspace,
      createTableFromColumns(
        ["id", "name"],
        [
          ["A1", "Ada"],
          ["A1", "Bola"],
        ],
      ),
      "uat.csv",
    );
    expect(repeatedIdentifier).toMatchObject({
      ok: false,
      issues: [{ code: "duplicate-identifier" }],
    });
  });

  it("rejects a first file when no column can identify rows", () => {
    const result = addImportedTable(
      createEmptyWorkspace(),
      createTableFromColumns(
        ["group", "name"],
        [
          ["X", "Ada"],
          ["X", "Ada"],
        ],
      ),
      "bad.csv",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toContain("no-identifier-candidate");
    }
  });

  it("validates a new identifier against every environment", () => {
    let workspace = createEmptyWorkspace();
    workspace = addTable(
      workspace,
      ["id", "name", "group"],
      [
        ["A1", "Ada", "X"],
        ["A2", "Bola", "X"],
      ],
      "development.csv",
    );
    workspace = addTable(
      workspace,
      ["id", "name", "group"],
      [
        ["A1", "Ada", "Y"],
        ["A2", "Bola", "Y"],
      ],
      "sit.csv",
    );

    const rejected = setIdentifierColumn(workspace, "group");
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.issues).toHaveLength(2);
      expect(rejected.issues[0]?.message).toContain("Environment 1:");
      expect(rejected.issues[0]?.code).toBe("duplicate-identifier");
    }

    const missing = setIdentifierColumn(workspace, "not_a_column");
    expect(missing).toMatchObject({
      ok: false,
      issues: [{ code: "missing-identifier-column" }, { code: "missing-identifier-column" }],
    });

    const accepted = setIdentifierColumn(workspace, "name");
    expect(accepted.ok).toBe(true);
    if (accepted.ok) {
      expect(accepted.workspace.identifierColumn).toBe("name");
    }
  });
});

describe("delete, undo and environment management", () => {
  it("marks rows deleted and restores them to their original positions", () => {
    const workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name"],
      [
        ["A1", "Ada"],
        ["A2", "Bola"],
        ["A3", "Chidi"],
        ["A4", "Dami"],
      ],
      "development.csv",
    );

    const deleted = deleteRowsFromEnvironment(workspace, "environment-1", [
      "row-2",
      "row-4",
      "missing-row",
    ]);
    expect(
      getActiveRows(requireEnvironment(deleted, "environment-1")).map((row) => row.id),
    ).toEqual(["row-1", "row-3"]);
    expect(requireEnvironment(deleted, "environment-1").rows).toHaveLength(4);

    const deletedAgain = deleteRowsFromEnvironment(deleted, "environment-1", ["row-2"]);
    expect(deletedAgain).toBe(deleted);

    const restored = restoreRowsToEnvironment(deleted, "environment-1", ["row-2"]);
    expect(
      getActiveRows(requireEnvironment(restored, "environment-1")).map((row) => row.id),
    ).toEqual(["row-1", "row-2", "row-3"]);

    const allRestored = restoreRowsToEnvironment(deleted, "environment-1", ["row-2", "row-4"]);
    expect(getActiveRows(requireEnvironment(allRestored, "environment-1"))).toHaveLength(4);
    expect(requireEnvironment(allRestored, "environment-1").deletedRowIds).toEqual([]);
  });

  it("renames, selects, changes baseline and removes environments safely", () => {
    let workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name"],
      [
        ["A1", "Ada"],
        ["A2", "Bola"],
      ],
      "development.csv",
    );
    workspace = addTable(workspace, ["id", "name"], [["A1", "Ada"]], "sit.csv");

    workspace = renameEnvironment(workspace, "environment-1", "Development");
    workspace = renameEnvironment(workspace, "environment-2", "SIT");
    expect(getDisplayName("")).toBe("Untitled environment");
    expect(getDisplayName("  SIT  ")).toBe("SIT");

    workspace = setBaseline(workspace, "environment-2");
    expect(workspace.baselineId).toBe("environment-2");
    expect(setBaseline(workspace, "unknown").baselineId).toBe("environment-2");

    workspace = selectEnvironment(workspace, "environment-1");
    expect(workspace.selectedEnvironmentId).toBe("environment-1");
    expect(selectEnvironment(workspace, "unknown").selectedEnvironmentId).toBe("environment-1");

    // Removing the current baseline picks the first remaining environment.
    workspace = setBaseline(workspace, "environment-1");
    workspace = removeEnvironment(workspace, "environment-1");
    expect(workspace.environments.map((environment) => environment.id)).toEqual(["environment-2"]);
    expect(workspace.baselineId).toBe("environment-2");
    expect(workspace.selectedEnvironmentId).toBe("environment-2");

    const next = addTable(workspace, ["id", "name"], [["A2", "Bola"]], "uat.csv");
    expect(next.baselineId).toBe("environment-2");
    expect(next.selectedEnvironmentId).toBe("environment-3");
    expect(next.environments[1]?.name).toBe("Environment 3");
    expect(next.identifierColumn).toBe("id");

    const emptied = removeEnvironment(removeEnvironment(next, "environment-2"), "environment-3");
    expect(emptied.environments).toEqual([]);
    expect(emptied.baselineId).toBeNull();
    expect(emptied.selectedEnvironmentId).toBeNull();
    expect(emptied.identifierColumn).toBeNull();

    // Ids are not reused after the workspace is emptied.
    const restarted = addTable(emptied, ["id", "name"], [["A1", "Ada"]], "fresh.csv");
    expect(restarted.environments[0]?.id).toBe("environment-4");
    expect(restarted.environments[0]?.name).toBe("Environment 4");
  });

  it("getActiveRows returns the same rows when nothing is deleted", () => {
    const workspace = addTable(createEmptyWorkspace(), ["id"], [["A1"], ["A2"]], "dev.csv");
    const environment = requireEnvironment(workspace, "environment-1");
    const active: TableRow[] = getActiveRows(environment);
    expect(active).toBe(environment.rows);
  });
});

describe("replace the selected environment and edit rows", () => {
  it("replaces the table, keeps the name and clears deleted rows", () => {
    let workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name", "extra"],
      [
        ["A1", "Ada", "x"],
        ["A2", "Bola", "y"],
      ],
      "development.csv",
    );
    workspace = addTable(
      workspace,
      ["id", "name"],
      [
        ["A1", "Ada"],
        ["A2", "Bola"],
      ],
      "sit.csv",
    );
    workspace = deleteRowsFromEnvironment(workspace, "environment-2", ["row-2"]);

    const replacement = createTableFromColumns(
      ["id", "name", "status"],
      [
        ["B1", "Chidi", "New"],
        ["B2", "Dami", "New"],
      ],
      "new",
    );
    const result = replaceEnvironmentTable(workspace, "environment-2", replacement, "sit-v2.csv");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const replaced = requireEnvironment(result.workspace, "environment-2");
    expect(replaced.name).toBe("Environment 2");
    expect(replaced.sourceName).toBe("sit-v2.csv");
    expect(replaced.kind).toBe("file");
    expect(replaced.columns).toEqual(["id", "name", "status"]);
    expect(replaced.rows.map((row) => row.id)).toEqual(["new-1", "new-2"]);
    expect(replaced.rows[0]?.cells).toEqual({ id: "B1", name: "Chidi", status: "New" });
    expect(replaced.deletedRowIds).toEqual([]);
    expect(replaced.revision).toBe(1);

    expect(result.workspace.baselineId).toBe("environment-1");
    expect(result.workspace.selectedEnvironmentId).toBe("environment-2");
    expect(requireEnvironment(result.workspace, "environment-1").revision).toBe(0);
  });

  it("rejects a replacement without the identifier column or with repeated identifiers", () => {
    const workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name"],
      [
        ["A1", "Ada"],
        ["A2", "Bola"],
      ],
      "development.csv",
    );

    const missingColumn = replaceEnvironmentTable(
      workspace,
      "environment-1",
      createTableFromColumns(["name"], [["Ada"]]),
      "bad.csv",
    );
    expect(missingColumn).toMatchObject({
      ok: false,
      issues: [{ code: "missing-identifier-column" }],
    });

    const repeated = replaceEnvironmentTable(
      workspace,
      "environment-1",
      createTableFromColumns(
        ["id", "name"],
        [
          ["A1", "Ada"],
          ["A1", "Bola"],
        ],
      ),
      "bad.csv",
    );
    expect(repeated).toMatchObject({
      ok: false,
      issues: [{ code: "duplicate-identifier" }],
    });

    const unknown = replaceEnvironmentTable(
      workspace,
      "missing-environment",
      createTableFromColumns(["id"], [["A1"]]),
      "bad.csv",
    );
    expect(unknown).toMatchObject({
      ok: false,
      issues: [{ code: "import-target" }],
    });
  });

  it("updates one row in place without mutating the previous workspace", () => {
    const workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name", "note"],
      [
        ["A1", "Ada", "x"],
        ["A2", "Bola", "y"],
      ],
      "development.csv",
    );

    const updated = updateRowInEnvironment(workspace, "environment-1", "row-2", {
      id: "A2",
      name: "Bola Updated",
      note: "z",
      extra: "ignored",
    });
    const before = requireEnvironment(workspace, "environment-1");
    const after = requireEnvironment(updated, "environment-1");

    expect(before.rows[1]?.cells).toEqual({ id: "A2", name: "Bola", note: "y" });
    expect(after.rows[0]?.cells).toEqual({ id: "A1", name: "Ada", note: "x" });
    expect(after.rows[1]?.id).toBe("row-2");
    expect(after.rows[1]?.cells).toEqual({ id: "A2", name: "Bola Updated", note: "z" });
    expect(after.revision).toBe(0);

    expect(updateRowInEnvironment(updated, "environment-1", "missing-row", { id: "A3" })).toBe(
      updated,
    );
  });
});

describe("add rows to the selected environment", () => {
  it("appends rows after existing rows and keeps deleted rows and revision", () => {
    let workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name", "note"],
      [
        ["A1", "Ada", "x"],
        ["A2", "Bola", "y"],
      ],
      "development.csv",
    );
    workspace = deleteRowsFromEnvironment(workspace, "environment-1", ["row-1"]);

    // Column order may differ; values are matched by name.
    const first = addRowsToEnvironment(
      workspace,
      "environment-1",
      createTableFromColumns(
        ["name", "id", "note"],
        [
          ["Chidi", "A3", "z"],
          ["Dami", "A4", "w"],
        ],
      ),
      "extra.csv",
    );
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const environment = requireEnvironment(first.workspace, "environment-1");
    expect(environment.name).toBe("Environment 1");
    expect(environment.columns).toEqual(["id", "name", "note"]);
    expect(environment.rows.map((row) => row.id)).toEqual(["row-1", "row-2", "added-3", "added-4"]);
    expect(environment.rows[2]?.cells).toEqual({ id: "A3", name: "Chidi", note: "z" });
    expect(environment.rows[3]?.cells).toEqual({ id: "A4", name: "Dami", note: "w" });
    expect(environment.deletedRowIds).toEqual(["row-1"]);
    expect(environment.sourceName).toBe("development.csv + extra.csv");
    expect(environment.kind).toBe("file");
    expect(environment.revision).toBe(0);

    const second = addRowsToEnvironment(
      first.workspace,
      "environment-1",
      createTableFromColumns(["id", "name", "note"], [["A5", "Efe", "v"]]),
      "more.csv",
    );
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    const after = requireEnvironment(second.workspace, "environment-1");
    expect(after.rows.map((row) => row.id)).toEqual([
      "row-1",
      "row-2",
      "added-3",
      "added-4",
      "added-5",
    ]);
    expect(after.sourceName).toBe("development.csv + extra.csv + more.csv");

    // Adding the same source name again does not repeat the label.
    const repeatedSource = addRowsToEnvironment(
      second.workspace,
      "environment-1",
      createTableFromColumns(["id", "name", "note"], [["A6", "Femi", "u"]]),
      "more.csv",
    );
    expect(repeatedSource.ok).toBe(true);
    if (repeatedSource.ok) {
      expect(requireEnvironment(repeatedSource.workspace, "environment-1").sourceName).toBe(
        "development.csv + extra.csv + more.csv",
      );
    }
  });

  it("rejects files whose columns do not match the selected environment", () => {
    const workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name", "note"],
      [["A1", "Ada", "x"]],
      "development.csv",
    );

    const missing = addRowsToEnvironment(
      workspace,
      "environment-1",
      createTableFromColumns(["id", "name"], [["A2", "Bola"]], "extra"),
      "extra.csv",
    );
    expect(missing).toMatchObject({
      ok: false,
      issues: [{ code: "column-mismatch" }],
    });
    if (!missing.ok) {
      expect(missing.issues[0]?.message).toContain('missing "note"');
    }

    const extra = addRowsToEnvironment(
      workspace,
      "environment-1",
      createTableFromColumns(
        ["id", "name", "note", "status"],
        [["A2", "Bola", "y", "New"]],
        "extra",
      ),
      "extra.csv",
    );
    expect(extra).toMatchObject({
      ok: false,
      issues: [{ code: "column-mismatch" }],
    });
    if (!extra.ok) {
      expect(extra.issues[0]?.message).toContain('extra "status"');
    }
  });

  it("updates rows with existing identifiers, restores deleted rows and appends new rows", () => {
    let workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name"],
      [
        ["A1", "Ada"],
        ["A2", "Bola"],
      ],
      "development.csv",
    );
    workspace = deleteRowsFromEnvironment(workspace, "environment-1", ["row-1"]);

    const result = addRowsToEnvironment(
      workspace,
      "environment-1",
      createTableFromColumns(
        ["id", "name"],
        [
          ["A2", "Bola New"],
          ["A1", "Ada New"],
          ["A3", "Chidi"],
        ],
      ),
      "development-selected-2.csv",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const environment = requireEnvironment(result.workspace, "environment-1");
    expect(environment.rows.map((row) => row.id)).toEqual(["row-1", "row-2", "added-3"]);
    // row-1 was deleted, so adding its identifier restores it in place.
    expect(environment.rows[0]?.cells).toEqual({ id: "A1", name: "Ada New" });
    expect(environment.rows[1]?.cells).toEqual({ id: "A2", name: "Bola New" });
    expect(environment.rows[2]?.cells).toEqual({ id: "A3", name: "Chidi" });
    expect(environment.deletedRowIds).toEqual([]);
    expect(environment.sourceName).toBe("development.csv + development-selected-2.csv");
    expect(environment.revision).toBe(0);
  });

  it("rejects identifiers that repeat in the file and unknown environments", () => {
    const workspace = addTable(
      createEmptyWorkspace(),
      ["id", "name"],
      [
        ["A1", "Ada"],
        ["A2", "Bola"],
      ],
      "development.csv",
    );

    const repeatedInFile = addRowsToEnvironment(
      workspace,
      "environment-1",
      createTableFromColumns(
        ["id", "name"],
        [
          ["A3", "Chidi"],
          ["A3", "Dami"],
        ],
      ),
      "extra.csv",
    );
    expect(repeatedInFile).toMatchObject({
      ok: false,
      issues: [{ code: "duplicate-identifier" }],
    });

    const unknown = addRowsToEnvironment(
      workspace,
      "missing-environment",
      createTableFromColumns(["id", "name"], [["A3", "Chidi"]]),
      "extra.csv",
    );
    expect(unknown).toMatchObject({
      ok: false,
      issues: [{ code: "import-target" }],
    });
  });
});
