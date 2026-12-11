"use client";

import { Check, Flag } from "lucide-react";
import { GlassCard } from "@/components/ui";
import type { ExamQuestion } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export interface QuestionCardProps {
  question: ExamQuestion;
  questionNumber: number;
  totalQuestions: number;
  answer: string | string[] | undefined;
  isFlagged: boolean;
  onAnswerChange: (value: string | string[]) => void;
  onToggleFlag: () => void;
}

const DIFFICULTY_STYLES: Record<ExamQuestion["difficulty"], string> = {
  easy: "bg-[var(--status-success-soft)] text-[var(--status-success)]",
  medium: "bg-[var(--status-warning-soft)] text-[var(--status-warning)]",
  hard: "bg-[var(--status-danger-soft)] text-[var(--status-danger)]",
};

const TYPE_LABELS: Record<ExamQuestion["type"], string> = {
  mcq: "Multiple Choice",
  multi_select: "Multi-Select",
  true_false: "True / False",
  short_answer: "Short Answer",
};

export function QuestionCard({
  question,
  questionNumber,
  totalQuestions,
  answer,
  isFlagged,
  onAnswerChange,
  onToggleFlag,
}: QuestionCardProps) {
  const options =
    question.type === "true_false"
      ? question.options && question.options.length >= 2
        ? question.options
        : ["True", "False"]
      : question.options ?? [];

  const handleSingleSelect = (option: string) => {
    onAnswerChange(option);
  };

  const handleMultiToggle = (option: string) => {
    const current = Array.isArray(answer) ? answer : [];
    const exists = current.includes(option);
    const next = exists
      ? current.filter((item) => item !== option)
      : [...current, option];
    onAnswerChange(next);
  };

  const textValue = typeof answer === "string" ? answer : "";
  const wordCount = textValue.trim() ? textValue.trim().split(/\s+/).length : 0;

  return (
    <GlassCard variant="elevated" className="p-5 sm:p-8">
      {/* Meta row */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Question {questionNumber} of {totalQuestions}
          </span>
          <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
            {TYPE_LABELS[question.type]}
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
              DIFFICULTY_STYLES[question.difficulty]
            )}
          >
            {question.difficulty}
          </span>
          <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-0.5 font-mono text-xs text-[var(--text-muted)]">
            {question.points} {question.points === 1 ? "pt" : "pts"}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleFlag}
          aria-pressed={isFlagged}
          className={cn(
            "focus-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
            isFlagged
              ? "border-[var(--status-warning)]/50 bg-[var(--status-warning-soft)] text-[var(--status-warning)]"
              : "border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          )}
        >
          <Flag className={cn("h-3.5 w-3.5", isFlagged && "fill-current")} />
          <span>{isFlagged ? "Flagged" : "Flag"}</span>
          <kbd className="hidden rounded bg-black/10 px-1.5 py-0.5 font-mono text-[10px] dark:bg-white/10 sm:inline">
            F
          </kbd>
        </button>
      </div>

      {/* Topic pill */}
      {question.topic && (
        <div className="mb-3">
          <span className="inline-block rounded-lg bg-[var(--accent-primary-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-primary)]">
            {question.topic}
          </span>
        </div>
      )}

      {/* Prompt */}
      <h2 className="mb-6 whitespace-pre-wrap text-lg font-semibold leading-relaxed text-[var(--text-primary)] sm:text-xl">
        {question.prompt}
      </h2>

      {/* Answer input area */}
      {question.type === "short_answer" ? (
        <div className="space-y-2">
          <label htmlFor={`short-answer-${question.id}`} className="sr-only">
            Your answer
          </label>
          <textarea
            id={`short-answer-${question.id}`}
            rows={6}
            value={textValue}
            onChange={(e) => onAnswerChange(e.target.value)}
            placeholder="Type your response here..."
            className="focus-ring w-full resize-y rounded-[var(--radius-md)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] px-4 py-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:text-base"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>
              Number &amp; arrow shortcuts are paused while typing in this box.
            </span>
            <span className="font-mono tabular-nums">
              {wordCount} {wordCount === 1 ? "word" : "words"} | {textValue.length} chars
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {question.type === "multi_select" && (
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Select all options that apply.
            </p>
          )}
          <div
            role={question.type === "multi_select" ? "group" : "radiogroup"}
            aria-label={`Answer options for question ${questionNumber}`}
            className="space-y-2.5"
          >
            {options.map((option, idx) => {
              const isMulti = question.type === "multi_select";
              const selected = isMulti
                ? Array.isArray(answer) && answer.includes(option)
                : answer === option;
              const shortcutNum = idx + 1;

              return (
                <button
                  key={`${question.id}-opt-${idx}`}
                  type="button"
                  role={isMulti ? "checkbox" : "radio"}
                  aria-checked={selected}
                  onClick={() =>
                    isMulti ? handleMultiToggle(option) : handleSingleSelect(option)
                  }
                  className={cn(
                    "focus-ring group flex w-full items-start gap-3.5 rounded-[var(--radius-md)] border px-4 py-3.5 text-left transition-all",
                    selected
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] shadow-sm"
                      : "border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] hover:border-[var(--accent-primary)]/45 hover:bg-[var(--glass-bg)]"
                  )}
                >
                  {/* Keycap badge */}
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-semibold transition-colors",
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                        : "border-[var(--glass-border-end)] bg-[var(--glass-bg)] text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                    )}
                  >
                    {shortcutNum <= 4 ? shortcutNum : String.fromCharCode(65 + idx)}
                  </span>

                  {/* Option text */}
                  <span className="flex-1 text-sm leading-relaxed text-[var(--text-primary)] sm:text-base">
                    {option}
                  </span>

                  {/* Selection indicator */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors",
                      isMulti ? "rounded-md" : "rounded-full",
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                        : "border-[var(--text-muted)]/40 bg-transparent"
                    )}
                  >
                    {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </GlassCard>
  );
}
