import { STATUS_LABELS } from "@/lib/constants";
import { cn } from "@/lib/cn";
import type { ComparisonStatus } from "@/lib/types";

const STATUS_CLASSES: Record<ComparisonStatus, string> = {
  matching: "border-success-border bg-success-soft text-success-ink",
  different: "border-warning-border bg-warning-soft text-warning-ink",
  "only-source": "border-danger-border bg-danger-soft text-danger-ink",
  "only-target": "border-brand/30 bg-brand-soft text-brand-ink",
  "extraction-failed": "border-danger bg-danger text-white",
};

export function StatusBadge({
  status,
  className,
}: {
  status: ComparisonStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        STATUS_CLASSES[status],
        className,
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
