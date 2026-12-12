"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  Grid2x2,
  Keyboard,
  Loader2,
  RotateCcw,
  Send,
} from "lucide-react";
import { HeaderControls } from "@/components/theme/HeaderControls";
import { GlassButton, GlassCard, Modal, Skeleton, toast } from "@/components/ui";
import { storageRepository } from "@/lib/db";
import type { Exam, ExamAttempt } from "@/lib/db/types";
import { gradeExamAttempt } from "@/lib/grading/grade-exam";
import { ExamTimer, formatElapsedMs } from "./ExamTimer";
import { QuestionCard } from "./QuestionCard";
import { QuestionNavigator, isQuestionAnswered } from "./QuestionNavigator";
import { SubmitExamModal } from "./SubmitExamModal";

export interface ExamTakeClientProps {
  examId: string;
}

type SaveState = "idle" | "saving" | "saved" | "error";

function createFreshAttempt(exam: Exam): ExamAttempt {
  const maxScore = exam.questions.reduce((sum, q) => sum + (q.points || 1), 0);
  return {
    id: crypto.randomUUID(),
    examId: exam.id,
    folderId: exam.folderId,
    answers: {},
    flaggedIds: [],
    currentQuestionIndex: 0,
    score: null,
    maxScore,
    status: "in_progress",
    startedAt: Date.now(),
    completedAt: null,
  };
}

