"use client";

import { useId } from "react";
import { Modal } from "@/components/dialog";
import { AlertTriangleIcon, XIcon } from "@/components/ui";
import { cn } from "@/lib/cn";
import type {
  CheckFinding,
  CheckSeverity,
  DiffKind,
  RecordDetailResponse,
  RoutineDetailResponse,
  TableDetailResponse,
  TableFieldView,
} from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

export type DetailDialogContent =
  | { type: "routine"; data: RoutineDetailResponse }
  | {
      type: "record";
      data: RecordDetailResponse;
      kindLabel?: string;
      findings?: CheckFinding[];
    }
  | { type: "table"; data: TableDetailResponse };

const FINDING_LABELS: Record<CheckSeverity, string> = {
  error: "Error",
  warning: "Warning",
  info: "Note",
};

const FINDING_CLASSES: Record<CheckSeverity, string> = {
  error: "border-danger-border bg-danger-soft text-danger-ink",
  warning: "border-warning-border bg-warning-soft text-warning-ink",
  info: "border-line bg-surface-subtle text-ink-muted",
};

export interface DetailDialogProps {
  content: DetailDialogContent | null;
  loading: boolean;
  error: string | null;
  sourceLabel: string;
  targetLabel: string;
  onClose: () => void;
}

const FIELD_KIND_LABELS: Record<DiffKind, string> = {
  same: "Same",
  different: "Changed",
  "only-source": "Only in source",
  "only-target": "Only in target",
};

const FIELD_KIND_CLASSES: Record<DiffKind, string> = {
  same: "border-line bg-surface-subtle text-ink-muted",
  different: "border-warning-border bg-warning-soft text-warning-ink",
  "only-source": "border-danger-border bg-danger-soft text-danger-ink",
  "only-target": "border-brand/30 bg-brand-soft text-brand-ink",
};

const TABLE_CHANGE_LABELS: Record<string, string> = {
  "missing-in-source": "Missing in source",
  "missing-in-target": "Missing in target",
  type: "Type changed",
  length: "Length changed",
  "value-structure": "Value structure changed",
};

function formatTableField(field: TableFieldView | null): string {
  if (!field) {
    return "—";
  }
  return `${field.type} · length ${field.length} · ${field.valueStructure}`;
}

function FieldCell({ value, highlighted }: { value: string | null; highlighted: boolean }) {
  if (value === null) {
    return <span className="text-ink-subtle italic">Not present</span>;
  }
  return (
    <span
      className={cn(
        "inline-block rounded px-1.5 py-0.5 font-mono text-xs break-all",
        highlighted ? "bg-warning-soft text-warning-ink" : "text-ink",
      )}
    >
      {value === "" ? <span className="text-ink-subtle italic">Empty</span> : value}
    </span>
  );
}

