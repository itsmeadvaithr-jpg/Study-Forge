"use client";

import { CheckCircle2, Flag, Send } from "lucide-react";
import { GlassButton, GlassCard } from "@/components/ui";
import type { ExamQuestion } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export interface QuestionNavigatorProps {
  questions: ExamQuestion[];
  currentIndex: number;
  answers: Record<string, string | string[]>;
  flaggedIds: string[];
  onSelectQuestion: (index: number) => void;
  onOpenSubmit: () => void;
  className?: string;
}

export function isQuestionAnswered(
  answer: string | string[] | undefined
): boolean {
  if (Array.isArray(answer)) return answer.length > 0;
  if (typeof answer === "string") return answer.trim().length > 0;
  return false;
}

export function QuestionNavigator({
  questions,
  currentIndex,
  answers,
  flaggedIds,
  onSelectQuestion,
  onOpenSubmit,
  className,
}: QuestionNavigatorProps) {
  const flaggedSet = new Set(flaggedIds);
  const answeredCount = questions.filter((q) =>
    isQuestionAnswered(answers[q.id])
  ).length;
  const flaggedCount = questions.filter((q) => flaggedSet.has(q.id)).length;
  const unansweredCount = questions.length - answeredCount;

  return (
    <GlassCard className={cn("p-4 sm:p-5", className)}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Question Navigator
        </h3>
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          {answeredCount}/{questions.length}
        </span>
      </div>

      {/* Stats */}
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[var(--accent-primary-soft)] px-2 py-1.5">
          <div className="font-mono text-sm font-semibold tabular-nums text-[var(--accent-primary)]">
            {answeredCount}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Answered</div>
        </div>
        <div className="rounded-xl bg-[var(--status-warning-soft)] px-2 py-1.5">
          <div className="font-mono text-sm font-semibold tabular-nums text-[var(--status-warning)]">
            {flaggedCount}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Flagged</div>
        </div>
        <div className="rounded-xl bg-[var(--glass-bg-subtle)] px-2 py-1.5">
          <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text-secondary)]">
            {unansweredCount}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Left</div>
        </div>
      </div>

      {/* Grid */}
      <div
        className="grid grid-cols-5 gap-2"
        role="navigation"
        aria-label="Question navigator"
      >
        {questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const answered = isQuestionAnswered(answers[q.id]);
          const flagged = flaggedSet.has(q.id);

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`Question ${idx + 1}${answered ? ", answered" : ", unanswered"}${flagged ? ", flagged" : ""}`}
              className={cn(
                "focus-ring relative flex h-10 items-center justify-center rounded-xl border font-mono text-xs font-semibold tabular-nums transition-all",
                isCurrent &&
                  "ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]",
                answered
                  ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--glass-bg)] hover:text-[var(--text-primary)]"
              )}
            >
              <span>{idx + 1}</span>
              {flagged && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--status-warning)] text-white shadow-sm"
                >
                  <Flag className="h-2.5 w-2.5 fill-current" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--glass-border-end)] pt-3 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-3 w-3 text-[var(--accent-primary)]" />
          Answered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Flag className="h-3 w-3 text-[var(--status-warning)]" />
          Flagged
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)]" />
          Unanswered
        </span>
      </div>

      <div className="mt-4">
        <GlassButton
          variant="primary"
          size="md"
          className="w-full"
          leftIcon={<Send className="h-4 w-4" />}
          onClick={onOpenSubmit}
        >
          Submit Exam
        </GlassButton>
      </div>
    </GlassCard>
  );
}
