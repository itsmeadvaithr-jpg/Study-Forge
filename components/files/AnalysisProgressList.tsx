"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";
import { GlassCard } from "@/components/ui";
import type {
  AnalysisJobProgress,
  AnalysisStage,
} from "@/lib/store/useStudyFilesStore";
import { cn } from "@/lib/utils";

const STAGES: Array<{ key: AnalysisStage; label: string }> = [
  { key: "reading", label: "Read" },
  { key: "chunking", label: "Chunk" },
  { key: "analyzing", label: "Analyze" },
  { key: "validating", label: "Save" },
];

function getStageRank(stage: AnalysisStage): number {
  switch (stage) {
    case "reading":
      return 0;
    case "chunking":
      return 1;
    case "analyzing":
      return 2;
    case "validating":
      return 3;
    case "done":
      return 4;
    case "error":
      return -1;
  }
}

export interface AnalysisProgressListProps {
  jobs: AnalysisJobProgress[];
  onDismiss: (jobId: string) => void;
  onClearCompleted: () => void;
}

export function AnalysisProgressList({
  jobs,
  onDismiss,
  onClearCompleted,
}: AnalysisProgressListProps) {
  if (jobs.length === 0) return null;

  const hasFinished = jobs.some(
    (j) => j.stage === "done" || j.stage === "error"
  );

  return (
    <section aria-label="PDF analysis progress" className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Analysis Pipeline ({jobs.length})
        </h3>
        {hasFinished && (
          <button
            type="button"
            onClick={onClearCompleted}
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
          >
            Clear finished
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {jobs.map((job) => {
          const rank = getStageRank(job.stage);
          const isError = job.stage === "error";
          const isDone = job.stage === "done";

          return (
            <GlassCard key={job.jobId} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {isError ? (
                    <AlertCircle
                      className="h-4 w-4 shrink-0 text-[var(--status-danger)]"
                      aria-hidden="true"
                    />
                  ) : isDone ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--status-success)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Loader2
                      className="h-4 w-4 shrink-0 animate-spin text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {job.fileName}
                    </p>
                    <p
                      className={cn(
                        "text-xs",
                        isError
                          ? "text-[var(--status-danger)]"
                          : "text-[var(--text-secondary)]"
                      )}
                    >
                      {job.message}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {job.totalChunks && job.totalChunks > 1 && (
                    <span className="glass-surface-subtle rounded-full px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                      {Math.min((job.chunkIndex ?? 0) + 1, job.totalChunks)}/
                      {job.totalChunks} chunks
                    </span>
                  )}
                  {(isDone || isError) && (
                    <button
                      type="button"
                      onClick={() => onDismiss(job.jobId)}
                      aria-label={`Dismiss ${job.fileName}`}
                      className="focus-ring flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--glass-bg-subtle)]">
                <motion.div
                  className={cn(
                    "h-full rounded-full",
                    isError
                      ? "bg-[var(--status-danger)]"
                      : isDone
                        ? "bg-[var(--status-success)]"
                        : "bg-[var(--accent-primary)]"
                  )}
                  initial={{ width: 0 }}
                  animate={{ width: `${job.progress}%` }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                />
              </div>

              {/* Stage Pills */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {STAGES.map((stage, idx) => {
                  const completed = !isError && rank > idx;
                  const active = !isError && rank === idx;

                  return (
                    <span
                      key={stage.key}
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors",
                        completed
                          ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                          : active
                            ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                            : "bg-[var(--glass-bg-subtle)] text-[var(--text-muted)]"
                      )}
                    >
                      {stage.label}
                    </span>
                  );
                })}
              </div>
            </GlassCard>
          );
        })}
      </div>
    </section>
  );
}
