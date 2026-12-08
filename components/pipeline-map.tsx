import { BrainCircuit, FileSearch, Globe, ListChecks, ScanEye, Search, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { PIPELINE_STEPS } from "@/lib/labels";
import type { PipelineStepKey, PipelineSteps, StepState } from "@/lib/types";

const ICONS: Record<PipelineStepKey, typeof Globe> = {
  extract: FileSearch,
  sourceInfo: Globe,
  image: ScanEye,
  claims: ListChecks,
  factCheck: ShieldCheck,
  webEvidence: Search,
  synthesize: BrainCircuit,
};

const NODE: Record<StepState, string> = {
  pending: "border-border text-muted-foreground/60 bg-card",
  running: "border-glow text-glow bg-card shadow-[0_0_28px_-6px] shadow-glow/70",
  done: "border-emerald-500 text-white bg-emerald-500",
  skipped: "border-dashed border-border text-muted-foreground/50 bg-card",
  failed: "border-destructive text-white bg-destructive",
};

const STATE_LABEL: Record<StepState, { text: string; className: string }> = {
  pending: { text: "Waiting", className: "text-muted-foreground" },
  running: { text: "Working", className: "font-semibold text-glow" },
  done: { text: "Done", className: "text-emerald-600 dark:text-emerald-400" },
  skipped: { text: "Skipped", className: "text-muted-foreground" },
  failed: { text: "Failed", className: "text-destructive" },
};

/**
 * The checking steps drawn as a row of connected circles. Finished links fill in,
 * and a dot of light travels into the step that is running right now.
 * Shown on wide screens; phones see the list version (PipelineProgress).
 */
export function PipelineMap({ steps, className }: { steps: PipelineSteps; className?: string }) {
  return (
    <ol className={cn("hidden items-start md:flex", className)} aria-label="Verification steps">
      {PIPELINE_STEPS.map((step, index) => {
        const state = steps[step.key] ?? "pending";
        const next = PIPELINE_STEPS[index + 1];
        const nextState = next ? (steps[next.key] ?? "pending") : null;
        const Icon = ICONS[step.key];
        const linkLit = state === "done" || state === "skipped";
        const label = STATE_LABEL[state];

        return (
          <li key={step.key} className="relative flex flex-1 flex-col items-center text-center">
            {/* Link to the next circle */}
            {next && (
              <div className="absolute top-6 left-[calc(50%+30px)] h-0.5 w-[calc(100%-60px)] overflow-hidden rounded-full bg-border">
                <div className={cn("h-full bg-emerald-500 transition-all duration-700", linkLit ? "w-full" : "w-0")} />
                {nextState === "running" && (
                  <span className="absolute top-1/2 size-2 -translate-y-1/2 animate-packet rounded-full bg-glow shadow-[0_0_10px_2px] shadow-glow" />
                )}
              </div>
            )}

            <span
              className={cn(
                "relative flex size-12 items-center justify-center rounded-full border-2 transition-colors duration-500",
                NODE[state],
              )}
            >
              {state === "running" && (
                <span
                  aria-hidden
                  className="absolute -inset-[5px] animate-spin rounded-full border-2 border-glow/15 border-t-glow [animation-duration:1.1s]"
                />
              )}
              <Icon className="size-5" aria-hidden />
            </span>
            <span className={cn("mt-3 px-1 text-xs leading-tight font-medium", (state === "pending" || state === "skipped") && "text-muted-foreground")}>
              {step.label}
            </span>
            <span className={cn("mt-1 text-[11px]", label.className)}>{label.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** One line under the map saying what is happening right now, e.g. "Now: Find the claims". */
export function CurrentStep({ steps, className }: { steps: PipelineSteps; className?: string }) {
  const current = PIPELINE_STEPS.find((s) => steps[s.key] === "running");
  return (
    <p aria-live="polite" className={cn("flex min-h-5 items-center justify-center gap-2 text-center text-sm text-muted-foreground", className)}>
      {current ? (
        <>
          <span className="relative flex size-2 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-glow/60" />
            <span className="relative inline-flex size-2 rounded-full bg-glow" />
          </span>
          <span>
            <span className="font-medium text-foreground">{current.label}:</span> {current.description}
          </span>
        </>
      ) : null}
    </p>
  );
}
