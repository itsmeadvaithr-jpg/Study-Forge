"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  Layers,
  Plus,
  Presentation,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { FolderIcon } from "@/components/library/FolderIcon";
import { HeaderControls } from "@/components/theme/HeaderControls";
import {
  ApiKeyModal,
  GlassButton,
  GlassCard,
  SegmentedControl,
  Skeleton,
  Toggle,
  toast,
  type SegmentedOption,
} from "@/components/ui";
import { getStoredGeminiApiKey, setStoredGeminiApiKey } from "@/lib/ai/apiKey";
import { fetchWithRetry, toFriendlyErrorMessage } from "@/lib/ai/fetch-with-retry";
import type {
  GenerateSlidesResponse,
  SlideAudienceLevel,
} from "@/lib/ai/schemas";
import {
  storageRepository,
  type Folder,
  type SlideDeck,
  type SlideItem,
  type StudyFile,
  type TopicSummary,
} from "@/lib/db";
import { getFolderColorConfig } from "@/lib/folder-theme";
import { exportSlideDeckToPptx } from "@/lib/slides/export-pptx";
import { cn } from "@/lib/utils";
import { SlideCarouselPreview } from "./SlideCarouselPreview";

const SLIDE_COUNT_PRESETS = [5, 8, 10, 12, 15];

