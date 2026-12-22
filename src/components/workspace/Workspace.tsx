"use client";

import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ConfirmDialog } from "@/components/dialog";
import { Dropdown, type DropdownOption } from "@/components/dropdown";
import { DifferencesView, RecordsView } from "@/components/views";
import { Button, CompareIcon, PanelLeftIcon, SparklesIcon, XIcon } from "@/components/ui";
import { cn } from "@/lib/cn";
import { compareTables } from "@/lib/comparison";
import { parseTableFile } from "@/lib/parsing";
import type {
  Environment,
  ImportFailure,
  ImportTarget,
  ViewMode,
  WorkspaceState,
} from "@/lib/types";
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
import { EmptyLanding } from "./EmptyLanding";
import { EnvironmentSidebar } from "./EnvironmentSidebar";
import { ThemeToggle } from "./ThemeToggle";
import { UndoToast } from "./UndoToast";

type ConfirmRequest =
  { kind: "load-sample" } | { kind: "remove-environment"; environmentId: string; name: string };

interface DeletedBatch {
  batchId: string;
  environmentId: string;
  rowIds: string[];
  message: string;
}

const FILE_ACCEPT =
  ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Browser-only application shell. Files are parsed in memory; nothing is sent
 * to a server. Deletions mark rows as removed in state, so Undo can restore
 * them and the parsed source rows never change.
 */
