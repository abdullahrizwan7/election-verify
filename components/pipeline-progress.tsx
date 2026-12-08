import { CheckCircle2, Circle, CircleSlash, Loader2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { PIPELINE_STEPS } from "@/lib/labels";
import type { PipelineSteps, StepState } from "@/lib/types";

const STATE_ICON: Record<StepState, { icon: typeof Circle; className: string; label: string }> = {
  pending: { icon: Circle, className: "text-muted-foreground/50", label: "Waiting" },
  running: { icon: Loader2, className: "animate-spin text-glow", label: "In progress" },
  done: { icon: CheckCircle2, className: "text-emerald-500", label: "Done" },
  skipped: { icon: CircleSlash, className: "text-muted-foreground/60", label: "Skipped" },
  failed: { icon: XCircle, className: "text-destructive", label: "Failed" },
};

/** How far the check has got: finished (or skipped) steps out of all steps. */
export function pipelineProgress(steps: PipelineSteps) {
  const finished = PIPELINE_STEPS.filter((s) => steps[s.key] === "done" || steps[s.key] === "skipped").length;
  return {
    finished,
    total: PIPELINE_STEPS.length,
    percent: Math.round((finished / PIPELINE_STEPS.length) * 100),
    running: PIPELINE_STEPS.some((s) => steps[s.key] === "running"),
  };
}

/** The overall progress bar. */
export function ProgressBar({ steps, className }: { steps: PipelineSteps; className?: string }) {
  const { percent, running } = pipelineProgress(steps);
  return (
    <div
      className={cn("relative h-2 overflow-hidden rounded-full bg-muted", className)}
      role="progressbar"
      aria-label="Checking progress"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-glow transition-[width] duration-700"
        style={{ width: `${Math.max(percent, running ? 4 : 0)}%` }}
      />
      {running && <div className="absolute inset-y-0 w-1/4 animate-scan bg-white/40 blur-[2px]" />}
    </div>
  );
}

/**
 * The list of verification steps with a tick, spinner or cross for each.
 * `bar` adds the overall progress bar on top; `compact` hides the step descriptions.
 */
export function PipelineProgress({
  steps,
  compact = false,
  bar = !compact,
  className,
}: {
  steps: PipelineSteps;
  compact?: boolean;
  bar?: boolean;
  className?: string;
}) {
  const { percent, running } = pipelineProgress(steps);

  return (
    <div className={cn("space-y-3", className)}>
      {bar && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{running ? "Checking…" : percent === 100 ? "All steps finished" : "Progress"}</span>
            <span className="tabular-nums">{percent}%</span>
          </div>
          <ProgressBar steps={steps} className="h-1.5" />
        </div>
      )}

      <ol className="space-y-1">
        {PIPELINE_STEPS.map((step) => {
          const state = steps[step.key] ?? "pending";
          const { icon: Icon, className, label } = STATE_ICON[state];
          return (
            <li
              key={step.key}
              className={cn(
                "relative flex gap-3 overflow-hidden rounded-xl px-3 py-2",
                state === "running" && "bg-glow/10 ring-1 ring-glow/30",
                state === "failed" && "bg-destructive/10",
              )}
            >
              <Icon className={cn("relative mt-0.5 size-4 shrink-0", className)} aria-hidden />
              <div className="relative min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={cn("text-sm font-medium", (state === "pending" || state === "skipped") && "text-muted-foreground")}>
                    {step.label}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
                </div>
                {!compact && <p className="text-xs text-muted-foreground">{step.description}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