const AUDIENCE_OPTIONS: SegmentedOption<SlideAudienceLevel>[] = [
  { value: "introductory", label: "Introductory" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

interface SlideDeckStudioClientProps {
  deckOrFolderId: string;
}

export function SlideDeckStudioClient({
  deckOrFolderId,
}: SlideDeckStudioClientProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [folder, setFolder] = useState<Folder | null>(null);
  const [files, setFiles] = useState<StudyFile[]>([]);
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [decks, setDecks] = useState<SlideDeck[]>([]);
  const [activeDeck, setActiveDeck] = useState<SlideDeck | null>(null);

  // Generator form state
  const [deckTitle, setDeckTitle] = useState("");
  const [slideCount, setSlideCount] = useState(8);
  const [audienceLevel, setAudienceLevel] =
    useState<SlideAudienceLevel>("intermediate");
  const [includeSpeakerNotes, setIncludeSpeakerNotes] = useState(true);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [customTopics, setCustomTopics] = useState<string[]>([]);
  const [customTopicInput, setCustomTopicInput] = useState("");
  const [topicSearch, setTopicSearch] = useState("");

  // Action states
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [pendingRetryGenerate, setPendingRetryGenerate] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const existingDeck = await storageRepository.getDeckById(deckOrFolderId);
        const targetFolderId = existingDeck
          ? existingDeck.folderId
          : deckOrFolderId;

        const foundFolder = await storageRepository.getFolderById(targetFolderId);
        if (!foundFolder) {
          if (!cancelled) {
            setLoadError("Subject folder not found.");
            setLoading(false);
          }
          return;
        }

        const [folderFiles, folderTopics, folderDecks] = await Promise.all([
          storageRepository.getFilesByFolder(foundFolder.id),
          storageRepository.getTopicsByFolder(foundFolder.id),
          storageRepository.getDecksByFolder(foundFolder.id),
        ]);

        if (cancelled) return;

        const sortedDecks = [...folderDecks].sort(
          (a, b) => b.updatedAt - a.updatedAt
        );

        setFolder(foundFolder);
        setFiles(folderFiles);
        setTopics(folderTopics);
        setDecks(sortedDecks);
        setDeckTitle(`${foundFolder.name} — Study Deck`);

        if (existingDeck) {
          setActiveDeck(existingDeck);
        } else if (sortedDecks.length > 0) {
          setActiveDeck(sortedDecks[0]);
        }

        const uniqueTitles = Array.from(
          new Set(folderTopics.map((t) => t.title.trim()).filter(Boolean))
        );
        setSelectedTopics(uniqueTitles);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load folder data for slide generation."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [deckOrFolderId]);

  const allTopicNames = useMemo(() => {
    const extracted = topics.map((t) => t.title.trim()).filter(Boolean);
    return Array.from(new Set([...extracted, ...customTopics]));
  }, [topics, customTopics]);

  const filteredTopicNames = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return allTopicNames;
    return allTopicNames.filter((name) => name.toLowerCase().includes(q));
  }, [allTopicNames, topicSearch]);

  const toggleTopic = (topicName: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topicName)
        ? prev.filter((t) => t !== topicName)
        : [...prev, topicName]
    );
  };

  const handleAddCustomTopic = () => {
    const trimmed = customTopicInput.trim();
    if (!trimmed) return;
    if (!allTopicNames.includes(trimmed)) {
      setCustomTopics((prev) => [...prev, trimmed]);
    }
    if (!selectedTopics.includes(trimmed)) {
      setSelectedTopics((prev) => [...prev, trimmed]);
    }
    setCustomTopicInput("");
  };

  const runGenerate = useCallback(async () => {
    if (!folder) return;

    const effectiveTopics =
      selectedTopics.length > 0
        ? selectedTopics
        : [folder.name];

    const selectedSet = new Set(effectiveTopics);
    const topicContext = topics
      .filter((t) => selectedSet.has(t.title.trim()))
      .slice(0, 30)
      .map((t) => ({
        title: t.title.trim(),
        summary: t.summary.trim().slice(0, 1400),
        keyConcepts: t.keyConcepts.slice(0, 12),
      }));

    setIsGenerating(true);
    try {
      const apiKey = getStoredGeminiApiKey();
      const response = await fetchWithRetry("/api/generate-slides", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { "x-gemini-api-key": apiKey } : {}),
        },
        body: JSON.stringify({
          folderName: folder.name,
          deckTitle: deckTitle.trim() || `${folder.name} — Study Deck`,
          slideCount,
          audienceLevel,
          selectedTopics: effectiveTopics,
          topicContext,
          includeSpeakerNotes,
        }),
      });

      if (response.status === 401) {
        setPendingRetryGenerate(true);
        setApiKeyModalOpen(true);
        return;
      }

      const data = (await response.json().catch(() => null)) as
        | GenerateSlidesResponse
        | { error?: string }
        | null;

      if (!response.ok || !data || !("slides" in data)) {
        const msg = toFriendlyErrorMessage(
          data && "error" in data && data.error
            ? data.error
            : `Slide generation failed (${response.status}).`,
          "Could not generate slide deck."
        );
        toast({
          title: "Slide generation failed",
          description: msg,
          variant: "error",
        });
        return;
      }

      const now = Date.now();
      const newDeck: SlideDeck = {
        id: crypto.randomUUID(),
        folderId: folder.id,
        title: data.deckTitle || deckTitle.trim() || `${folder.name} — Study Deck`,
        fileIds: files.map((f) => f.id),
        slides: data.slides.map((s) => ({
          id: crypto.randomUUID(),
          title: s.title,
          bullets: s.bullets,
          layout: s.layout,
          ...(s.speakerNotes ? { speakerNotes: s.speakerNotes } : {}),
        })),
        ...(data.presenton
          ? {
              presentonId: data.presenton.presentationId,
              presentonPath: data.presenton.downloadPath,
              ...(data.presenton.editPath
                ? { presentonEditPath: data.presenton.editPath }
                : {}),
            }
          : {}),
        createdAt: now,
        updatedAt: now,
      };

      await storageRepository.saveDeck(newDeck);
      setDecks((prev) => [newDeck, ...prev]);
      setActiveDeck(newDeck);

      toast({
        title: "Slide deck generated",
        description: `Saved "${newDeck.title}" (${newDeck.slides.length} slides) to ${folder.name}.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Slide generation failed",
        description:
          err instanceof Error ? err.message : "Unexpected network error.",
        variant: "error",
      });
    } finally {
      setIsGenerating(false);
    }
  }, [
    audienceLevel,
    deckTitle,
    files,
    folder,
    includeSpeakerNotes,
    selectedTopics,
    slideCount,
    topics,
  ]);

  const handleUpdateSlide = async (slideIndex: number, updated: SlideItem) => {
    if (!activeDeck) return;
    const nextSlides = activeDeck.slides.map((s, idx) =>
      idx === slideIndex ? updated : s
    );
    const updatedDeck: SlideDeck = {
      ...activeDeck,
      slides: nextSlides,
      updatedAt: Date.now(),
    };
    try {
      await storageRepository.saveDeck(updatedDeck);
      setActiveDeck(updatedDeck);
      setDecks((prev) =>
        prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d))
      );
      toast({
        title: "Slide updated",
        description: "Changes saved to your folder.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Failed to save slide",
        description:
          err instanceof Error ? err.message : "Could not update IndexedDB.",
        variant: "error",
      });
    }
  };

  const handleExportDeck = async (deckToExport: SlideDeck) => {
    setIsExporting(true);
    try {
      const fileName = await exportSlideDeckToPptx(
        deckToExport,
        folder?.name
      );
      toast({
        title: "PowerPoint exported",
        description: `Downloaded ${fileName}.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Export failed",
        description:
          err instanceof Error ? err.message : "Could not build .pptx file.",
        variant: "error",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteDeck = async (deckId: string) => {
    try {
      await storageRepository.deleteDeck(deckId);
      setDecks((prev) => {
        const remaining = prev.filter((d) => d.id !== deckId);
        if (activeDeck?.id === deckId) {
          setActiveDeck(remaining[0] ?? null);
        }
        return remaining;
      });
      toast({
        title: "Slide deck deleted",
        variant: "info",
      });
    } catch (err) {
      toast({
        title: "Failed to delete deck",
        description:
          err instanceof Error ? err.message : "Could not remove deck.",
        variant: "error",
      });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <Skeleton className="h-14 w-full rounded-[20px]" />
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-[460px] lg:col-span-4 rounded-[20px]" />
          <Skeleton className="h-[460px] lg:col-span-8 rounded-[20px]" />
        </div>
      </div>
    );
  }

  if (loadError || !folder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <GlassCard className="p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] bg-rose-500/15 text-rose-500">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Unable to open Slide Studio
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {loadError || "The requested subject folder could not be found."}
          </p>
          <div className="mt-6">
            <Link href="/">
              <GlassButton
                variant="primary"
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Back to Library
              </GlassButton>
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

  const colorCfg = getFolderColorConfig(folder.color);

  return (
    <div className="mx-auto max-w-7xl px-3 py-6 sm:px-8 sm:py-8 lg:px-10 space-y-8">
      {/* Top Bar */}
      <GlassCard className="glass-popup flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <Link href="/">
            <GlassButton
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Library
            </GlassButton>
          </Link>

          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
            style={{
              backgroundColor: colorCfg.softBg,
              color: colorCfg.text,
              boxShadow: `inset 0 0 0 1px ${colorCfg.ring}`,
            }}
          >
            <FolderIcon icon={folder.icon} className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              PowerPoint Generator
            </p>
            <h1 className="truncate font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              {folder.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="glass-surface-subtle hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[var(--text-secondary)]">
            <Presentation className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            {decks.length} {decks.length === 1 ? "Deck" : "Decks"} Saved
          </span>
          <HeaderControls />
        </div>
      </GlassCard>

      {/* Main Two-Column Studio */}
      <main id="main-content" className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Left: Generator Config + Saved Decks */}
        <div className="space-y-8 lg:col-span-5">
          <GlassCard className="p-6 sm:p-7 space-y-6">
            <div className="flex items-center gap-2.5">
              <Sparkles
                className="h-4 w-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                New Slide Deck
              </h2>
            </div>

            {/* Deck Title */}
            <div>
              <label
                htmlFor="deck-title-input"
                className="mb-2 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Deck Title
              </label>
              <input
                id="deck-title-input"
                type="text"
                value={deckTitle}
                onChange={(e) => setDeckTitle(e.target.value)}
                placeholder={`${folder.name} — Study Deck`}
                className="focus-ring glass-surface-subtle w-full rounded-[12px] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            {/* Slide Count */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="slide-count-range"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Slide Count
                </label>
                <span className="font-mono text-xs font-semibold text-[var(--accent-primary)]">
                  {slideCount} slides
                </span>
              </div>
              <input
                id="slide-count-range"
                type="range"
                min={3}
                max={20}
                value={slideCount}
                onChange={(e) => setSlideCount(Number(e.target.value))}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
              <div className="flex flex-wrap gap-2 pt-0.5">
                {SLIDE_COUNT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSlideCount(preset)}
                    className={cn(
                      "focus-ring rounded-full px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer",
                      slideCount === preset
                        ? "bg-[var(--accent-primary)] text-white"
                        : "glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Audience Level */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Depth & Audience
              </span>
              <SegmentedControl
                value={audienceLevel}
                onChange={setAudienceLevel}
                options={AUDIENCE_OPTIONS}
                ariaLabel="Audience level"
              />
            </div>

            {/* Speaker Notes Toggle */}
            <div className="flex items-center justify-between gap-4 py-1.5">
              <div>
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  Speaker Notes
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Include presenter talking points per slide
                </p>
              </div>
              <Toggle
                checked={includeSpeakerNotes}
                onChange={setIncludeSpeakerNotes}
                aria-label="Include speaker notes"
              />
            </div>

            {/* Topic Selector */}
            <div className="space-y-3 border-t border-[var(--glass-border-end)] pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Topics ({selectedTopics.length}/{allTopicNames.length})
                </span>
                {allTopicNames.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedTopics(allTopicNames)}
                      className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTopics([])}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {allTopicNames.length > 5 && (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={topicSearch}
                    onChange={(e) => setTopicSearch(e.target.value)}
                    placeholder="Filter topics..."
                    className="focus-ring glass-surface-subtle w-full rounded-[10px] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              )}

              {filteredTopicNames.length > 0 ? (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1.5">
                  {filteredTopicNames.map((name) => {
                    const checked = selectedTopics.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleTopic(name)}
                        className={cn(
                          "focus-ring flex w-full items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                          checked
                            ? "bg-[var(--accent-primary-soft)] text-[var(--text-primary)]"
                            : "glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        )}
                      >
                        <span className="truncate">{name}</span>
                        {checked && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  No extracted PDF topics yet. Add a custom topic below or generate from the folder subject.
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customTopicInput}
                  onChange={(e) => setCustomTopicInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomTopic();
                    }
                  }}
                  placeholder="Add custom topic..."
                  className="focus-ring glass-surface-subtle flex-1 rounded-[10px] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <GlassButton
                  variant="secondary"
                  size="sm"
                  onClick={handleAddCustomTopic}
                  aria-label="Add custom topic"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </GlassButton>
              </div>
            </div>

            <GlassButton
              variant="primary"
              className="w-full"
              loading={isGenerating}
              leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void runGenerate()}
            >
              {isGenerating ? "Generating Slides..." : "Generate Slide Deck"}
            </GlassButton>
          </GlassCard>

          {/* Saved Decks in Current Folder */}
          <GlassCard className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Saved in {folder.name}
                </h2>
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {decks.length}
              </span>
            </div>

            {decks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Generated slide decks are saved automatically to this folder.
              </p>
            ) : (
              <div className="space-y-2.5">
                {decks.map((deck) => {
                  const isActive = activeDeck?.id === deck.id;
                  return (
                    <div
                      key={deck.id}
                      className={cn(
                        "glass-surface-subtle flex items-center justify-between gap-3 rounded-[12px] p-3.5 transition-all",
                        isActive && "ring-1 ring-[var(--accent-primary)]"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveDeck(deck)}
                        className="focus-ring min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {deck.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {deck.slides.length} slides
                        </p>
                      </button>

                      <div className="flex items-center gap-1">
                        <GlassButton
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleExportDeck(deck)}
                          aria-label={`Export ${deck.title} as .pptx`}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </GlassButton>
                        <GlassButton
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteDeck(deck.id)}
                          aria-label={`Delete ${deck.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                        </GlassButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>
        </div>

        {/* Right: Glass Card Carousel Preview */}
        <div className="lg:col-span-7">
          {activeDeck ? (
            <SlideCarouselPreview
              key={activeDeck.id}
              deck={activeDeck}
              folderName={folder.name}
              isExporting={isExporting}
              onExportPptx={() => void handleExportDeck(activeDeck)}
              onUpdateSlide={handleUpdateSlide}
            />
          ) : (
            <GlassCard className="flex min-h-[440px] flex-col items-center justify-center p-10 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                <Presentation className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                No slide deck selected yet
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                Configure your slide count, depth, and topics on the left, then click{" "}
                <span className="font-medium text-[var(--text-primary)]">
                  Generate Slide Deck
                </span>{" "}
                to preview an interactive glass carousel and export to PowerPoint (.pptx).
              </p>
            </GlassCard>
          )}
        </div>
      </main>

      {/* Gemini API Key Modal (fallback when Presenton is offline) */}
      <ApiKeyModal
        open={apiKeyModalOpen}
        onClose={() => {
          setApiKeyModalOpen(false);
          setPendingRetryGenerate(false);
        }}
        onSave={(apiKey) => {
          setStoredGeminiApiKey(apiKey);
          setApiKeyModalOpen(false);
          if (pendingRetryGenerate) {
            setPendingRetryGenerate(false);
            void runGenerate();
          }
        }}
      />
    </div>
  );
}