export function ExamTakeClient({ examId }: ExamTakeClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [exam, setExam] = useState<Exam | null>(null);
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const attemptRef = useRef<ExamAttempt | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const submittingRef = useRef(false);

  // Load exam and resume or create in-progress attempt
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const foundExam = await storageRepository.getExamById(examId);
        if (cancelled) return;

        if (!foundExam) {
          setExam(null);
          setLoading(false);
          return;
        }

        const existingAttempts = await storageRepository.getAttemptsByExam(examId);
        if (cancelled) return;

        const inProgress = [...existingAttempts]
          .reverse()
          .find((a) => a.status === "in_progress");

        let activeAttempt: ExamAttempt;
        if (inProgress) {
          activeAttempt = inProgress;
        } else {
          const latestCompleted = [...existingAttempts]
            .reverse()
            .find((a) => a.status === "completed");
          if (latestCompleted) {
            activeAttempt = latestCompleted;
          } else {
            activeAttempt = createFreshAttempt(foundExam);
            await storageRepository.saveAttempt(activeAttempt);
          }
        }

        if (cancelled) return;

        const clampedIndex = Math.min(
          Math.max(0, activeAttempt.currentQuestionIndex ?? 0),
          Math.max(0, foundExam.questions.length - 1)
        );

        attemptRef.current = activeAttempt;
        setExam(foundExam);
        setAttempt(activeAttempt);
        setAnswers(activeAttempt.answers ?? {});
        setFlaggedIds(activeAttempt.flaggedIds ?? []);
        setCurrentIndex(clampedIndex);
        setSaveState("saved");
      } catch (err) {
        console.error("Failed to load exam:", err);
        toast({
          title: "Could not load exam from local storage.",
          variant: "error",
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [examId]);

  // Persist snapshot to IndexedDB
  const persistSnapshot = useCallback(async (snapshot: ExamAttempt) => {
    try {
      await storageRepository.saveAttempt(snapshot);
      setSaveState("saved");
    } catch (err) {
      console.error("Autosave failed:", err);
      setSaveState("error");
    }
  }, []);

  const scheduleAutosave = useCallback(
    (
      nextAnswers: Record<string, string | string[]>,
      nextFlaggedIds: string[],
      nextIndex: number
    ) => {
      const base = attemptRef.current;
      if (!base || base.status === "completed") return;

      const snapshot: ExamAttempt = {
        ...base,
        answers: nextAnswers,
        flaggedIds: nextFlaggedIds,
        currentQuestionIndex: nextIndex,
      };
      attemptRef.current = snapshot;
      setSaveState("saving");

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void persistSnapshot(snapshot);
      }, 250);
    },
    [persistSnapshot]
  );

  // Flush pending autosave on page hide / unmount
  useEffect(() => {
    const flush = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        if (attemptRef.current && attemptRef.current.status === "in_progress") {
          void storageRepository.saveAttempt(attemptRef.current);
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      flush();
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const questions = useMemo(() => exam?.questions ?? [], [exam]);
  const currentQuestion = questions[currentIndex] ?? null;

  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(answers[q.id])).length,
    [questions, answers]
  );

  const handleAnswerChange = useCallback(
    (questionId: string, value: string | string[]) => {
      setAnswers((prev) => {
        const next = { ...prev, [questionId]: value };
        scheduleAutosave(next, flaggedIds, currentIndex);
        return next;
      });
    },
    [flaggedIds, currentIndex, scheduleAutosave]
  );

  const handleToggleFlag = useCallback(
    (questionId: string) => {
      setFlaggedIds((prev) => {
        const exists = prev.includes(questionId);
        const next = exists
          ? prev.filter((id) => id !== questionId)
          : [...prev, questionId];
        scheduleAutosave(answers, next, currentIndex);
        return next;
      });
    },
    [answers, currentIndex, scheduleAutosave]
  );

  const goToQuestion = useCallback(
    (index: number) => {
      if (questions.length === 0) return;
      const clamped = Math.min(Math.max(0, index), questions.length - 1);
      setCurrentIndex(clamped);
      scheduleAutosave(answers, flaggedIds, clamped);
    },
    [questions.length, answers, flaggedIds, scheduleAutosave]
  );

  const submitExam = useCallback(
    async (isAutoSubmit = false) => {
      if (submittingRef.current) return;
      const base = attemptRef.current;
      if (!base || !exam || base.status === "completed") return;

      submittingRef.current = true;
      setIsSubmitting(true);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      try {
        const gradeOutcome = await gradeExamAttempt(exam, answers);

        const completedAttempt: ExamAttempt = {
          ...base,
          answers,
          flaggedIds,
          currentQuestionIndex: currentIndex,
          score: gradeOutcome.score,
          maxScore: gradeOutcome.maxScore,
          gradingFeedback: gradeOutcome.gradingFeedback,
          status: "completed",
          completedAt: Date.now(),
        };

        await storageRepository.saveAttempt(completedAttempt);
        attemptRef.current = completedAttempt;
        setAttempt(completedAttempt);
        setShowSubmitModal(false);
        setShowMobileNav(false);
        setSaveState("saved");

        toast({
          title: isAutoSubmit
            ? "Time is up. Exam submitted and graded."
            : "Exam submitted and graded.",
          description: gradeOutcome.aiWarning,
          variant: isAutoSubmit ? "info" : "success",
        });

        router.push(`/exam/${exam.id}/results/${completedAttempt.id}`);
      } catch (err) {
        console.error("Failed to submit exam:", err);
        toast({
          title: "Failed to submit exam. Please try again.",
          variant: "error",
        });
        submittingRef.current = false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [exam, answers, flaggedIds, currentIndex, router]
  );

  const handleExpire = useCallback(() => {
    void submitExam(true);
  }, [submitExam]);

  const handleRetakeExam = useCallback(async () => {
    if (!exam) return;
    submittingRef.current = false;
    const fresh = createFreshAttempt(exam);
    try {
      await storageRepository.saveAttempt(fresh);
      attemptRef.current = fresh;
      setAttempt(fresh);
      setAnswers({});
      setFlaggedIds([]);
      setCurrentIndex(0);
      setSaveState("saved");
    } catch (err) {
      console.error("Failed to start new attempt:", err);
      toast({
        title: "Could not start a new attempt.",
        variant: "error",
      });
    }
  }, [exam]);

  // Global keyboard shortcuts: 1-4, ArrowLeft/ArrowRight, F
  useEffect(() => {
    if (!exam || !attempt || attempt.status === "completed" || showSubmitModal) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToQuestion(currentIndex - 1);
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToQuestion(currentIndex + 1);
        return;
      }

      const q = questions[currentIndex];
      if (!q) return;

      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        handleToggleFlag(q.id);
        return;
      }

      if (["1", "2", "3", "4"].includes(e.key)) {
        const optIdx = Number(e.key) - 1;
        if (q.type === "short_answer") return;

        const opts =
          q.type === "true_false"
            ? q.options && q.options.length >= 2
              ? q.options
              : ["True", "False"]
            : q.options ?? [];

        const chosen = opts[optIdx];
        if (!chosen) return;

        e.preventDefault();
        if (q.type === "multi_select") {
          const prevArr = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
          const nextArr = prevArr.includes(chosen)
            ? prevArr.filter((v) => v !== chosen)
            : [...prevArr, chosen];
          handleAnswerChange(q.id, nextArr);
        } else {
          handleAnswerChange(q.id, chosen);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    exam,
    attempt,
    showSubmitModal,
    currentIndex,
    questions,
    answers,
    goToQuestion,
    handleToggleFlag,
    handleAnswerChange,
  ]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-10 w-32 rounded-full" />
        </div>
        <Skeleton className="h-96 w-full rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  if (!exam || !attempt) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4">
        <GlassCard variant="elevated" className="w-full p-8 text-center">
          <FileWarning className="mx-auto mb-4 h-12 w-12 text-[var(--status-warning)]" />
          <h1 className="mb-2 text-xl font-bold text-[var(--text-primary)]">
            Exam Not Found
          </h1>
          <p className="mb-6 text-sm text-[var(--text-secondary)]">
            This practice exam does not exist in your local library or may have been deleted.
          </p>
          <Link href="/">
            <GlassButton variant="primary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to Library
            </GlassButton>
          </Link>
        </GlassCard>
      </div>
    );
  }

  // Completed summary view
  if (attempt.status === "completed") {
    const durationMs =
      attempt.completedAt !== null
        ? Math.max(0, attempt.completedAt - attempt.startedAt)
        : 0;
    const completedFlagged = attempt.flaggedIds?.length ?? 0;

    return (
      <div className="min-h-screen">
        <header className="glass-popup sticky top-0 z-30 border-b border-[var(--glass-border-end)]">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-3 py-3 sm:px-6">
            <Link
              href="/"
              className="focus-ring inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Library</span>
            </Link>
            <HeaderControls />
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-2xl px-3 py-12 sm:px-6">
          <GlassCard variant="elevated" className="p-6 text-center sm:p-10">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--status-success-soft)] text-[var(--status-success)]">
              <ClipboardCheck className="h-7 w-7" />
            </div>
            <h1 className="mb-2 text-2xl font-bold text-[var(--text-primary)]">
              Exam Submitted
            </h1>
            <p className="mb-6 text-sm text-[var(--text-secondary)]">
              Your responses for <span className="font-semibold">{exam.title}</span> have been saved locally.
            </p>

            <div className="mb-8 grid grid-cols-3 gap-3">
              <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
                <div className="font-mono text-lg font-bold tabular-nums text-[var(--accent-primary)]">
                  {answeredCount}/{questions.length}
                </div>
                <div className="text-xs text-[var(--text-muted)]">Answered</div>
              </div>
              <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
                <div className="inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                  {formatElapsedMs(durationMs)}
                </div>
                <div className="text-xs text-[var(--text-muted)]">Time Spent</div>
              </div>
              <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
                <div className="font-mono text-lg font-bold tabular-nums text-[var(--status-warning)]">
                  {completedFlagged}
                </div>
                <div className="text-xs text-[var(--text-muted)]">Flagged</div>
              </div>
            </div>

            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Link href={`/exam/${exam.id}/results/${attempt.id}`}>
                <GlassButton variant="primary" className="w-full sm:w-auto">
                  View Results &amp; Analytics
                </GlassButton>
              </Link>
              <GlassButton
                variant="secondary"
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={handleRetakeExam}
              >
                Retake Exam
              </GlassButton>
              <Link href={`/exam/${exam.folderId}/setup`}>
                <GlassButton variant="secondary" className="w-full sm:w-auto">
                  New Exam Setup
                </GlassButton>
              </Link>
              <Link href="/">
                <GlassButton variant="ghost" className="w-full sm:w-auto">
                  Back to Library
                </GlassButton>
              </Link>
            </div>
          </GlassCard>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-14">
      {/* Sticky distraction-free header */}
      <header className="glass-popup sticky top-0 z-30 border-b border-[var(--glass-border-end)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              title="Exit to Library (progress is autosaved)"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </Link>

            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                {exam.title}
              </h1>
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className="font-mono tabular-nums">
                  {answeredCount}/{questions.length} answered
                </span>
                <span aria-hidden="true">|</span>
                <span className="inline-flex items-center gap-1">
                  {saveState === "saving" && (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Saving...</span>
                    </>
                  )}
                  {saveState === "saved" && (
                    <>
                      <CheckCircle2 className="h-3 w-3 text-[var(--status-success)]" />
                      <span>Saved</span>
                    </>
                  )}
                  {saveState === "error" && (
                    <span className="text-[var(--status-danger)]">Save error</span>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <ExamTimer
              timerMinutes={exam.timerMinutes}
              startedAt={attempt.startedAt}
              onExpire={handleExpire}
              disabled={isSubmitting}
            />

            <button
              type="button"
              onClick={() => setShowMobileNav(true)}
              aria-label="Open question navigator"
              className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden"
            >
              <Grid2x2 className="h-4 w-4" />
            </button>

            <HeaderControls />

            <GlassButton
              variant="primary"
              size="sm"
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => setShowSubmitModal(true)}
              className="hidden sm:inline-flex"
            >
              Submit
            </GlassButton>
          </div>
        </div>
      </header>

      {/* Main distraction-free workspace */}
      <main id="main-content" className="mx-auto max-w-6xl px-3 pt-6 sm:px-6 sm:pt-8">
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-[1fr_300px]">
          {/* Single-question column */}
          <div className="min-w-0 space-y-5">
            {currentQuestion && (
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentQuestion.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                >
                  <QuestionCard
                    question={currentQuestion}
                    questionNumber={currentIndex + 1}
                    totalQuestions={questions.length}
                    answer={answers[currentQuestion.id]}
                    isFlagged={flaggedIds.includes(currentQuestion.id)}
                    onAnswerChange={(val) =>
                      handleAnswerChange(currentQuestion.id, val)
                    }
                    onToggleFlag={() => handleToggleFlag(currentQuestion.id)}
                  />
                </motion.div>
              </AnimatePresence>
            )}

            {/* Navigation footer */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <GlassButton
                variant="secondary"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => goToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
              >
                Previous
              </GlassButton>

              <div className="flex items-center gap-2">
                {currentIndex < questions.length - 1 ? (
                  <GlassButton
                    variant="primary"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    onClick={() => goToQuestion(currentIndex + 1)}
                  >
                    Next Question
                  </GlassButton>
                ) : (
                  <GlassButton
                    variant="primary"
                    leftIcon={<Send className="h-4 w-4" />}
                    onClick={() => setShowSubmitModal(true)}
                  >
                    Review &amp; Submit
                  </GlassButton>
                )}
              </div>
            </div>

            {/* Keyboard shortcuts hint bar */}
            <div className="hidden items-center justify-center gap-5 rounded-[var(--radius-md)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] px-4 py-2.5 text-xs text-[var(--text-muted)] sm:flex">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <Keyboard className="h-3.5 w-3.5" />
                Shortcuts:
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">
                  1
                </kbd>
                –
                <kbd className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">
                  4
                </kbd>
                <span>Select option</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">
                  Left
                </kbd>
                /
                <kbd className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">
                  Right
                </kbd>
                <span>Navigate</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">
                  F
                </kbd>
                <span>Flag</span>
              </span>
            </div>
          </div>

          {/* Desktop sticky navigator */}
          <aside className="hidden lg:block">
            <div className="sticky top-20">
              <QuestionNavigator
                questions={questions}
                currentIndex={currentIndex}
                answers={answers}
                flaggedIds={flaggedIds}
                onSelectQuestion={goToQuestion}
                onOpenSubmit={() => setShowSubmitModal(true)}
              />
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile navigator modal */}
      <Modal
        open={showMobileNav}
        onClose={() => setShowMobileNav(false)}
        title="Questions"
        className="max-w-md"
      >
        <QuestionNavigator
          questions={questions}
          currentIndex={currentIndex}
          answers={answers}
          flaggedIds={flaggedIds}
          onSelectQuestion={(idx) => {
            goToQuestion(idx);
            setShowMobileNav(false);
          }}
          onOpenSubmit={() => {
            setShowMobileNav(false);
            setShowSubmitModal(true);
          }}
          className="border-0 bg-transparent p-0 shadow-none"
        />
      </Modal>

      {/* Submit confirmation modal */}
      <SubmitExamModal
        open={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        onConfirm={() => void submitExam(false)}
        onJumpToFirstUnanswered={() => {
          const idx = questions.findIndex((q) => !isQuestionAnswered(answers[q.id]));
          if (idx >= 0) goToQuestion(idx);
        }}
        onJumpToFirstFlagged={() => {
          const idx = questions.findIndex((q) => flaggedIds.includes(q.id));
          if (idx >= 0) goToQuestion(idx);
        }}
        totalQuestions={questions.length}
        answeredCount={answeredCount}
        flaggedCount={flaggedIds.length}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
