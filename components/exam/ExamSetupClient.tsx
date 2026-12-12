"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  CircleDot,
  Clock,
  FileText,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  ToggleLeft,
  X,
} from "lucide-react";
import type { ExamStreamEvent } from "@/app/api/generate-exam/route";
import { FolderIcon } from "@/components/library/FolderIcon";
import { HeaderControls } from "@/components/theme/HeaderControls";
import {
  GlassButton,
  GlassCard,
  SegmentedControl,
  Skeleton,
  Toggle,
  toast,
  type SegmentedOption,
} from "@/components/ui";
import {
  storageRepository,
  type DifficultyLevel,
  type Exam,
  type Folder,
  type QuestionType,
  type StudyFile,
  type TopicSummary,
} from "@/lib/db";
import { getFolderColorConfig } from "@/lib/folder-theme";
import { fetchWithRetry, toFriendlyErrorMessage } from "@/lib/ai/fetch-with-retry";
import { cn } from "@/lib/utils";

type ExamDifficulty = DifficultyLevel | "mixed";

const DIFFICULTY_OPTIONS: SegmentedOption<ExamDifficulty>[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
  { value: "mixed", label: "Mixed" },
];

const QUESTION_COUNT_PRESETS = [5, 10, 15, 20, 30];
const TIMER_PRESETS = [15, 30, 45, 60, 90];

const QUESTION_TYPE_META: Array<{
  type: QuestionType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: "mcq",
    label: "Multiple Choice",
    description: "Single best answer from 4 options",
    icon: CircleDot,
  },
  {
    type: "multi_select",
    label: "Multi-Select",
    description: "Select all correct options that apply",
    icon: CheckSquare,
  },
  {
    type: "true_false",
    label: "True / False",
    description: "Binary conceptual verification",
    icon: ToggleLeft,
  },
  {
    type: "short_answer",
    label: "Short Answer",
    description: "Open-ended response graded by rubric",
    icon: AlignLeft,
  },
];

interface ExamSetupClientProps {
  examOrFolderId: string;
}

