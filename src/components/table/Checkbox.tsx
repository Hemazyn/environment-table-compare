"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

export interface CheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  "aria-label": string;
  disabled?: boolean;
  className?: string;
}

/** Native checkbox with an accessible label and an indeterminate state. */
export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  "aria-label": ariaLabel,
  disabled = false,
  className,
}: CheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate && !checked;
    }
  }, [checked, indeterminate]);

  return (
    <input
      ref={inputRef}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      aria-label={ariaLabel}
      className={cn(
        "size-4 cursor-pointer rounded border-line-strong align-middle accent-brand focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    />
  );
}
