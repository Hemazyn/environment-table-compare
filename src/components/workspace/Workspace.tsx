"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AlertTriangleIcon, CompareIcon } from "@/components/ui";
import { COMPONENT_LABELS, COMPONENT_TYPES } from "@/lib/constants";
import { compareEnvironments, fetchEnvironments } from "@/lib/api";
import { cn } from "@/lib/cn";
import type {
  CompareSummary,
  ComponentType,
  EnvironmentId,
  EnvironmentOption,
  ProgressStep,
} from "@/lib/types";
import { ComparePanel, type ProgressState } from "./ComparePanel";
import { ComponentResultsView } from "./ComponentResultsView";
import { SummaryCards } from "./SummaryCards";
import { ThemeToggle } from "./ThemeToggle";
import { UndoToast } from "./UndoToast";

interface UndoBatch {
  id: string;
  keys: string[];
  message: string;
}

export function Workspace() {
  const [environments, setEnvironments] = useState<EnvironmentOption[]>([]);
  const [environmentsError, setEnvironmentsError] = useState<string | null>(null);
  const [source, setSource] = useState<EnvironmentId | "">("");
  const [target, setTarget] = useState<EnvironmentId | "">("");
  const [isComparing, setIsComparing] = useState(false);
  const [progressStep, setProgressStep] = useState<ProgressStep | null>(null);
  const [progressState, setProgressState] = useState<ProgressState>("idle");
  const [compareError, setCompareError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CompareSummary | null>(null);
  const [hasResults, setHasResults] = useState(false);
  const [activeComponent, setActiveComponent] = useState<ComponentType>("routines");
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set<string>());
  const [undoBatch, setUndoBatch] = useState<UndoBatch | null>(null);

  const batchCounter = useRef(0);
  const tabRefs = useRef<Partial<Record<ComponentType, HTMLButtonElement | null>>>({});

  useEffect(() => {
    let cancelled = false;
    fetchEnvironments()
      .then((list) => {
        if (!cancelled) {
          setEnvironments(list);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setEnvironmentsError(
            error instanceof Error
              ? error.message
              : "Could not load the environment choices. Please refresh the page.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sourceLabel =
    environments.find((environment) => environment.id === source)?.label ?? source;
  const targetLabel =
    environments.find((environment) => environment.id === target)?.label ?? target;
  const hasDemoData = environments.some((environment) => environment.demo);

  const handleSourceChange = (value: EnvironmentId) => {
    setSource(value);
    if (target === value) {
      setTarget(source === value ? "" : source);
    }
  };

  const handleTargetChange = (value: EnvironmentId) => {
    setTarget(value);
  };

  const handleCompare = async () => {
    if (source === "" || target === "" || source === target || isComparing) {
      return;
    }
    setIsComparing(true);
    setProgressState("running");
    setProgressStep("connecting");
    setCompareError(null);
    setHasResults(false);
    setSummary(null);
    setDismissed(new Set<string>());
    setUndoBatch(null);
    setActiveComponent("routines");

    try {
      const nextSummary = await compareEnvironments(source, target, (step) => {
        setProgressStep(step);
      });
      setSummary(nextSummary);
      setHasResults(true);
      setProgressState("done");
    } catch (error) {
      setProgressState("error");
      setCompareError(
        error instanceof Error ? error.message : "The comparison failed. Please try again.",
      );
    } finally {
      setIsComparing(false);
    }
  };

  const handleSummaryChange = useCallback((nextSummary: CompareSummary) => {
    setSummary(nextSummary);
  }, []);

  const handleDismiss = (keys: string[]) => {
    const validKeys = keys.filter((key) => !dismissed.has(key));
    if (validKeys.length === 0) {
      return;
    }
    batchCounter.current += 1;
    setDismissed((current) => {
      const next = new Set(current);
      validKeys.forEach((key) => next.add(key));
      return next;
    });
    setUndoBatch({
      id: `dismiss-${batchCounter.current}`,
      keys: validKeys,
      message: `Dismissed ${validKeys.length} ${validKeys.length === 1 ? "result" : "results"} from the report. The environments are not changed.`,
    });
  };

  const handleUndo = () => {
    if (!undoBatch) {
      return;
    }
    const keysToRestore = undoBatch.keys;
    setDismissed((current) => {
      const next = new Set(current);
      keysToRestore.forEach((key) => next.delete(key));
      return next;
    });
    setUndoBatch(null);
  };

  const focusTab = (component: ComponentType) => {
    setActiveComponent(component);
    tabRefs.current[component]?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = COMPONENT_TYPES.length;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = COMPONENT_TYPES[(index + 1) % count];
      if (next) {
        focusTab(next);
      }
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      const previous = COMPONENT_TYPES[(index - 1 + count) % count];
      if (previous) {
        focusTab(previous);
      }
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = COMPONENT_TYPES[0];
      if (first) {
        focusTab(first);
      }
    } else if (event.key === "End") {
      event.preventDefault();
      const last = COMPONENT_TYPES[count - 1];
      if (last) {
        focusTab(last);
      }
    }
  };

  const canRenderResults = hasResults && summary !== null && source !== "" && target !== "";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand shadow-sm">
              <CompareIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight text-ink sm:text-base">
                  T24 Environment Compare
                </h1>
                {hasDemoData ? (
                  <span
                    data-testid="demo-badge"
                    title="Results come from the seeded mock connector."
                    className="inline-flex items-center rounded-full border border-warning-border bg-warning-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-warning-ink uppercase"
                  >
                    Demo data
                  </span>
                ) : null}
              </div>
              <p className="hidden text-xs text-ink-muted sm:block">
                Compare T24 components between environments
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {environmentsError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
          >
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <span>{environmentsError}</span>
          </div>
        ) : null}

        <ComparePanel
          environments={environments}
          source={source}
          target={target}
          onSourceChange={handleSourceChange}
          onTargetChange={handleTargetChange}
          onCompare={() => void handleCompare()}
          isComparing={isComparing}
          progressStep={progressStep}
          progressState={progressState}
          error={compareError}
        />

        {canRenderResults ? (
          <>
            <SummaryCards summary={summary} />

            <section
              aria-label="Comparison results"
              className="rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5"
            >
              <div
                role="tablist"
                aria-label="Component types"
                className="flex flex-wrap gap-1 border-b border-line"
              >
                {COMPONENT_TYPES.map((component, index) => {
                  const isActive = activeComponent === component;
                  return (
                    <button
                      key={component}
                      ref={(node) => {
                        tabRefs.current[component] = node;
                      }}
                      id={`tab-${component}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls="results-panel"
                      tabIndex={isActive ? 0 : -1}
                      onClick={() => setActiveComponent(component)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                      className={cn(
                        "-mb-px inline-flex cursor-pointer items-center border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        isActive
                          ? "border-brand text-brand-ink"
                          : "border-transparent text-ink-muted hover:text-ink",
                      )}
                    >
                      {COMPONENT_LABELS[component]}
                    </button>
                  );
                })}
              </div>

              <div
                id="results-panel"
                role="tabpanel"
                aria-labelledby={`tab-${activeComponent}`}
                className="mt-4"
              >
                <ComponentResultsView
                  key={`${activeComponent}:${source}:${target}`}
                  component={activeComponent}
                  source={source}
                  target={target}
                  sourceLabel={sourceLabel}
                  targetLabel={targetLabel}
                  dismissed={dismissed}
                  onSummaryChange={handleSummaryChange}
                  onDismiss={handleDismiss}
                />
              </div>
            </section>
          </>
        ) : null}
      </main>

      {undoBatch ? (
        <UndoToast
          toastId={undoBatch.id}
          message={undoBatch.message}
          onUndo={handleUndo}
          onDismiss={() => setUndoBatch(null)}
        />
      ) : null}
    </div>
  );
}