export function DetailDialog({
  content,
  loading,
  error,
  sourceLabel,
  targetLabel,
  onClose,
}: DetailDialogProps) {
  const titleId = useId();
  const open = loading || error !== null || content !== null;
  if (!open) {
    return null;
  }

  const meta = content?.data;
  const title =
    content?.type === "routine"
      ? content.data.name
      : content?.type === "record"
        ? content.data.name
        : content?.type === "table"
          ? content.data.name
          : "Result detail";

  return (
    <Modal open={open} labelledBy={titleId} onClose={onClose} panelClassName="max-w-6xl">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="truncate text-base font-semibold tracking-tight text-ink">
            {title}
          </h2>
          {meta ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-medium">
                {meta.module}
              </span>
              {content?.type === "routine" ? (
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-medium">
                  {content.data.language}
                </span>
              ) : null}
              {content?.type === "record" && content.kindLabel ? (
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-medium">
                  {content.kindLabel}
                </span>
              ) : null}
              <StatusBadge status={meta.status} />
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail"
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      <div className="mt-4 max-h-[70vh] overflow-auto pr-1">
        {loading ? (
          <div role="status" className="flex items-center gap-3 py-10 text-sm text-ink-muted">
            <span
              aria-hidden="true"
              className="inline-block size-5 animate-spin rounded-full border-2 border-line border-t-brand"
            />
            Loading detail…
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-3 text-sm text-danger-ink"
          >
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {content?.type === "routine" && !loading ? (
          <div className="space-y-3">
            {content.data.error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-3 text-sm text-danger-ink"
              >
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{content.data.error}</span>
              </div>
            ) : null}
            {content.data.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <caption className="sr-only">Side-by-side routine source</caption>
                  <thead>
                    <tr>
                      <th
                        colSpan={2}
                        scope="colgroup"
                        className="border-b border-line bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-ink"
                      >
                        Source: {sourceLabel}
                      </th>
                      <th
                        colSpan={2}
                        scope="colgroup"
                        className="border-b border-l border-line bg-success-soft px-3 py-2 text-xs font-semibold text-success-ink"
                      >
                        Target: {targetLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {content.data.rows.map((row, index) => (
                      <tr
                        key={`${index}-${row.sourceLine ?? "x"}-${row.targetLine ?? "y"}`}
                        data-changed={row.changed ? "true" : undefined}
                      >
                        <td
                          className={cn(
                            "w-12 border-b border-line px-2 py-1 text-right align-top font-mono text-ink-subtle select-none",
                            row.changed && "bg-danger-soft/60",
                          )}
                        >
                          {row.sourceLine ?? ""}
                        </td>
                        <td
                          className={cn(
                            "border-b border-line px-3 py-1 align-top font-mono whitespace-pre-wrap",
                            row.changed ? "bg-danger-soft/60" : "text-ink",
                          )}
                        >
                          {row.sourceText ?? ""}
                        </td>
                        <td
                          className={cn(
                            "w-12 border-b border-l border-line px-2 py-1 text-right align-top font-mono text-ink-subtle select-none",
                            row.changed && "bg-success-soft/60",
                          )}
                        >
                          {row.targetLine ?? ""}
                        </td>
                        <td
                          className={cn(
                            "border-b border-line px-3 py-1 align-top font-mono whitespace-pre-wrap",
                            row.changed ? "bg-success-soft/60" : "text-ink",
                          )}
                        >
                          {row.targetText ?? ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-surface-muted px-3 py-6 text-center text-sm text-ink-muted">
                No source lines are available.
              </p>
            )}
          </div>
        ) : null}

        {content?.type === "record" && !loading ? (
          <div className="space-y-3">
            {content.data.error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-3 text-sm text-danger-ink"
              >
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{content.data.error}</span>
              </div>
            ) : null}
            {content.findings ? (
              <section aria-label="Check findings" className="space-y-2">
                <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  Check findings
                </h3>
                {content.findings.length === 0 ? (
                  <p className="rounded-xl border border-line bg-surface-muted px-3 py-3 text-sm text-ink-muted">
                    No checklist findings for this record.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {content.findings.map((finding, index) => (
                      <li
                        key={`${finding.severity}-${index}-${finding.message}`}
                        className={cn(
                          "flex items-start gap-2 rounded-xl border px-3 py-2 text-sm",
                          FINDING_CLASSES[finding.severity],
                        )}
                      >
                        <span className="mt-0.5 shrink-0 rounded-full border border-current/30 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
                          {FINDING_LABELS[finding.severity]}
                        </span>
                        <span>{finding.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <p className="rounded-lg bg-danger-soft px-3 py-2 text-danger-ink">
                Source: {sourceLabel}
              </p>
              <p className="rounded-lg bg-success-soft px-3 py-2 text-success-ink">
                Target: {targetLabel}
              </p>
            </div>
            {content.data.fields.length === 0 ? (
              <p className="rounded-xl border border-line bg-surface-muted px-3 py-6 text-center text-sm text-ink-muted">
                No field values are available.
              </p>
            ) : (
              <ul className="space-y-3">
                {content.data.fields.map((field) => (
                  <li key={field.field} className="rounded-xl border border-line bg-surface-muted">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
                      <span className="font-mono text-xs font-semibold text-ink">
                        {field.field}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          FIELD_KIND_CLASSES[field.kind],
                        )}
                      >
                        {FIELD_KIND_LABELS[field.kind]}
                      </span>
                    </div>
                    <ul className="divide-y divide-line">
                      {field.positions.map((position) => (
                        <li
                          key={`${position.multiValue}-${position.subValue}`}
                          data-changed={position.kind !== "same" ? "true" : undefined}
                          className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] items-start gap-2 px-3 py-2 text-xs"
                        >
                          <span className="font-mono text-[11px] text-ink-subtle">
                            MV {position.multiValue} · SV {position.subValue}
                          </span>
                          <FieldCell
                            value={position.source}
                            highlighted={
                              position.kind === "different" || position.kind === "only-source"
                            }
                          />
                          <FieldCell
                            value={position.target}
                            highlighted={
                              position.kind === "different" || position.kind === "only-target"
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {content?.type === "table" && !loading ? (
          <div className="space-y-3">
            {content.data.error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-3 text-sm text-danger-ink"
              >
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{content.data.error}</span>
              </div>
            ) : null}
            {content.data.rows.length === 0 ? (
              <p className="rounded-xl border border-line bg-surface-muted px-3 py-6 text-center text-sm text-ink-muted">
                No fields are available.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <caption className="sr-only">Side-by-side table structure fields</caption>
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="sticky top-0 border-b border-line bg-surface-muted px-3 py-2 font-semibold text-ink-muted"
                      >
                        Field
                      </th>
                      <th
                        scope="col"
                        className="sticky top-0 border-b border-line bg-danger-soft px-3 py-2 font-semibold text-danger-ink"
                      >
                        Source: {sourceLabel}
                      </th>
                      <th
                        scope="col"
                        className="sticky top-0 border-b border-line bg-success-soft px-3 py-2 font-semibold text-success-ink"
                      >
                        Target: {targetLabel}
                      </th>
                      <th
                        scope="col"
                        className="sticky top-0 border-b border-line bg-surface-muted px-3 py-2 font-semibold text-ink-muted"
                      >
                        Changes
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {content.data.rows.map((row) => (
                      <tr
                        key={row.name}
                        data-changed={row.changes.length > 0 ? "true" : undefined}
                        className={row.changes.length > 0 ? "bg-warning-soft/40" : undefined}
                      >
                        <td className="border-b border-line px-3 py-2 font-mono font-semibold text-ink">
                          {row.name}
                        </td>
                        <td className="border-b border-line px-3 py-2 font-mono text-ink">
                          {formatTableField(row.source)}
                        </td>
                        <td className="border-b border-line px-3 py-2 font-mono text-ink">
                          {formatTableField(row.target)}
                        </td>
                        <td className="border-b border-line px-3 py-2">
                          {row.changes.length === 0 ? (
                            <span className="text-ink-subtle">No change</span>
                          ) : (
                            <span className="flex flex-wrap gap-1">
                              {row.changes.map((change) => (
                                <span
                                  key={change}
                                  className="rounded-full border border-warning-border bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning-ink"
                                >
                                  {TABLE_CHANGE_LABELS[change] ?? change}
                                </span>
                              ))}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
