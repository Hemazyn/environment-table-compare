"use client";

import { useRef, useState, type DragEvent } from "react";
import { Dropdown, type DropdownOption } from "@/components/dropdown";
import {
  AlertTriangleIcon,
  Button,
  ChevronsLeftIcon,
  LockIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Environment, ImportFailure, ImportTarget } from "@/lib/types";
import { getActiveRows, getDisplayName } from "@/lib/workspace";

export interface EnvironmentSidebarProps {
  environments: readonly Environment[];
  selectedEnvironmentId: string | null;
  baselineId: string | null;
  importTarget: ImportTarget;
  importFailures: readonly ImportFailure[];
  isImporting: boolean;
  onImportTargetChange: (target: ImportTarget) => void;
  onCollapse: () => void;
  onBrowse: () => void;
  onDropFiles: (files: File[]) => void;
  onSelectEnvironment: (environmentId: string) => void;
  onRenameEnvironment: (environmentId: string, name: string) => void;
  onRequestRemoveEnvironment: (environment: Environment) => void;
  onDismissImportFailures: () => void;
}

/**
 * Import panel plus the list of environments. A drop or picker choice can add
 * files as new environments, replace the selected environment with one file,
 * or add rows to the selected environment. The panel can be collapsed from its
 * header or from the page header.
 */
