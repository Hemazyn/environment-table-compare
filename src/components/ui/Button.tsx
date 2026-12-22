import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost" | "link";

export type ButtonSize = "xs" | "sm" | "md" | "icon" | "icon-sm";

const BASE_CLASSES =
  "inline-flex cursor-pointer items-center justify-center font-medium transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-brand text-on-brand shadow-xs hover:bg-brand-hover",
  secondary: "border border-line-strong bg-surface text-ink shadow-xs hover:bg-surface-subtle",
  ghost: "text-ink-muted hover:bg-surface-subtle hover:text-ink",
  danger: "bg-danger text-white shadow-xs hover:bg-danger-hover",
  "danger-ghost": "text-danger-ink hover:bg-danger-soft",
  link: "text-brand-ink underline decoration-brand/40 underline-offset-4 hover:decoration-brand",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "h-8 gap-1 rounded-md px-2.5 text-xs",
  sm: "h-9 gap-1.5 rounded-lg px-3 text-sm",
  md: "h-10 gap-2 rounded-lg px-4 text-sm",
  icon: "size-9 rounded-lg p-0",
  "icon-sm": "size-8 rounded-md p-0",
};

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className)}
      {...props}
    />
  );
}