export function ExamSetupClient({ examOrFolderId }: ExamSetupClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const folderIdParam = searchParams.get("folderId");
  const topicsParam = searchParams.get("topics");
  const weakModeParam = searchParams.get("weakMode");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allFolders, setAllFolders] = useState<Folder[]>([]);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [files, setFiles] = useState<StudyFile[]>([]);
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [existingExams, setExistingExams] = useState<Exam[]>([]);

  // Setup state
  const [examTitle, setExamTitle] = useState("");
  const [difficulty, setDifficulty] = useState<ExamDifficulty>("mixed");
  const [questionCount, setQuestionCount] = useState(10);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    "mcq",
    "true_false",
    "short_answer",
  ]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");

  // Custom topic state (useful when no PDFs have been analyzed yet)
  const [showCustomTopicForm, setShowCustomTopicForm] = useState(false);
  const [customTopicTitle, setCustomTopicTitle] = useState("");
  const [customTopicSummary, setCustomTopicSummary] = useState("");
  const [customTopicConcepts, setCustomTopicConcepts] = useState("");

  // Timer state
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timerMinutes, setTimerMinutes] = useState(30);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [draftedCount, setDraftedCount] = useState(0);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generatedExam, setGeneratedExam] = useState<Exam | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setLoadError(null);
      try {
        const folders = await storageRepository.getAllFolders();
        if (cancelled) return;
        setAllFolders(folders);

        let targetFolder: Folder | undefined;
        let sourceExam: Exam | undefined;

        if (examOrFolderId !== "new") {
          sourceExam = await storageRepository.getExamById(examOrFolderId);
          if (sourceExam) {
            targetFolder = folders.find((f) => f.id === sourceExam!.folderId);
          } else {
            targetFolder = folders.find((f) => f.id === examOrFolderId);
          }
        }

        if (!targetFolder && folderIdParam) {
          targetFolder = folders.find((f) => f.id === folderIdParam);
        }

        if (!targetFolder && folders.length > 0 && examOrFolderId === "new") {
          targetFolder = folders[0];
        }

        if (!targetFolder) {
          setFolder(null);
          setLoading(false);
          return;
        }

        const [folderFiles, folderTopics, folderExams] = await Promise.all([
          storageRepository.getFilesByFolder(targetFolder.id),
          storageRepository.getTopicsByFolder(targetFolder.id),
          storageRepository.getExamsByFolder(targetFolder.id),
        ]);

        if (cancelled) return;

        setFolder(targetFolder);
        setFiles(folderFiles);
        setTopics(folderTopics);
        setExistingExams(folderExams);

        if (sourceExam) {
          setExamTitle(`${sourceExam.title} (Copy)`);
          setDifficulty(sourceExam.difficulty);
          setQuestionCount(sourceExam.questionCount);
          setTimerEnabled(sourceExam.timerMinutes !== null);
          setTimerMinutes(sourceExam.timerMinutes ?? 30);

          const typesFromExam = Array.from(
            new Set(sourceExam.questions.map((q) => q.type))
          );
          if (typesFromExam.length > 0) {
            setSelectedTypes(typesFromExam);
          }

          const matchingTopicIds = folderTopics
            .filter((t) =>
              sourceExam!.questions.some((q) => q.topic === t.title)
            )
            .map((t) => t.id);
          setSelectedTopicIds(
            matchingTopicIds.length > 0
              ? matchingTopicIds
              : folderTopics.map((t) => t.id)
          );
        } else {
          const isWeakMode = weakModeParam === "1";
          setExamTitle(
            isWeakMode
              ? `${targetFolder.name} — Weak Topics Practice`
              : `${targetFolder.name} — Practice Exam`
          );

          if (topicsParam) {
            const requested = topicsParam
              .split(",")
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean);
            const matchedIds = folderTopics
              .filter((t) => requested.includes(t.title.toLowerCase()))
              .map((t) => t.id);
            setSelectedTopicIds(
              matchedIds.length > 0
                ? matchedIds
                : folderTopics.map((t) => t.id)
            );
          } else {
            setSelectedTopicIds(folderTopics.map((t) => t.id));
          }
        }

        if (folderTopics.length === 0) {
          setShowCustomTopicForm(true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load folder data from IndexedDB."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, [examOrFolderId, folderIdParam, topicsParam, weakModeParam]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const filteredTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.keyConcepts.some((c) => c.toLowerCase().includes(q))
    );
  }, [topics, topicSearch]);

  const selectedTopics = useMemo(
    () => topics.filter((t) => selectedTopicIds.includes(t.id)),
    [topics, selectedTopicIds]
  );

  const toggleQuestionType = (type: QuestionType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) {
          toast({
            title: "At least one question type required",
            description: "Select another type before deselecting this one.",
            variant: "info",
          });
          return prev;
        }
        return prev.filter((t) => t !== type);
      }
      return [...prev, type];
    });
  };

  const toggleTopic = (topicId: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId]
    );
  };

  const handleAddCustomTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folder) return;

    const title = customTopicTitle.trim();
    const summary = customTopicSummary.trim();
    const concepts = customTopicConcepts
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    if (!title || !summary) {
      toast({
        title: "Topic title and summary required",
        variant: "error",
      });
      return;
    }

    const newTopic: TopicSummary = {
      id: crypto.randomUUID(),
      fileId: "custom",
      folderId: folder.id,
      title,
      summary,
      keyConcepts: concepts.length > 0 ? concepts : [title],
      createdAt: Date.now(),
    };

    try {
      await storageRepository.saveTopics([newTopic]);
      setTopics((prev) => [...prev, newTopic]);
      setSelectedTopicIds((prev) => [...prev, newTopic.id]);
      setCustomTopicTitle("");
      setCustomTopicSummary("");
      setCustomTopicConcepts("");
      setShowCustomTopicForm(false);
      toast({
        title: "Study topic added",
        description: `"${title}" is now available for exam generation.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Could not save topic",
        description: err instanceof Error ? err.message : "IndexedDB error.",
        variant: "error",
      });
    }
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    setProgressMessage("Generation cancelled.");
    toast({
      title: "Exam generation cancelled",
      variant: "info",
    });
  };

  const handleGenerateExam = async () => {
    if (!folder) return;
    if (selectedTopics.length === 0) {
      toast({
        title: "Select at least one topic",
        description: "Choose one or more topics to include in the exam.",
        variant: "error",
      });
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsGenerating(true);
    setGenerationError(null);
    setGeneratedExam(null);
    setProgressPct(5);
    setDraftedCount(0);
    setProgressMessage("Connecting to exam generator...");

    try {
      const apiKey =
        typeof window !== "undefined"
          ? window.localStorage.getItem("study_architect_gemini_api_key")?.trim()
          : "";

      const response = await fetchWithRetry(
        "/api/generate-exam",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { "x-gemini-api-key": apiKey } : {}),
          },
          signal: controller.signal,
          body: JSON.stringify({
            folderName: folder.name,
            title: examTitle.trim() || `${folder.name} — Practice Exam`,
            difficulty,
            questionCount,
            questionTypes: selectedTypes,
            timerMinutes: timerEnabled ? timerMinutes : null,
            topics: selectedTopics.map((t) => ({
              title: t.title,
              summary: t.summary,
              keyConcepts: t.keyConcepts,
              pageRange: t.pageRange,
            })),
          }),
        },
        {
          onRetry: (attempt, _delayMs, reason) => {
            setProgressMessage(`${reason} — retrying (attempt ${attempt})...`);
          },
        }
      );

      if (!response.ok) {
        const errBody = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          toFriendlyErrorMessage(
            errBody?.error || `Exam generation failed (${response.status}).`
          )
        );
      }

      if (!response.body) {
        throw new Error("Streaming response body was empty.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completedPayload: ExamStreamEvent["exam"] | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          let event: ExamStreamEvent;
          try {
            event = JSON.parse(line) as ExamStreamEvent;
          } catch {
            continue;
          }

          if (event.type === "status") {
            if (typeof event.progress === "number") {
              setProgressPct(event.progress);
            }
            if (event.message) {
              setProgressMessage(event.message);
            }
          } else if (event.type === "progress") {
            if (typeof event.progress === "number") {
              setProgressPct(event.progress);
            }
            if (typeof event.generatedCount === "number") {
              setDraftedCount(event.generatedCount);
            }
            if (event.message) {
              setProgressMessage(event.message);
            }
          } else if (event.type === "error") {
            throw new Error(event.error || "Exam generation failed.");
          } else if (event.type === "complete" && event.exam) {
            completedPayload = event.exam;
            setProgressPct(100);
            setProgressMessage("Exam validated and saved.");
          }
        }
      }

      if (!completedPayload) {
        throw new Error("Stream ended before exam generation completed.");
      }

      const relevantFileIds = Array.from(
        new Set(
          selectedTopics
            .map((t) => t.fileId)
            .filter((fid) => fid && fid !== "custom")
        )
      );

      const newExam: Exam = {
        id: crypto.randomUUID(),
        folderId: folder.id,
        title: completedPayload.title,
        fileIds:
          relevantFileIds.length > 0
            ? relevantFileIds
            : files.map((f) => f.id),
        difficulty,
        questionCount: completedPayload.questions.length,
        timerMinutes: timerEnabled ? timerMinutes : null,
        questions: completedPayload.questions,
        createdAt: Date.now(),
      };

      await storageRepository.saveExam(newExam);
      setGeneratedExam(newExam);
      setExistingExams((prev) => [...prev, newExam]);

      toast({
        title: "Practice exam generated",
        description: `${newExam.questions.length} questions saved to ${folder.name}.`,
        variant: "success",
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const message =
        err instanceof Error ? err.message : "Failed to generate exam.";
      setGenerationError(message);
      toast({
        title: "Generation failed",
        description: message,
        variant: "error",
      });
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  const paceMinutes = useMemo(() => {
    if (!timerEnabled || questionCount <= 0) return null;
    return (timerMinutes / questionCount).toFixed(1);
  }, [timerEnabled, timerMinutes, questionCount]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <Skeleton className="h-12 w-64" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <GlassCard variant="elevated" className="p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-danger-soft)] text-[var(--status-danger)]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Unable to load exam setup
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{loadError}</p>
          <Link href="/">
            <GlassButton variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to Library
            </GlassButton>
          </Link>
        </GlassCard>
      </div>
    );
  }

  if (!folder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <GlassCard variant="elevated" className="p-8 space-y-6">
          <div className="flex items-center justify-between">
            <Link href="/">
              <GlassButton
                variant="ghost"
                size="sm"
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Library
              </GlassButton>
            </Link>
            <HeaderControls />
          </div>

          <div className="text-center space-y-2">
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Select a Subject Folder
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {allFolders.length > 0
                ? "Choose a subject folder to configure a practice exam."
                : "Create a subject folder in your library first to organize study materials and exams."}
            </p>
          </div>

          {allFolders.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {allFolders.map((f) => {
                const cfg = getFolderColorConfig(f.color);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => router.push(`/exam/${f.id}/setup`)}
                    className="focus-ring glass-surface flex items-center gap-3 rounded-[16px] p-4 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
                      style={{
                        backgroundColor: cfg.softBg,
                        color: cfg.text,
                        boxShadow: `inset 0 0 0 1px ${cfg.ring}`,
                      }}
                    >
                      <FolderIcon icon={f.icon} className="h-5 w-5" />
                    </div>
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {f.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex justify-center">
              <Link href="/">
                <GlassButton variant="primary">Go to Subject Library</GlassButton>
              </Link>
            </div>
          )}
        </GlassCard>
      </div>
    );
  }

  const folderColor = getFolderColorConfig(folder.color);

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-6 lg:px-8">
      {/* Top Navigation */}
      <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/">
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Library
            </GlassButton>
          </Link>

          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-[11px]"
              style={{
                backgroundColor: folderColor.softBg,
                color: folderColor.text,
                boxShadow: `inset 0 0 0 1px ${folderColor.ring}`,
              }}
            >
              <FolderIcon icon={folder.icon} className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">
                {folder.name}
              </p>
              <h1 className="font-display text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                Exam Setup & Generation
              </h1>
            </div>
          </div>
        </div>

        <HeaderControls />
      </header>

      <main id="main-content" className="grid gap-7 lg:grid-cols-3 lg:items-start">
        {/* Left 2 Columns: Configuration Controls */}
        <div className="space-y-5 lg:col-span-2">
          {/* Exam Title & Difficulty */}
          <GlassCard variant="elevated" className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <SlidersHorizontal
                className="h-4 w-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Exam Parameters</span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="exam-title"
                className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                Exam Title
              </label>
              <input
                id="exam-title"
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                disabled={isGenerating}
                placeholder="Enter a title for this practice exam"
                className="focus-ring glass-surface glass-surface-subtle w-full rounded-[14px] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Difficulty Level
              </span>
              <SegmentedControl
                options={DIFFICULTY_OPTIONS}
                value={difficulty}
                onChange={setDifficulty}
                ariaLabel="Exam difficulty level"
                disabled={isGenerating}
              />
            </div>

            {/* Question Count */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="question-count-range"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Question Count
                </label>
                <span className="font-mono text-sm font-semibold text-[var(--accent-primary)]">
                  {questionCount} questions
                </span>
              </div>

              <input
                id="question-count-range"
                type="range"
                min={3}
                max={50}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                disabled={isGenerating}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />

              <div className="flex flex-wrap gap-2">
                {QUESTION_COUNT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setQuestionCount(preset)}
                    className={cn(
                      "focus-ring rounded-[10px] px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                      questionCount === preset
                        ? "bg-[var(--accent-primary)] text-white"
                        : "glass-surface glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </GlassCard>

          {/* Question Types */}
          <GlassCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Layers
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>Question Types</span>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                {selectedTypes.length} selected
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {QUESTION_TYPE_META.map((item) => {
                const active = selectedTypes.includes(item.type);
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => toggleQuestionType(item.type)}
                    aria-pressed={active}
                    className={cn(
                      "focus-ring flex items-start gap-3 rounded-[14px] p-3.5 text-left transition-all cursor-pointer",
                      active
                        ? "glass-surface-elevated glass-surface ring-1 ring-[var(--accent-primary)]"
                        : "glass-surface glass-surface-subtle opacity-75 hover:opacity-100"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]",
                        active
                          ? "bg-[var(--accent-primary)] text-white"
                          : "bg-[var(--glass-bg-subtle)] text-[var(--text-muted)]"
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.label}
                        </span>
                        {active && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {/* Topic Filter */}
          <GlassCard className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <BookOpen
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>Topic Filter</span>
              </div>

              <div className="flex items-center gap-2">
                {topics.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() =>
                        setSelectedTopicIds(topics.map((t) => t.id))
                      }
                      className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-xs text-[var(--text-muted)]">/</span>
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setSelectedTopicIds([])}
                      className="text-xs font-medium text-[var(--text-secondary)] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
                <GlassButton
                  variant="ghost"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setShowCustomTopicForm((prev) => !prev)}
                  disabled={isGenerating}
                >
                  Add Topic
                </GlassButton>
              </div>
            </div>

            {showCustomTopicForm && (
              <form
                onSubmit={handleAddCustomTopic}
                className="glass-surface glass-surface-subtle rounded-[14px] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Add Study Topic
                  </span>
                  {topics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCustomTopicForm(false)}
                      aria-label="Close custom topic form"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={customTopicTitle}
                  onChange={(e) => setCustomTopicTitle(e.target.value)}
                  placeholder="Topic title (e.g., Eigenvalues & Diagonalization)"
                  className="focus-ring glass-surface w-full rounded-[12px] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <textarea
                  rows={2}
                  value={customTopicSummary}
                  onChange={(e) => setCustomTopicSummary(e.target.value)}
                  placeholder="Brief summary of the concepts to test..."
                  className="focus-ring glass-surface w-full rounded-[12px] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={customTopicConcepts}
                    onChange={(e) => setCustomTopicConcepts(e.target.value)}
                    placeholder="Key concepts (comma-separated)"
                    className="focus-ring glass-surface flex-1 rounded-[12px] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                  <GlassButton type="submit" variant="primary" size="sm">
                    Save Topic
                  </GlassButton>
                </div>
              </form>
            )}

            {topics.length > 4 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={topicSearch}
                  onChange={(e) => setTopicSearch(e.target.value)}
                  placeholder="Filter topics or key concepts..."
                  className="focus-ring glass-surface glass-surface-subtle w-full rounded-[12px] py-2 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            )}

            {topics.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-[var(--glass-border)] p-5 text-center space-y-1.5">
                <FileText
                  className="mx-auto h-6 w-6 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No extracted PDF topics in {folder.name} yet
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Add a custom study topic above, or upload and analyze PDFs in
                  the library first.
                </p>
              </div>
            ) : filteredTopics.length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--text-muted)]">
                No topics match &ldquo;{topicSearch}&rdquo;.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {filteredTopics.map((topic) => {
                  const selected = selectedTopicIds.includes(topic.id);
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => toggleTopic(topic.id)}
                      aria-pressed={selected}
                      className={cn(
                        "focus-ring flex w-full items-start gap-3 rounded-[14px] p-3.5 text-left transition-all cursor-pointer",
                        selected
                          ? "glass-surface-elevated glass-surface ring-1 ring-[var(--accent-primary)]"
                          : "glass-surface glass-surface-subtle opacity-70 hover:opacity-100"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors",
                          selected
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                            : "border-[var(--glass-border)] bg-transparent"
                        )}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {topic.title}
                          </span>
                          {topic.pageRange && (
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              pp. {topic.pageRange}
                            </span>
                          )}
                        </div>
                        <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                          {topic.summary}
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {topic.keyConcepts.slice(0, 5).map((concept) => (
                            <span
                              key={concept}
                              className="glass-surface glass-surface-subtle rounded-full px-2 py-0.5 text-[11px] text-[var(--text-muted)]"
                            >
                              {concept}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </GlassCard>

          {/* Pre-Exam Timer Configuration */}
          <GlassCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Clock
                className="h-4 w-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Pre-Exam Timer</span>
            </div>

            <Toggle
              checked={timerEnabled}
              onChange={setTimerEnabled}
              disabled={isGenerating}
              label="Enable Countdown Timer"
              description={
                timerEnabled
                  ? `Exam auto-submits or warns when ${timerMinutes} minutes elapse`
                  : "Untimed mode — practice at your own pace"
              }
            />

            {timerEnabled && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {TIMER_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setTimerMinutes(mins)}
                      className={cn(
                        "focus-ring rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        timerMinutes === mins
                          ? "bg-[var(--accent-primary)] text-white"
                          : "glass-surface glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {mins} min
                    </button>
                  ))}

                  <div className="flex items-center gap-1.5 ml-auto">
                    <label
                      htmlFor="custom-timer-minutes"
                      className="text-xs text-[var(--text-muted)]"
                    >
                      Custom:
                    </label>
                    <input
                      id="custom-timer-minutes"
                      type="number"
                      min={5}
                      max={180}
                      value={timerMinutes}
                      disabled={isGenerating}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) {
                          setTimerMinutes(Math.max(5, Math.min(180, val)));
                        }
                      }}
                      className="focus-ring glass-surface glass-surface-subtle w-20 rounded-[10px] px-2.5 py-1 text-center font-mono text-xs text-[var(--text-primary)]"
                    />
                    <span className="text-xs text-[var(--text-muted)]">
                      min
                    </span>
                  </div>
                </div>

                {paceMinutes && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Estimated pace:{" "}
                    <span className="font-mono font-medium text-[var(--text-secondary)]">
                      {paceMinutes} min / question
                    </span>
                  </p>
                )}
              </div>
            )}
          </GlassCard>
        </div>

        {/* Right Column: Summary & Generation Progress */}
        <div className="space-y-5 lg:sticky lg:top-6">
          <GlassCard variant="elevated" liquidEdge className="p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Exam Summary
            </h2>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Subject</dt>
                <dd className="truncate font-medium text-[var(--text-primary)]">
                  {folder.name}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Difficulty</dt>
                <dd className="capitalize font-medium text-[var(--text-primary)]">
                  {difficulty}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Questions</dt>
                <dd className="font-mono font-medium text-[var(--text-primary)]">
                  {questionCount}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Topics</dt>
                <dd className="font-mono font-medium text-[var(--text-primary)]">
                  {selectedTopics.length} / {topics.length}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Timer</dt>
                <dd className="font-mono font-medium text-[var(--text-primary)]">
                  {timerEnabled ? `${timerMinutes} min` : "Untimed"}
                </dd>
              </div>
            </dl>

            {/* Streaming Progress */}
            {isGenerating && (
              <div
                aria-live="polite"
                className="glass-surface glass-surface-subtle rounded-[14px] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    {progressMessage || "Generating exam..."}
                  </span>
                  <span className="font-mono text-[var(--accent-primary)]">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--glass-bg-subtle)]">
                  <motion.div
                    className="h-full rounded-full bg-[var(--accent-primary)]"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.25 }}
                  />
                </div>
                {draftedCount > 0 && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Drafted {draftedCount} of {questionCount} questions
                  </p>
                )}
              </div>
            )}

            {generationError && (
              <div className="rounded-[14px] bg-[var(--status-danger-soft)] p-3.5 text-xs text-[var(--status-danger)] flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{generationError}</span>
              </div>
            )}

            {generatedExam && !isGenerating && (
              <div className="glass-surface glass-surface-subtle rounded-[14px] p-4 space-y-3 border border-[var(--status-success)]/30">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--status-success)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Exam Ready</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {generatedExam.questions.length} Zod-validated questions saved
                  to your library.
                </p>
                <Link href={`/exam/${generatedExam.id}/take`} className="block">
                  <GlassButton
                    variant="primary"
                    className="w-full"
                    rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  >
                    Start Exam
                  </GlassButton>
                </Link>
              </div>
            )}

            {isGenerating ? (
              <GlassButton
                variant="danger"
                className="w-full"
                onClick={handleCancelGeneration}
              >
                Cancel Generation
              </GlassButton>
            ) : (
              <GlassButton
                variant="primary"
                size="lg"
                className="w-full"
                disabled={selectedTopics.length === 0}
                leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                onClick={handleGenerateExam}
              >
                {generatedExam ? "Regenerate Exam" : "Generate Practice Exam"}
              </GlassButton>
            )}
          </GlassCard>

          {/* Existing Exams in Folder */}
          {existingExams.length > 0 && (
            <GlassCard className="p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Saved Exams in {folder.name}
              </h3>
              <ul className="space-y-2">
                {existingExams
                  .slice()
                  .reverse()
                  .slice(0, 5)
                  .map((ex) => (
                    <li
                      key={ex.id}
                      className="glass-surface glass-surface-subtle flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--text-primary)]">
                          {ex.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {ex.questions.length} Qs •{" "}
                          <span className="capitalize">{ex.difficulty}</span>
                        </p>
                      </div>
                      <Link href={`/exam/${ex.id}/take`}>
                        <GlassButton variant="ghost" size="sm">
                          Take
                        </GlassButton>
                      </Link>
                    </li>
                  ))}
              </ul>
            </GlassCard>
          )}
        </div>
      </main>
    </div>
  );
}
