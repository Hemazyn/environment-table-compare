"use client";

import { useEffect, useRef } from "react";
import { CheckIcon, UndoIcon, XIcon } from "@/components/ui";

export interface UndoToastProps {
  toastId: string;
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}

const AUTO_DISMISS_MS = 8000;

/** Notification shown after a deletion. Undo restores the last deleted rows. */
export function UndoToast({ toastId, message, onUndo, onDismiss }: UndoToastProps) {
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [toastId]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-60 flex justify-center px-4 sm:justify-end sm:px-6">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-50 shadow-2xl"
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-emerald-300"
        >
          <CheckIcon className="size-4" />
        </span>
        <p className="min-w-0 flex-1">{message}</p>
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-sky-300 transition-colors hover:bg-slate-800 hover:text-sky-200 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        >
          <UndoIcon className="size-4" />
          Undo
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        >
          <XIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}