export function EnvironmentSidebar({
  environments,
  selectedEnvironmentId,
  baselineId,
  importTarget,
  importFailures,
  isImporting,
  onImportTargetChange,
  onCollapse,
  onBrowse,
  onDropFiles,
  onSelectEnvironment,
  onRenameEnvironment,
  onRequestRemoveEnvironment,
  onDismissImportFailures,
}: EnvironmentSidebarProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  const selectedEnvironment =
    environments.find((environment) => environment.id === selectedEnvironmentId) ?? null;
  const replacingSelected = selectedEnvironment !== null && importTarget === "replace";
  const addingToSelected = selectedEnvironment !== null && importTarget === "add";
  const selectedName = selectedEnvironment ? getDisplayName(selectedEnvironment.name) : "";

  const importTargetOptions: DropdownOption[] = [
    { value: "new", label: "New environment" },
    ...(selectedEnvironment
      ? [
          { value: "replace", label: `Replace selected: ${selectedName}` },
          { value: "add", label: `Add to selected: ${selectedName}` },
        ]
      : []),
  ];

  const dropTitle = replacingSelected
    ? "Drop one file to replace the selected environment"
    : addingToSelected
      ? "Drop files to add or update rows in the selected environment"
      : "Drag files here";
  const dropDescription = replacingSelected
    ? ".csv or .xlsx. The new file replaces its rows, columns and deleted rows."
    : addingToSelected
      ? ".csv or .xlsx. Files must have the same columns. Rows with an existing identifier are updated; new rows go to the end."
      : ".csv or .xlsx. Each file becomes a new environment.";

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) {
      onDropFiles(files);
    }
  };

  return (
    <aside aria-label="Environments and import">
      <div
        aria-busy={isImporting}
        className="rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">Environments</h2>
            <p className="mt-0.5 text-xs leading-5 text-ink-muted">
              Add .csv or .xlsx files as new, replace, or add to the selected environment.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-semibold text-ink-muted">
              {environments.length}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onCollapse}
              aria-label="Collapse environments panel"
              title="Collapse environments panel"
            >
              <ChevronsLeftIcon className="size-4" />
            </Button>
          </div>
        </div>

        {selectedEnvironment ? (
          <div className="mt-3">
            <Dropdown
              label="Import as"
              value={importTarget}
              options={importTargetOptions}
              onChange={(value) =>
                onImportTargetChange(value === "replace" || value === "add" ? value : "new")
              }
              searchable={false}
              className="w-full"
            />
          </div>
        ) : null}

        <div
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "mt-3 rounded-xl border-2 border-dashed p-4 text-center transition-colors",
            isDragging ? "border-brand bg-brand-soft" : "border-line-strong bg-surface-muted",
          )}
        >
          <UploadIcon className="mx-auto size-6 text-brand-ink" />
          <p className="mt-2 text-sm font-medium text-ink">{dropTitle}</p>
          <p className="mt-0.5 text-xs leading-5 text-ink-muted">{dropDescription}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={onBrowse}
            disabled={isImporting}
          >
            {isImporting ? "Reading files…" : replacingSelected ? "Choose a file" : "Choose files"}
          </Button>
        </div>

        {importFailures.length > 0 ? (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-danger-border bg-danger-soft p-3 text-sm text-danger-ink"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
                <AlertTriangleIcon className="size-4" />
                Import failed
              </p>
              <button
                type="button"
                onClick={onDismissImportFailures}
                aria-label="Dismiss import errors"
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-danger-border/30 focus-visible:ring-2 focus-visible:ring-focus"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
            <ul className="mt-2 space-y-2.5">
              {importFailures.map((failure, failureIndex) => (
                <li key={`${failure.fileName}-${failureIndex}`}>
                  <p className="text-xs font-semibold break-all">{failure.fileName}</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-5">
                    {failure.issues.map((issue, issueIndex) => (
                      <li key={`${issue.code}-${issueIndex}`}>{issue.message}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {environments.length > 0 ? (
          <ul className="mt-3 space-y-2.5">
            {environments.map((environment) => {
              const isSelected = environment.id === selectedEnvironmentId;
              const isBaseline = environment.id === baselineId;
              const activeCount = getActiveRows(environment).length;
              const displayName = getDisplayName(environment.name);
              const sourceLabel =
                environment.kind === "sample" ? "Sample data" : environment.sourceName;

              return (
                <li
                  key={environment.id}
                  className={cn(
                    "rounded-xl border p-3 transition-colors",
                    isSelected
                      ? "border-brand bg-brand-soft/50"
                      : "border-line bg-surface hover:border-line-strong",
                  )}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectEnvironment(environment.id)}
                      aria-pressed={isSelected}
                      className="group flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                          isSelected
                            ? "border-brand bg-brand"
                            : "border-line-strong bg-surface group-hover:border-brand",
                        )}
                      >
                        {isSelected ? <span className="size-1.5 rounded-full bg-on-brand" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-ink">
                            {displayName}
                          </span>
                          {isBaseline ? (
                            <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-on-brand uppercase">
                              Baseline
                            </span>
                          ) : null}
                          {isSelected ? (
                            <span className="rounded-full bg-surface-subtle px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-ink-muted uppercase">
                              Viewing
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink-muted">
                          {activeCount} {activeCount === 1 ? "row" : "rows"} · {sourceLabel}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestRemoveEnvironment(environment)}
                      aria-label={`Remove ${displayName}`}
                      title={`Remove ${displayName}`}
                      className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-danger-soft hover:text-danger-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  </div>

                  <div className="mt-2.5">
                    <label htmlFor={`environment-name-${environment.id}`} className="sr-only">
                      Environment name for {displayName}
                    </label>
                    <input
                      id={`environment-name-${environment.id}`}
                      type="text"
                      value={environment.name}
                      onChange={(event) => onRenameEnvironment(environment.id, event.target.value)}
                      onBlur={(event) => {
                        if (event.target.value.trim() === "") {
                          onRenameEnvironment(environment.id, "Untitled environment");
                        }
                      }}
                      maxLength={60}
                      placeholder="Environment name"
                      className="h-8 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-line bg-surface-muted px-3 py-4 text-center text-xs leading-5 text-ink-muted">
            No environments yet. Add a file or load the sample data.
          </p>
        )}

        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-ink-muted">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" />
          Your files stay in this browser. Nothing is uploaded.
        </p>
      </div>
    </aside>
  );
}
