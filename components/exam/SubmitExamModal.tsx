"use client";

import { AlertTriangle, CheckCircle2, Flag, Send } from "lucide-react";
import { GlassButton, Modal } from "@/components/ui";

export interface SubmitExamModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onJumpToFirstUnanswered?: () => void;
  onJumpToFirstFlagged?: () => void;
  totalQuestions: number;
  answeredCount: number;
  flaggedCount: number;
  isSubmitting: boolean;
}

export function SubmitExamModal({
  open,
  onClose,
  onConfirm,
  onJumpToFirstUnanswered,
  onJumpToFirstFlagged,
  totalQuestions,
  answeredCount,
  flaggedCount,
  isSubmitting,
}: SubmitExamModalProps) {
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title="Submit Exam"
      description="Review your progress before finishing this attempt."
      className="max-w-md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-[var(--radius-sm)] bg-[var(--accent-primary-soft)] p-3">
            <div className="font-mono text-lg font-bold tabular-nums text-[var(--accent-primary)]">
              {answeredCount}
            </div>
            <div className="text-xs text-[var(--text-muted)]">Answered</div>
          </div>
          <div className="rounded-[var(--radius-sm)] bg-[var(--glass-bg-subtle)] p-3">
            <div className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {unansweredCount}
            </div>
            <div className="text-xs text-[var(--text-muted)]">Unanswered</div>
          </div>
          <div className="rounded-[var(--radius-sm)] bg-[var(--status-warning-soft)] p-3">
            <div className="font-mono text-lg font-bold tabular-nums text-[var(--status-warning)]">
              {flaggedCount}
            </div>
            <div className="text-xs text-[var(--text-muted)]">Flagged</div>
          </div>
        </div>

        {unansweredCount > 0 ? (
          <div className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--status-warning)]/40 bg-[var(--status-warning-soft)] p-3 text-xs text-[var(--text-primary)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
            <div className="flex-1 space-y-1">
              <p className="font-medium">
                You have {unansweredCount} unanswered{" "}
                {unansweredCount === 1 ? "question" : "questions"}.
              </p>
              {onJumpToFirstUnanswered && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToFirstUnanswered();
                  }}
                  className="font-medium text-[var(--accent-primary)] underline-offset-2 hover:underline"
                >
                  Jump to first unanswered question
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--status-success)]/40 bg-[var(--status-success-soft)] p-3 text-xs text-[var(--text-primary)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success)]" />
            <span>All {totalQuestions} questions have been answered.</span>
          </div>
        )}

        {flaggedCount > 0 && onJumpToFirstFlagged && (
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <Flag className="h-3.5 w-3.5 text-[var(--status-warning)]" />
              {flaggedCount} {flaggedCount === 1 ? "question" : "questions"} flagged for review
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpToFirstFlagged();
              }}
              className="font-medium text-[var(--accent-primary)] underline-offset-2 hover:underline"
            >
              Review flagged
            </button>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <GlassButton
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Return to Exam
          </GlassButton>
          <GlassButton
            variant="primary"
            onClick={onConfirm}
            loading={isSubmitting}
            leftIcon={<Send className="h-4 w-4" />}
          >
            Submit Exam
          </GlassButton>
        </div>
      </div>
    </Modal>
  );
}
