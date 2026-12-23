import { AlertTriangleIcon } from "@/components/ui";
import type { CompareSummary } from "@/lib/types";

export interface SummaryCardsProps {
  summary: CompareSummary;
}

const CARDS: readonly {
  key: keyof CompareSummary;
  label: string;
  className: string;
}[] = [
  {
    key: "matching",
    label: "Matching",
    className: "border-success-border bg-success-soft text-success-ink",
  },
  {
    key: "different",
    label: "Different",
    className: "border-warning-border bg-warning-soft text-warning-ink",
  },
  {
    key: "onlySource",
    label: "Only in source",
    className: "border-danger-border bg-danger-soft text-danger-ink",
  },
  {
    key: "onlyTarget",
    label: "Only in target",
    className: "border-brand/30 bg-brand-soft text-brand-ink",
  },
];

export function SummaryCards({ summary }: SummaryCardsProps) {
  return (
    <section aria-label="Comparison summary" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CARDS.map((card) => (
          <div key={card.key} className={`rounded-2xl border p-4 shadow-xs ${card.className}`}>
            <p className="text-xs font-semibold tracking-wide uppercase">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{summary[card.key]}</p>
          </div>
        ))}
      </div>

      {summary.failed > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger-ink"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Some items could not be extracted.</p>
            <p className="mt-0.5 leading-6">
              {summary.failed} {summary.failed === 1 ? "item is" : "items are"} shown as Extraction
              failed. A failed extraction is never counted as matching.
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
