"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { AlertTriangleIcon, Button, XIcon } from "@/components/ui";
import type { TableRow } from "@/lib/types";
import { Modal } from "./Modal";

export interface EditRowDialogProps {
  environmentName: string;
  columns: readonly string[];
  identifierColumn: string;
  row: TableRow;
  /** Identifiers used by the other active rows. */
  existingIdentifiers: ReadonlySet<string>;
  onSave: (cells: Record<string, string>) => void;
  onCancel: () => void;
}

/**
 * Edit every value of one row in a custom modal form. The identifier must stay
 * non-empty and unique. Saving changes only the in-memory row; the file is not
 * changed. Cancel, Escape and backdrop click close without saving.
 */
export function EditRowDialog({
  environmentName,
  columns,
  identifierColumn,
  row,
  existingIdentifiers,
  onSave,
  onCancel,
}: EditRowDialogProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descriptionId = `${baseId}-description`;
  const firstInputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    columns.forEach((column) => {
      initial[column] = row.cells[column] ?? "";
    });
    return initial;
  });
  const [error, setError] = useState<string | null>(null);

  const originalIdentifier = (row.cells[identifierColumn] ?? "").trim();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const identifier = (values[identifierColumn] ?? "").trim();

    if (identifier === "") {
      setError("The identifier value is required.");
      return;
    }
    if (existingIdentifiers.has(identifier)) {
      setError(`Identifier “${identifier}” is already used by another row. Use a unique value.`);
      return;
    }

    const nextCells: Record<string, string> = {};
    columns.forEach((column) => {
      nextCells[column] = column === identifierColumn ? identifier : (values[column] ?? "");
    });
    onSave(nextCells);
  };

  return (
    <Modal
      open
      role="dialog"
      labelledBy={titleId}
      describedBy={descriptionId}
      onClose={onCancel}
      initialFocusRef={firstInputRef}
      panelClassName="max-w-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold tracking-tight text-ink">
            Edit row
          </h2>
          <p id={descriptionId} className="mt-1 text-sm leading-6 text-ink-muted">
            Update row{" "}
            <span className="font-mono text-xs font-semibold text-ink">
              “{originalIdentifier || "no identifier"}”
            </span>{" "}
            in <span className="font-medium text-ink">{environmentName}</span>. Changes apply to
            this session only; the original file is not changed.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close edit dialog"
          title="Close"
          className="-mt-1 -mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="mt-5 grid max-h-[55vh] gap-4 overflow-y-auto pr-1 sm:grid-cols-2">
          {columns.map((column, index) => {
            const fieldId = `${baseId}-field-${index}`;
            return (
              <div key={column} className="min-w-0">
                <label
                  htmlFor={fieldId}
                  className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-muted"
                >
                  <span className="break-all">{column}</span>
                  {column === identifierColumn ? (
                    <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brand-ink uppercase">
                      Identifier
                    </span>
                  ) : null}
                </label>
                <input
                  ref={index === 0 ? firstInputRef : undefined}
                  id={fieldId}
                  type="text"
                  value={values[column] ?? ""}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setValues((current) => ({ ...current, [column]: nextValue }));
                    if (error) {
                      setError(null);
                    }
                  }}
                  autoComplete="off"
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                />
              </div>
            );
          })}
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft p-3 text-sm text-danger-ink"
          >
            <AlertTriangleIcon className="mt-0.5 size-4" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
