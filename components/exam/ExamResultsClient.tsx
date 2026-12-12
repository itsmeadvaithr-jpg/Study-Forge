"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  Flag,
  KeyRound,
  Lightbulb,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { HeaderControls } from "@/components/theme/HeaderControls";
import {
  ApiKeyModal,
  GlassButton,
  GlassCard,
  Skeleton,
  toast,
} from "@/components/ui";
import { getStoredGeminiApiKey, setStoredGeminiApiKey } from "@/lib/ai/apiKey";
import { fetchWithRetry, toFriendlyErrorMessage } from "@/lib/ai/fetch-with-retry";
import type { InsightsResponse } from "@/lib/ai/schemas";
import { storageRepository } from "@/lib/db";
import type { Exam, ExamAttempt, ExamQuestion, Folder } from "@/lib/db/types";
import {
  buildInsightsRequestPayload,
  buildLocalFallbackInsights,
  computeDifficultyStats,
  computeTopicStats,
  gradeExamAttempt,
} from "@/lib/grading/grade-exam";
import { exportExamResultsPdf } from "@/lib/pdf/export-results";
import { cn } from "@/lib/utils";
import { formatElapsedMs } from "./ExamTimer";
import { isQuestionAnswered } from "./QuestionNavigator";
import { ResultsCharts } from "./ResultsCharts";

export interface ExamResultsClientProps {
  examId: string;
  attemptId: string;
}

type ReviewFilter = "all" | "missed" | "flagged" | "short_answer";

function formatTypeLabel(type: ExamQuestion["type"]): string {
  switch (type) {
    case "mcq":
      return "Multiple Choice";
    case "multi_select":
      return "Multi-Select";
    case "true_false":
      return "True / False";
    case "short_answer":
      return "Short Answer";
  }
}

