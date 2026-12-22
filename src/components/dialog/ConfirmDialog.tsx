"use client";

import { useId, useRef, type ReactNode } from "react";
import { AlertTriangleIcon, Button, XIcon } from "@/components/ui";
import { Modal } from "./Modal";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}

/** Custom confirmation dialog with focus trap, Escape and backdrop close. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  if (!open) {
    return null;
  }

  const iconClasses =
    tone === "danger" ? "bg-danger-soft text-danger-ink" : "bg-brand-soft text-brand-ink";

  return (
    <Modal
      open={open}
      role="alertdialog"
      labelledBy={titleId}
      describedBy={descriptionId}
      onClose={onCancel}
      initialFocusRef={cancelRef}
      panelClassName="max-w-md"
    >
      <div className="flex items-start gap-3.5">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full ${iconClasses}`}
        >
          <AlertTriangleIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold tracking-tight text-ink">
            {title}
          </h2>
          <div id={descriptionId} className="mt-1.5 text-sm leading-6 text-ink-muted">
            {description}
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close dialog"
          className="-mt-1 -mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} variant="secondary" size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} size="sm" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
