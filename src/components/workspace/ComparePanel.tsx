import { Dropdown, type DropdownOption } from "@/components/dropdown";
import { AlertTriangleIcon, CheckIcon, CompareIcon } from "@/components/ui";
import { PROGRESS_STEPS, PROGRESS_STEP_LABELS } from "@/lib/constants";
import { cn } from "@/lib/cn";
import type { EnvironmentId, EnvironmentOption, ProgressStep } from "@/lib/types";

export type ProgressState = "idle" | "running" | "done" | "error";

export interface ComparePanelProps {
  environments: EnvironmentOption[];
  source: EnvironmentId | "";
  target: EnvironmentId | "";
  onSourceChange: (value: EnvironmentId) => void;
  onTargetChange: (value: EnvironmentId) => void;
  onCompare: () => void;
  isComparing: boolean;
  progressStep: ProgressStep | null;
  progressState: ProgressState;
  error: string | null;
}

function stepState(
  index: number,
  activeIndex: number,
  progressState: ProgressState,
): "done" | "active" | "pending" {
  if (progressState === "done") {
    return "done";
  }
  if (progressState === "error") {
    return index <= activeIndex ? "done" : "pending";
  }
  if (index < activeIndex) {
    return "done";
  }
  return index === activeIndex ? "active" : "pending";
}

export function ComparePanel({
  environments,
  source,
  target,
  onSourceChange,
  onTargetChange,
  onCompare,
  isComparing,
  progressStep,
  progressState,
  error,
}: ComparePanelProps) {
  const sourceOptions: DropdownOption[] = environments.map((environment) => ({
    value: environment.id,
    label: environment.label,
    hint: environment.demo ? "Demo" : undefined,
    disabled: environment.id === target,
  }));
  const targetOptions: DropdownOption[] = environments.map((environment) => ({
    value: environment.id,
    label: environment.label,
    hint: environment.demo ? "Demo" : undefined,
    disabled: environment.id === source,
  }));

  const canCompare = source !== "" && target !== "" && source !== target && !isComparing;
  const activeIndex = progressStep ? PROGRESS_STEPS.indexOf(progressStep) : -1;
  const showProgress = progressState !== "idle" || isComparing;

  return (
    <section
      aria-labelledby="compare-heading"
      className="rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand shadow-sm">
          <CompareIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="compare-heading" className="text-sm font-semibold text-ink">
            Compare environments
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-ink-muted">
            Choose a source environment and a target environment. The server extracts the T24
            components and compares them.
          </p>
        </div>
      </div>

      <div className="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Dropdown
          label="Source environment"
          value={source}
          options={sourceOptions}
          onChange={(value) => onSourceChange(value as EnvironmentId)}
          placeholder="Choose a source environment"
          searchable={false}
          disabled={isComparing}
          className="w-full"
        />
        <Dropdown
          label="Target environment"
          value={target}
          options={targetOptions}
          onChange={(value) => onTargetChange(value as EnvironmentId)}
          placeholder="Choose a target environment"
          searchable={false}
          disabled={isComparing}
          className="w-full"
        />
        <button
          type="button"
          onClick={onCompare}
          disabled={!canCompare}
          className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-on-brand shadow-xs transition-colors hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CompareIcon className="size-4" />
          {isComparing ? "Comparing…" : "Compare"}
        </button>
      </div>

      {environments.length > 0 && (source === "" || target === "") ? (
        <p className="mt-2 text-xs text-ink-subtle">
          Choose two different environments to start the comparison.
        </p>
      ) : null}

      {showProgress ? (
        <div className="mt-4 rounded-xl border border-line bg-surface-muted p-3">
          <p role="status" aria-live="polite" className="text-xs font-semibold text-ink-muted">
            {progressState === "done"
              ? "Comparison complete"
              : progressState === "error"
                ? "Comparison stopped"
                : "Comparing environments…"}
          </p>
          <ol aria-label="Comparison progress" className="mt-2 grid gap-2 sm:grid-cols-2">
            {PROGRESS_STEPS.map((step, index) => {
              const state = stepState(index, activeIndex, progressState);
              return (
                <li
                  key={step}
                  data-state={state}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs",
                    state === "done"
                      ? "border-success-border bg-success-soft text-success-ink"
                      : state === "active"
                        ? "border-brand bg-brand-soft text-brand-ink"
                        : "border-line bg-surface text-ink-subtle",
                  )}
                >
                  {state === "done" ? (
                    <CheckIcon className="size-3.5" />
                  ) : state === "active" ? (
                    <span
                      aria-hidden="true"
                      className="inline-block size-3.5 animate-spin rounded-full border-2 border-brand/30 border-t-brand"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block size-3.5 rounded-full border border-line-strong"
                    />
                  )}
                  {PROGRESS_STEP_LABELS[step]}
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}
    </section>
  );
}