export function Workspace() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(createEmptyWorkspace);
  const [activeView, setActiveView] = useState<ViewMode>("records");
  const [importFailures, setImportFailures] = useState<ImportFailure[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importTarget, setImportTarget] = useState<ImportTarget>("new");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [identifierError, setIdentifierError] = useState<string[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [lastDeleted, setLastDeleted] = useState<DeletedBatch | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const environmentsToggleRef = useRef<HTMLButtonElement>(null);
  const deleteBatchCounter = useRef(0);
  const recordsTabRef = useRef<HTMLButtonElement>(null);
  const differencesTabRef = useRef<HTMLButtonElement>(null);

  const { environments, baselineId, identifierColumn, selectedEnvironmentId } = workspace;

  const selectedEnvironment = useMemo(
    () =>
      environments.find((environment) => environment.id === selectedEnvironmentId) ??
      environments[0] ??
      null,
    [environments, selectedEnvironmentId],
  );

  const baselineEnvironment = useMemo(
    () =>
      environments.find((environment) => environment.id === baselineId) ?? environments[0] ?? null,
    [environments, baselineId],
  );

  const effectiveImportTarget: ImportTarget =
    importTarget !== "new" && selectedEnvironment ? importTarget : "new";

  const activeIdentifier = identifierColumn ?? selectedEnvironment?.columns[0] ?? "";

  const selectedActiveRows = useMemo(
    () => (selectedEnvironment ? getActiveRows(selectedEnvironment) : []),
    [selectedEnvironment],
  );

  const baselineActiveRows = useMemo(
    () => (baselineEnvironment ? getActiveRows(baselineEnvironment) : []),
    [baselineEnvironment],
  );

  const isBaseline =
    selectedEnvironment !== null &&
    baselineEnvironment !== null &&
    selectedEnvironment.id === baselineEnvironment.id;

  const differences = useMemo(() => {
    if (
      !selectedEnvironment ||
      !baselineEnvironment ||
      activeIdentifier === "" ||
      selectedEnvironment.id === baselineEnvironment.id
    ) {
      return [];
    }
    return compareTables({
      baselineColumns: baselineEnvironment.columns,
      baselineRows: baselineActiveRows,
      environmentColumns: selectedEnvironment.columns,
      environmentRows: selectedActiveRows,
      identifierColumn: activeIdentifier,
    });
  }, [
    activeIdentifier,
    baselineActiveRows,
    baselineEnvironment,
    selectedActiveRows,
    selectedEnvironment,
  ]);

  const commonColumns = useMemo(
    () => getCommonColumns(environments, baselineId),
    [environments, baselineId],
  );

  const baselineOptions: DropdownOption[] = environments.map((environment) => ({
    value: environment.id,
    label: getDisplayName(environment.name),
  }));

  const identifierOptions: DropdownOption[] = commonColumns.map((column) => ({
    value: column,
    label: column,
  }));

  const openFilePicker = () => {
    if (!isImporting) {
      fileInputRef.current?.click();
    }
  };

  const importFiles = async (files: File[]) => {
    if (files.length === 0 || isImporting) {
      return;
    }

    setImportFailures([]);
    setIsImporting(true);

    // Work on a draft so several files are validated in order. New files each
    // become an environment and additions append rows to the selected one.
    let draft = workspace;
    const failures: ImportFailure[] = [];
    const targetEnvironmentId =
      effectiveImportTarget === "new" ? null : (selectedEnvironment?.id ?? null);
    const mode: ImportTarget =
      effectiveImportTarget === "new" || targetEnvironmentId === null
        ? "new"
        : effectiveImportTarget;

    if (mode === "replace" && targetEnvironmentId !== null && files.length > 1) {
      failures.push({
        fileName: `${files.length} files`,
        issues: [
          {
            code: "import-target",
            message:
              "Replacing the selected environment accepts one file at a time. Choose one file, or set Import as to New environment or Add to selected.",
          },
        ],
      });
    } else {
      for (const file of files) {
        const fileName = file.name || "Unnamed file";
        const parsed = await parseTableFile(file);
        if (!parsed.ok) {
          failures.push({ fileName, issues: parsed.issues });
          continue;
        }
        const result =
          mode === "replace" && targetEnvironmentId !== null
            ? replaceEnvironmentTable(draft, targetEnvironmentId, parsed.table, fileName)
            : mode === "add" && targetEnvironmentId !== null
              ? addRowsToEnvironment(draft, targetEnvironmentId, parsed.table, fileName)
              : addImportedTable(draft, parsed.table, fileName);
        if (!result.ok) {
          failures.push({ fileName, issues: result.issues });
          continue;
        }
        draft = result.workspace;
      }
    }

    const changed = draft !== workspace;
    if (changed) {
      setWorkspace(draft);
      setIdentifierError([]);
      if (mode === "replace" && targetEnvironmentId !== null) {
        const replacedEnvironmentId = targetEnvironmentId;
        setLastDeleted((current) =>
          current?.environmentId === replacedEnvironmentId ? null : current,
        );
        setImportTarget("new");
      } else if (workspace.environments.length === 0) {
        setActiveView("records");
      }
    }
    setImportFailures(failures);
    setIsImporting(false);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void importFiles(files);
  };

  const handleSelectEnvironment = (environmentId: string) => {
    setWorkspace((current) => selectEnvironment(current, environmentId));
    setIdentifierError([]);
    setImportTarget("new");
  };

  const handleRenameEnvironment = (environmentId: string, name: string) => {
    setWorkspace((current) => renameEnvironment(current, environmentId, name));
  };

  const handleBaselineChange = (nextBaselineId: string) => {
    setWorkspace((current) => setBaseline(current, nextBaselineId));
    setIdentifierError([]);
  };

  const handleIdentifierChange = (column: string) => {
    const result = setIdentifierColumn(workspace, column);
    if (result.ok) {
      setWorkspace(result.workspace);
      setIdentifierError([]);
    } else {
      setIdentifierError(result.issues.map((issue) => issue.message));
    }
  };

  const loadSample = () => {
    setWorkspace(createSampleWorkspace());
    setImportFailures([]);
    setIdentifierError([]);
    setImportTarget("new");
    setConfirmRequest(null);
    setLastDeleted(null);
    setActiveView("records");
  };

  const requestLoadSample = () => {
    if (workspace.environments.length === 0) {
      loadSample();
    } else {
      setConfirmRequest({ kind: "load-sample" });
    }
  };

  const requestRemoveEnvironment = (environment: Environment) => {
    setConfirmRequest({
      kind: "remove-environment",
      environmentId: environment.id,
      name: getDisplayName(environment.name),
    });
  };

  const handleConfirm = () => {
    if (!confirmRequest) {
      return;
    }
    if (confirmRequest.kind === "load-sample") {
      loadSample();
      return;
    }

    const { environmentId } = confirmRequest;
    setWorkspace((current) => removeEnvironment(current, environmentId));
    setIdentifierError([]);
    setImportTarget("new");
    setConfirmRequest(null);
    setLastDeleted((current) => (current?.environmentId === environmentId ? null : current));
  };

  const handleDeleteRows = (rowIds: string[]) => {
    if (!selectedEnvironment) {
      return;
    }
    const activeIds = new Set(selectedActiveRows.map((row) => row.id));
    const validIds = rowIds.filter((rowId) => activeIds.has(rowId));
    if (validIds.length === 0) {
      return;
    }

    deleteBatchCounter.current += 1;
    const environmentName = getDisplayName(selectedEnvironment.name);
    setWorkspace((current) => deleteRowsFromEnvironment(current, selectedEnvironment.id, validIds));
    setLastDeleted({
      batchId: `delete-batch-${deleteBatchCounter.current}`,
      environmentId: selectedEnvironment.id,
      rowIds: validIds,
      message: `Deleted ${validIds.length} ${validIds.length === 1 ? "row" : "rows"} from ${environmentName}.`,
    });
  };

  const handleUndo = () => {
    if (!lastDeleted) {
      return;
    }
    const batch = lastDeleted;
    if (workspace.environments.some((environment) => environment.id === batch.environmentId)) {
      setWorkspace((current) =>
        restoreRowsToEnvironment(current, batch.environmentId, batch.rowIds),
      );
    }
    setLastDeleted(null);
  };

  const handleEditRow = (rowId: string, cells: Record<string, string>) => {
    if (!selectedEnvironment) {
      return;
    }
    setWorkspace((current) =>
      updateRowInEnvironment(current, selectedEnvironment.id, rowId, cells),
    );
  };

  const handleCollapseSidebar = () => {
    setIsSidebarCollapsed(true);
    window.setTimeout(() => environmentsToggleRef.current?.focus(), 0);
  };

  const focusTab = (view: ViewMode) => {
    setActiveView(view);
    const target = view === "records" ? recordsTabRef.current : differencesTabRef.current;
    target?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowUp"
    ) {
      event.preventDefault();
      focusTab(activeView === "records" ? "differences" : "records");
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab("records");
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab("differences");
    }
  };

  let confirmTitle = "";
  let confirmDescription: ReactNode = null;
  let confirmLabel = "";

  if (confirmRequest?.kind === "load-sample") {
    confirmTitle = "Replace with sample data?";
    confirmLabel = "Load sample data";
    confirmDescription =
      "This replaces the current environments with three sample environments of 500 rows each. Rows deleted in this session will be discarded. This cannot be undone.";
  } else if (confirmRequest?.kind === "remove-environment") {
    confirmTitle = `Remove ${confirmRequest.name}?`;
    confirmLabel = "Remove environment";
    confirmDescription = `Remove “${confirmRequest.name}” from this comparison? Rows deleted in this session for this environment will also be discarded. This cannot be undone.`;
  }

  const hasWorkspaceData =
    selectedEnvironment !== null && baselineEnvironment !== null && activeIdentifier !== "";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand shadow-sm">
              <CompareIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight text-ink sm:text-base">
                Environment Table Compare
              </h1>
              <p className="hidden text-xs text-ink-muted sm:block">
                Compare table exports, all in your browser
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              ref={environmentsToggleRef}
              variant="secondary"
              size="sm"
              onClick={() => setIsSidebarCollapsed((current) => !current)}
              aria-label={
                isSidebarCollapsed ? "Show environments panel" : "Hide environments panel"
              }
              aria-expanded={!isSidebarCollapsed}
              aria-controls="environments-panel"
              title={isSidebarCollapsed ? "Show environments panel" : "Hide environments panel"}
            >
              <PanelLeftIcon className="size-4" />
              <span className="hidden lg:inline">Environments</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={requestLoadSample}
              disabled={isImporting}
            >
              <SparklesIcon className="size-4" />
              <span className="hidden sm:inline">Load sample data</span>
              <span className="sm:hidden">Sample</span>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div
          className={cn(
            "grid items-start gap-6",
            !isSidebarCollapsed &&
              "lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]",
          )}
        >
          <div id="environments-panel" hidden={isSidebarCollapsed} className="min-w-0">
            <EnvironmentSidebar
              environments={environments}
              selectedEnvironmentId={selectedEnvironment?.id ?? null}
              baselineId={baselineEnvironment?.id ?? null}
              importTarget={effectiveImportTarget}
              importFailures={importFailures}
              isImporting={isImporting}
              onImportTargetChange={setImportTarget}
              onCollapse={handleCollapseSidebar}
              onBrowse={openFilePicker}
              onDropFiles={(files) => void importFiles(files)}
              onSelectEnvironment={handleSelectEnvironment}
              onRenameEnvironment={handleRenameEnvironment}
              onRequestRemoveEnvironment={requestRemoveEnvironment}
              onDismissImportFailures={() => setImportFailures([])}
            />
          </div>

          <div className="min-w-0">
            {isSidebarCollapsed ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 shadow-xs">
                <p className="text-xs text-ink-muted">
                  Environments panel hidden ·{" "}
                  <span className="font-semibold text-ink">{environments.length}</span>{" "}
                  {environments.length === 1 ? "environment" : "environments"}
                </p>
                <Button variant="secondary" size="sm" onClick={() => setIsSidebarCollapsed(false)}>
                  <PanelLeftIcon className="size-4" />
                  Show environments
                </Button>
              </div>
            ) : null}

            {hasWorkspaceData ? (
              <div className="space-y-4">
                <section
                  aria-labelledby="setup-heading"
                  className="rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5"
                >
                  <div>
                    <h2 id="setup-heading" className="text-sm font-semibold text-ink">
                      Comparison setup
                    </h2>
                    <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                      Choose the baseline and the column that identifies each row.
                    </p>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Dropdown
                      label="Baseline environment"
                      value={baselineEnvironment.id}
                      options={baselineOptions}
                      onChange={handleBaselineChange}
                      className="w-full"
                    />
                    <Dropdown
                      label="Identifier column"
                      value={activeIdentifier}
                      options={identifierOptions}
                      onChange={handleIdentifierChange}
                      placeholder="Choose a column"
                      className="w-full"
                    />
                  </div>

                  {identifierError.length > 0 ? (
                    <div
                      role="alert"
                      className="mt-3 rounded-xl border border-danger-border bg-danger-soft p-3 text-sm text-danger-ink"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold tracking-wide uppercase">
                          Could not use that identifier column
                        </p>
                        <button
                          type="button"
                          onClick={() => setIdentifierError([])}
                          aria-label="Dismiss identifier error"
                          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-danger-border/30 focus-visible:ring-2 focus-visible:ring-focus"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5">
                        {identifierError.map((message, index) => (
                          <li key={`${message}-${index}`}>{message}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <p className="mt-2.5 text-xs leading-5 text-ink-subtle">
                    Rows are matched across environments by this column. Every environment must have
                    the column, with no empty or repeated values.
                  </p>
                </section>

                <div>
                  <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line">
                    <div role="tablist" aria-label="Table views" className="flex gap-1">
                      <button
                        ref={recordsTabRef}
                        id="records-tab"
                        type="button"
                        role="tab"
                        aria-selected={activeView === "records"}
                        aria-controls="records-panel"
                        tabIndex={activeView === "records" ? 0 : -1}
                        onClick={() => setActiveView("records")}
                        onKeyDown={handleTabKeyDown}
                        className={cn(
                          "-mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          activeView === "records"
                            ? "border-brand text-brand-ink"
                            : "border-transparent text-ink-muted hover:text-ink",
                        )}
                      >
                        Records
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            activeView === "records"
                              ? "bg-brand-soft text-brand-ink"
                              : "bg-surface-subtle text-ink-muted",
                          )}
                        >
                          {selectedActiveRows.length}
                        </span>
                      </button>
                      <button
                        ref={differencesTabRef}
                        id="differences-tab"
                        type="button"
                        role="tab"
                        aria-selected={activeView === "differences"}
                        aria-controls="differences-panel"
                        tabIndex={activeView === "differences" ? 0 : -1}
                        onClick={() => setActiveView("differences")}
                        onKeyDown={handleTabKeyDown}
                        className={cn(
                          "-mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          activeView === "differences"
                            ? "border-brand text-brand-ink"
                            : "border-transparent text-ink-muted hover:text-ink",
                        )}
                      >
                        Differences
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            activeView === "differences"
                              ? "bg-brand-soft text-brand-ink"
                              : "bg-surface-subtle text-ink-muted",
                          )}
                        >
                          {differences.length}
                        </span>
                      </button>
                    </div>

                    <p className="pb-2 text-xs text-ink-muted">
                      Viewing{" "}
                      <span className="font-semibold text-ink">
                        {getDisplayName(selectedEnvironment.name)}
                      </span>
                      {isBaseline ? " · baseline" : ""}
                    </p>
                  </div>

                  <div className="mt-4">
                    <div
                      id="records-panel"
                      role="tabpanel"
                      aria-labelledby="records-tab"
                      hidden={activeView !== "records"}
                    >
                      <RecordsView
                        key={`records:${selectedEnvironment.id}:${selectedEnvironment.revision}:${activeIdentifier}`}
                        environment={selectedEnvironment}
                        rows={selectedActiveRows}
                        baselineRows={baselineActiveRows}
                        differences={differences}
                        identifierColumn={activeIdentifier}
                        isBaseline={isBaseline}
                        onDeleteRows={handleDeleteRows}
                        onEditRow={handleEditRow}
                      />
                    </div>
                    <div
                      id="differences-panel"
                      role="tabpanel"
                      aria-labelledby="differences-tab"
                      hidden={activeView !== "differences"}
                    >
                      <DifferencesView
                        key={`differences:${selectedEnvironment.id}:${selectedEnvironment.revision}:${baselineEnvironment.id}:${baselineEnvironment.revision}:${activeIdentifier}`}
                        baselineName={getDisplayName(baselineEnvironment.name)}
                        environmentName={getDisplayName(selectedEnvironment.name)}
                        baselineColumns={baselineEnvironment.columns}
                        environmentColumns={selectedEnvironment.columns}
                        differences={differences}
                        isBaseline={isBaseline}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyLanding
                onBrowse={openFilePicker}
                onLoadSample={requestLoadSample}
                isImporting={isImporting}
              />
            )}
          </div>
        </div>
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept={FILE_ACCEPT}
        multiple={effectiveImportTarget !== "replace"}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose table files"
        onChange={handleFileInputChange}
      />

      {confirmRequest ? (
        <ConfirmDialog
          open
          title={confirmTitle}
          description={confirmDescription}
          confirmLabel={confirmLabel}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmRequest(null)}
        />
      ) : null}

      {lastDeleted ? (
        <UndoToast
          toastId={lastDeleted.batchId}
          message={lastDeleted.message}
          onUndo={handleUndo}
          onDismiss={() => setLastDeleted(null)}
        />
      ) : null}
    </div>
  );
}
