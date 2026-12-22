"use client";
import { Button, CompareIcon, SparklesIcon, UploadIcon } from "@/components/ui";

export interface EmptyLandingProps {
  onBrowse: () => void;
  onLoadSample: () => void;
  isImporting: boolean;
}

const STEPS = [
  {
    title: "Add environments",
    description:
      "Choose one .csv or .xlsx export for each environment. Drop files in the panel or use the file picker.",
  },
  {
    title: "Set the baseline",
    description:
      "Pick the baseline environment and the column that identifies each row. Names and values can differ by environment.",
  },
  {
    title: "Review and export",
    description:
      "Open Records or Differences. Delete rows safely, undo a mistake, then export clean CSV or Excel files.",
  },
];

/** First-run guidance shown beside the import panel while no data is loaded. */
export function EmptyLanding({ onBrowse, onLoadSample, isImporting }: EmptyLandingProps) {
  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-linear-to-br from-brand-soft/70 via-surface to-surface p-6 text-ink shadow-xs sm:p-10">
      <div className="max-w-2xl">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand text-on-brand shadow-sm">
          <CompareIcon className="size-6" />
        </span>
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-balance text-ink sm:text-3xl">
          Compare table exports across environments
        </h2>
        <p className="mt-3 text-base leading-7 text-ink-muted">
          Load the same table from development, SIT and UAT. See missing rows, extra rows, changed
          values and column gaps in one place. Everything stays in this browser.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" size="md" onClick={onBrowse} disabled={isImporting}>
            <UploadIcon className="size-4" />
            {isImporting ? "Reading files…" : "Choose .csv or .xlsx files"}
          </Button>
          <Button variant="secondary" size="md" onClick={onLoadSample}>
            <SparklesIcon className="size-4" />
            Load sample data
          </Button>
        </div>
      </div>

      <ol className="mt-8 grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="rounded-2xl border border-line bg-surface/80 p-4 shadow-xs backdrop-blur-sm"
          >
            <span className="inline-flex size-7 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink">
              {index + 1}
            </span>
            <h3 className="mt-2 text-sm font-semibold text-ink">{step.title}</h3>
            <p className="mt-1 text-xs leading-5 text-ink-muted">{step.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