export function ExamResultsClient({
  examId,
  attemptId,
}: ExamResultsClientProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [gradingNow, setGradingNow] = useState(false);
  const [exam, setExam] = useState<Exam | null>(null);
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [folderAttempts, setFolderAttempts] = useState<ExamAttempt[]>([]);
  const [examTitlesById, setExamTitlesById] = useState<Record<string, string>>(
    {}
  );

  const [aiInsights, setAiInsights] = useState<InsightsResponse | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [regradingShortAnswers, setRegradingShortAnswers] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadAndEnsureGraded() {
      try {
        const foundExam = await storageRepository.getExamById(examId);
        if (cancelled) return;

        if (!foundExam) {
          setExam(null);
          setLoading(false);
          return;
        }

        const [attemptsForExam, foundFolder, allFolderExams, allFolderAttempts] =
          await Promise.all([
            storageRepository.getAttemptsByExam(examId),
            storageRepository.getFolderById(foundExam.folderId),
            storageRepository.getExamsByFolder(foundExam.folderId),
            storageRepository.getAttemptsByFolder(foundExam.folderId),
          ]);
        if (cancelled) return;

        const foundAttempt = attemptsForExam.find((a) => a.id === attemptId);
        if (!foundAttempt) {
          setExam(foundExam);
          setAttempt(null);
          setLoading(false);
          return;
        }

        const titleMap: Record<string, string> = {};
        for (const e of allFolderExams) {
          titleMap[e.id] = e.title;
        }

        let activeAttempt = foundAttempt;
        if (
          activeAttempt.score === null ||
          !activeAttempt.gradingFeedback ||
          Object.keys(activeAttempt.gradingFeedback).length === 0
        ) {
          setGradingNow(true);
          const outcome = await gradeExamAttempt(foundExam, activeAttempt.answers);
          if (cancelled) return;
          activeAttempt = {
            ...activeAttempt,
            status: "completed",
            completedAt: activeAttempt.completedAt ?? Date.now(),
            score: outcome.score,
            maxScore: outcome.maxScore,
            gradingFeedback: outcome.gradingFeedback,
          };
          await storageRepository.saveAttempt(activeAttempt);
          setGradingNow(false);

          if (outcome.aiWarning) {
            toast({
              title: "Objective questions graded",
              description: outcome.aiWarning,
              variant: "info",
            });
          }
        }

        if (cancelled) return;
        setExam(foundExam);
        setAttempt(activeAttempt);
        setFolder(foundFolder ?? null);
        setExamTitlesById(titleMap);
        setFolderAttempts(
          allFolderAttempts.map((a) =>
            a.id === activeAttempt.id ? activeAttempt : a
          )
        );
      } catch (err) {
        console.error("Failed to load exam results:", err);
        if (!cancelled) {
          toast({
            title: "Failed to load exam results.",
            variant: "error",
          });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setGradingNow(false);
        }
      }
    }

    void loadAndEnsureGraded();
    return () => {
      cancelled = true;
    };
  }, [examId, attemptId]);

  const topicStats = useMemo(() => {
    if (!exam || !attempt) return [];
    return computeTopicStats(exam, attempt);
  }, [exam, attempt]);

  const difficultyStats = useMemo(() => {
    if (!exam || !attempt) return [];
    return computeDifficultyStats(exam, attempt);
  }, [exam, attempt]);

  const localInsights = useMemo(() => {
    if (!exam || !attempt || topicStats.length === 0) return null;
    return buildLocalFallbackInsights(exam, attempt, topicStats);
  }, [exam, attempt, topicStats]);

  const insights = aiInsights ?? localInsights;
  const insightsSource = aiInsights ? "ai" : "local";

  const handleGenerateAiInsights = useCallback(async () => {
    if (!exam || !attempt) return;
    setLoadingInsights(true);
    try {
      const apiKey = getStoredGeminiApiKey();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey) {
        headers["x-gemini-api-key"] = apiKey;
      }

      const payload = buildInsightsRequestPayload(
        exam,
        attempt,
        topicStats,
        folder?.name
      );

      const response = await fetchWithRetry("/api/insights", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        setApiKeyModalOpen(true);
        return;
      }

      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(
          toFriendlyErrorMessage(err?.error, "Failed to generate AI insights.")
        );
      }

      const data = (await response.json()) as InsightsResponse;
      setAiInsights(data);
      toast({
        title: "AI study insights generated",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Could not generate AI insights",
        description: toFriendlyErrorMessage(
          err,
          "Showing local analysis instead."
        ),
        variant: "error",
      });
    } finally {
      setLoadingInsights(false);
    }
  }, [exam, attempt, topicStats, folder]);

  const handleRegradeShortAnswers = useCallback(async () => {
    if (!exam || !attempt) return;
    setRegradingShortAnswers(true);
    try {
      const outcome = await gradeExamAttempt(exam, attempt.answers);
      if (outcome.aiWarning) {
        if (outcome.aiWarning.toLowerCase().includes("api key")) {
          setApiKeyModalOpen(true);
        }
        toast({
          title: "Short-answer AI grading incomplete",
          description: outcome.aiWarning,
          variant: "info",
        });
        return;
      }

      const updated: ExamAttempt = {
        ...attempt,
        score: outcome.score,
        maxScore: outcome.maxScore,
        gradingFeedback: outcome.gradingFeedback,
      };
      await storageRepository.saveAttempt(updated);
      setAttempt(updated);
      setFolderAttempts((prev) =>
        prev.map((a) => (a.id === updated.id ? updated : a))
      );
      setAiInsights(null);
      toast({
        title: "Short answers graded with AI rubric",
        variant: "success",
      });
    } catch {
      toast({
        title: "Failed to re-grade short answers",
        variant: "error",
      });
    } finally {
      setRegradingShortAnswers(false);
    }
  }, [exam, attempt]);

  const handleExportPdf = useCallback(async () => {
    if (!exam || !attempt) return;
    setExportingPdf(true);
    try {
      await exportExamResultsPdf({
        exam,
        attempt,
        folderName: folder?.name,
        topicStats,
        difficultyStats,
        insights,
      });
      toast({
        title: "PDF results report exported",
        variant: "success",
      });
    } catch (err) {
      console.error("PDF export failed:", err);
      toast({
        title: "Failed to export PDF",
        variant: "error",
      });
    } finally {
      setExportingPdf(false);
    }
  }, [exam, attempt, folder, topicStats, difficultyStats, insights]);

  const handleRetakeExam = useCallback(async () => {
    if (!exam) return;
    const maxScore = exam.questions.reduce((sum, q) => sum + (q.points || 1), 0);
    const fresh: ExamAttempt = {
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
    await storageRepository.saveAttempt(fresh);
    router.push(`/exam/${exam.id}/take`);
  }, [exam, router]);

  const handleLaunchWeakTopicExam = useCallback(() => {
    if (!exam) return;
    const weakNames =
      insights && insights.weakTopics.length > 0
        ? insights.weakTopics.map((w) => w.topic)
        : topicStats
            .filter((t) => t.accuracyPercent < 75 || t.missedCount > 0)
            .map((t) => t.topic);

    const targets =
      weakNames.length > 0
        ? weakNames
        : topicStats.slice(0, 2).map((t) => t.topic);

    const params = new URLSearchParams();
    if (targets.length > 0) {
      params.set("topics", targets.join(","));
    }
    params.set("weakMode", "1");
    router.push(`/exam/${exam.folderId}/setup?${params.toString()}`);
  }, [exam, insights, topicStats, router]);

  const hasShortAnswers = useMemo(
    () => exam?.questions.some((q) => q.type === "short_answer") ?? false,
    [exam]
  );

  const filteredQuestions = useMemo(() => {
    if (!exam || !attempt) return [];
    const flaggedSet = new Set(attempt.flaggedIds ?? []);

    return exam.questions
      .map((q, index) => ({ q, index }))
      .filter(({ q }) => {
        const fb = attempt.gradingFeedback?.[q.id];
        const earned = fb?.score ?? 0;
        const maxPts = fb?.maxScore ?? q.points ?? 1;

        if (reviewFilter === "missed") return earned < maxPts;
        if (reviewFilter === "flagged") return flaggedSet.has(q.id);
        if (reviewFilter === "short_answer") return q.type === "short_answer";
        return true;
      });
  }, [exam, attempt, reviewFilter]);

  if (loading || gradingNow) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-10 w-36 rounded-full" />
        </div>
        <Skeleton className="mb-6 h-44 w-full rounded-[var(--radius-lg)]" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Skeleton className="h-72 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-72 w-full rounded-[var(--radius-lg)]" />
        </div>
      </div>
    );
  }

  if (!exam || !attempt) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4">
        <GlassCard variant="elevated" className="w-full p-8 text-center">
          <FileWarning className="mx-auto mb-4 h-12 w-12 text-[var(--status-warning)]" />
          <h1 className="mb-2 text-xl font-bold text-[var(--text-primary)]">
            Results Not Found
          </h1>
          <p className="mb-6 text-sm text-[var(--text-secondary)]">
            This exam attempt could not be found in your local library.
          </p>
          <Link href="/">
            <GlassButton
              variant="primary"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to Library
            </GlassButton>
          </Link>
        </GlassCard>
      </div>
    );
  }

  const score = attempt.score ?? 0;
  const maxScore = Math.max(1, attempt.maxScore);
  const percentage = Math.round((score / maxScore) * 100);
  const durationMs =
    attempt.completedAt !== null
      ? Math.max(0, attempt.completedAt - attempt.startedAt)
      : 0;
  const answeredCount = exam.questions.filter((q) =>
    isQuestionAnswered(attempt.answers[q.id])
  ).length;
  const flaggedCount = attempt.flaggedIds?.length ?? 0;

  const scoreToneClass =
    percentage >= 75
      ? "text-[var(--status-success)] bg-[var(--status-success-soft)]"
      : percentage >= 50
        ? "text-[var(--status-warning)] bg-[var(--status-warning-soft)]"
        : "text-[var(--status-danger)] bg-[var(--status-danger-soft)]";

  return (
    <div className="min-h-screen pb-16">
      <header className="glass-popup sticky top-0 z-30 border-b border-[var(--glass-border-end)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="focus-ring inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Library</span>
            </Link>
            {folder && (
              <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
                / {folder.name}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={
                exportingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )
              }
              disabled={exportingPdf}
              onClick={handleExportPdf}
            >
              Export PDF
            </GlassButton>
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={handleRetakeExam}
            >
              Retake
            </GlassButton>
            <HeaderControls />
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-7 px-3 py-6 sm:px-6 sm:py-8">
        {/* Hero Score Card */}
        <GlassCard variant="elevated" className="p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary)]">
                  <Award className="h-3.5 w-3.5" />
                  Exam Results &amp; Analytics
                </span>
                <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-1 text-xs font-medium capitalize text-[var(--text-secondary)]">
                  {exam.difficulty} difficulty
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                {exam.title}
              </h1>
              <p className="text-sm text-[var(--text-muted)]">
                Completed{" "}
                {new Date(
                  attempt.completedAt ?? attempt.startedAt
                ).toLocaleString()}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div
                className={cn(
                  "flex flex-col items-center justify-center rounded-2xl px-6 py-4 text-center",
                  scoreToneClass
                )}
              >
                <span className="font-mono text-3xl font-bold tabular-nums sm:text-4xl">
                  {percentage}%
                </span>
                <span className="mt-0.5 font-mono text-xs font-semibold">
                  {score} / {maxScore} pts
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[var(--glass-border-end)] pt-5 sm:grid-cols-4">
            <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
              <div className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {answeredCount}/{exam.questions.length}
              </div>
              <div className="text-xs text-[var(--text-muted)]">Answered</div>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
              <div className="inline-flex items-center gap-1.5 font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                {formatElapsedMs(durationMs)}
              </div>
              <div className="text-xs text-[var(--text-muted)]">Time Spent</div>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
              <div className="font-mono text-lg font-bold tabular-nums text-[var(--status-warning)]">
                {flaggedCount}
              </div>
              <div className="text-xs text-[var(--text-muted)]">Flagged</div>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] p-3.5">
              <div className="font-mono text-lg font-bold tabular-nums text-[var(--accent-primary)]">
                {topicStats.length}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Topics Tested
              </div>
            </div>
          </div>

          {hasShortAnswers && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--glass-bg-subtle)] px-4 py-3">
              <div className="text-xs text-[var(--text-secondary)]">
                Short-answer questions are evaluated using the AI grading rubric.
              </div>
              <div className="flex items-center gap-2">
                <GlassButton
                  variant="ghost"
                  size="sm"
                  leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                  onClick={() => setApiKeyModalOpen(true)}
                >
                  API Key
                </GlassButton>
                <GlassButton
                  variant="secondary"
                  size="sm"
                  leftIcon={
                    regradingShortAnswers ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )
                  }
                  disabled={regradingShortAnswers}
                  onClick={handleRegradeShortAnswers}
                >
                  Re-grade Short Answers
                </GlassButton>
              </div>
            </div>
          )}
        </GlassCard>

        {/* Recharts Visualizations */}
        <ResultsCharts
          exam={exam}
          attempt={attempt}
          topicStats={topicStats}
          difficultyStats={difficultyStats}
          folderAttempts={folderAttempts}
          examTitlesById={examTitlesById}
        />

        {/* Where to Work More — Insights + One-Click Weak-Topic Exam */}
        <GlassCard variant="elevated" className="p-6 sm:p-8">
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <Target className="h-5 w-5 text-[var(--accent-primary)]" />
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Where to Work More
                </h2>
                <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                  {insightsSource === "ai" ? "AI Coaching" : "Local Analysis"}
                </span>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {insights?.overallSummary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <GlassButton
                variant="secondary"
                size="sm"
                leftIcon={
                  loadingInsights ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )
                }
                disabled={loadingInsights}
                onClick={handleGenerateAiInsights}
              >
                {insightsSource === "ai"
                  ? "Refresh AI Insights"
                  : "Generate AI Insights"}
              </GlassButton>
              <GlassButton
                variant="primary"
                size="sm"
                leftIcon={<BookOpen className="h-4 w-4" />}
                onClick={handleLaunchWeakTopicExam}
              >
                Practice Weak Topics
              </GlassButton>
            </div>
          </div>

          {insights && insights.weakTopics.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {insights.weakTopics.map((item) => {
                const priorityClass =
                  item.priority === "high"
                    ? "bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                    : item.priority === "medium"
                      ? "bg-[var(--status-warning-soft)] text-[var(--status-warning)]"
                      : "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]";

                return (
                  <div
                    key={item.topic}
                    className="rounded-[var(--radius-md)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] p-4"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-[var(--text-primary)]">
                        {item.topic}
                      </h3>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">
                          {item.accuracyPercent}%
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase",
                            priorityClass
                          )}
                        >
                          {item.priority}
                        </span>
                      </div>
                    </div>
                    <p className="mb-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.diagnosis}
                    </p>
                    <ul className="space-y-1.5">
                      {item.actionItems.map((action, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs text-[var(--text-muted)]"
                        >
                          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warning)]" />
                          <span>{action}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[var(--radius-md)] bg-[var(--status-success-soft)] p-4 text-sm text-[var(--status-success)]">
              Great work! No weak topics below 75% were detected in this attempt.
            </div>
          )}

          {insights && insights.studyPlan.length > 0 && (
            <div className="mt-5 rounded-[var(--radius-md)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Recommended Study Plan
              </h3>
              <ol className="space-y-1.5 text-sm text-[var(--text-secondary)]">
                {insights.studyPlan.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] font-mono text-xs font-bold text-[var(--accent-primary)]">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </GlassCard>

        {/* Answer Review */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Answer Review
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Detailed grading feedback and explanations for each question
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: `All (${exam.questions.length})` },
                  { id: "missed", label: "Missed / Partial" },
                  { id: "flagged", label: `Flagged (${flaggedCount})` },
                  ...(hasShortAnswers
                    ? [{ id: "short_answer", label: "Short Answer" }]
                    : []),
                ] as Array<{ id: ReviewFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={cn(
                    "focus-ring rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                    reviewFilter === tab.id
                      ? "bg-[var(--accent-primary)] text-white"
                      : "bg-[var(--glass-bg)] text-[var(--text-secondary)] hover:bg-[var(--glass-bg-elevated)]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <GlassCard variant="subtle" className="p-8 text-center">
              <p className="text-sm text-[var(--text-muted)]">
                No questions match the selected filter.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map(({ q, index }) => {
                const fb = attempt.gradingFeedback?.[q.id];
                const earned = fb?.score ?? 0;
                const maxPts = fb?.maxScore ?? q.points ?? 1;
                const isCorrect = earned >= maxPts;
                const isPartial = earned > 0 && earned < maxPts;
                const isFlagged = (attempt.flaggedIds ?? []).includes(q.id);

                const rawAns = attempt.answers[q.id];
                const studentDisplay = Array.isArray(rawAns)
                  ? rawAns.length > 0
                    ? rawAns.join(", ")
                    : "No answer provided"
                  : typeof rawAns === "string" && rawAns.trim()
                    ? rawAns.trim()
                    : "No answer provided";

                const expectedDisplay = Array.isArray(q.correctAnswer)
                  ? q.correctAnswer.join(", ")
                  : q.correctAnswer;

                return (
                  <GlassCard key={q.id} variant="default" className="p-5 sm:p-6">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[var(--text-muted)]">
                          Q{index + 1}
                        </span>
                        <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                          {q.topic}
                        </span>
                        <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-0.5 text-xs capitalize text-[var(--text-muted)]">
                          {q.difficulty}
                        </span>
                        <span className="rounded-full bg-[var(--glass-bg-subtle)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]">
                          {formatTypeLabel(q.type)}
                        </span>
                        {isFlagged && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-warning-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-warning)]">
                            <Flag className="h-3 w-3" />
                            Flagged
                          </span>
                        )}
                      </div>

                      <div
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold",
                          isCorrect
                            ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
                            : isPartial
                              ? "bg-[var(--status-warning-soft)] text-[var(--status-warning)]"
                              : "bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                        )}
                      >
                        {isCorrect ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : isPartial ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {earned} / {maxPts} pts
                        </span>
                      </div>
                    </div>

                    <p className="mb-4 text-sm font-medium leading-relaxed text-[var(--text-primary)] sm:text-base">
                      {q.prompt}
                    </p>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-[var(--radius-md)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] p-3.5">
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Your Answer
                        </div>
                        <div className="text-sm text-[var(--text-primary)]">
                          {studentDisplay}
                        </div>
                      </div>

                      <div className="rounded-[var(--radius-md)] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] p-3.5">
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--status-success)]">
                          {q.type === "short_answer"
                            ? "Model Answer"
                            : "Correct Answer"}
                        </div>
                        <div className="text-sm text-[var(--text-primary)]">
                          {expectedDisplay}
                        </div>
                      </div>
                    </div>

                    {fb?.feedback && (
                      <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--accent-primary-soft)] px-4 py-2.5 text-xs leading-relaxed text-[var(--text-primary)]">
                        <span className="font-semibold">Grading Feedback: </span>
                        {fb.feedback}
                      </div>
                    )}

                    <div className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        Explanation:{" "}
                      </span>
                      {q.explanation}
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <ApiKeyModal
        open={apiKeyModalOpen}
        onClose={() => setApiKeyModalOpen(false)}
        initialValue={getStoredGeminiApiKey()}
        onSave={(key) => {
          setStoredGeminiApiKey(key);
          toast({
            title: "Gemini API key saved",
            variant: "success",
          });
        }}
      />
    </div>
  );
}
