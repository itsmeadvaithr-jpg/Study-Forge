"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  List,
  Pencil,
  Presentation,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { GlassButton, GlassCard } from "@/components/ui";
import type { SlideDeck, SlideItem } from "@/lib/db";
import { cn } from "@/lib/utils";

interface SlideCarouselPreviewProps {
  deck: SlideDeck;
  folderName?: string;
  isExporting?: boolean;
  onExportPptx: () => void;
  onUpdateSlide?: (slideIndex: number, updated: SlideItem) => void;
}

const LAYOUT_LABELS: Record<NonNullable<SlideItem["layout"]>, string> = {
  title: "Title Slide",
  bullets: "Bullet List",
  "two-column": "Two Columns",
  summary: "Summary",
};

const LAYOUT_ICONS: Record<
  NonNullable<SlideItem["layout"]>,
  React.ComponentType<{ className?: string }>
> = {
  title: Presentation,
  bullets: List,
  "two-column": Columns2,
  summary: Sparkles,
};

export function SlideCarouselPreview({
  deck,
  folderName,
  isExporting = false,
  onExportPptx,
  onUpdateSlide,
}: SlideCarouselPreviewProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [showNotes, setShowNotes] = useState(true);
  const [isEditing, setIsEditing] = useState(false);

  // Edit draft state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftLayout, setDraftLayout] =
    useState<NonNullable<SlideItem["layout"]>>("bullets");
  const [draftBulletsText, setDraftBulletsText] = useState("");
  const [draftNotes, setDraftNotes] = useState("");

  const totalSlides = deck.slides.length;
  const safeIndex = Math.min(Math.max(activeIndex, 0), Math.max(totalSlides - 1, 0));
  const currentSlide = deck.slides[safeIndex];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditing) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft" && safeIndex > 0) {
        e.preventDefault();
        setDirection(-1);
        setActiveIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "ArrowRight" && safeIndex < totalSlides - 1) {
        e.preventDefault();
        setDirection(1);
        setActiveIndex((prev) => Math.min(prev + 1, totalSlides - 1));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isEditing, safeIndex, totalSlides]);

  if (!currentSlide) {
    return null;
  }

  const layout = currentSlide.layout ?? (safeIndex === 0 ? "title" : "bullets");
  const LayoutIcon = LAYOUT_ICONS[layout];

  const goToSlide = (nextIdx: number) => {
    if (nextIdx === safeIndex || nextIdx < 0 || nextIdx >= totalSlides) return;
    setIsEditing(false);
    setDirection(nextIdx > safeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  const startEditing = () => {
    setDraftTitle(currentSlide.title);
    setDraftLayout(layout);
    setDraftBulletsText(currentSlide.bullets.join("\n"));
    setDraftNotes(currentSlide.speakerNotes ?? "");
    setIsEditing(true);
  };

  const saveEdit = () => {
    if (!onUpdateSlide) {
      setIsEditing(false);
      return;
    }

    const parsedBullets = draftBulletsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    onUpdateSlide(safeIndex, {
      ...currentSlide,
      title: draftTitle.trim() || currentSlide.title,
      layout: draftLayout,
      bullets: parsedBullets.length > 0 ? parsedBullets : currentSlide.bullets,
      speakerNotes: draftNotes.trim() || undefined,
    });
    setIsEditing(false);
  };

  const mid = Math.ceil(currentSlide.bullets.length / 2);
  const leftBullets = currentSlide.bullets.slice(0, mid);
  const rightBullets = currentSlide.bullets.slice(mid);

  return (
    <div className="space-y-6">
      {/* Carousel Header Bar */}
      <GlassCard className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-surface-subtle inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--accent-primary)]">
              <LayoutIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {LAYOUT_LABELS[layout]}
            </span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Slide {safeIndex + 1} of {totalSlides}
            </span>
          </div>
          <h2 className="mt-1 truncate font-display text-lg font-semibold text-[var(--text-primary)]">
            {deck.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            variant="ghost"
            size="sm"
            leftIcon={<StickyNote className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setShowNotes((prev) => !prev)}
          >
            {showNotes ? "Hide Notes" : "Show Notes"}
          </GlassButton>
          {onUpdateSlide && !isEditing && (
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}
              onClick={startEditing}
            >
              Edit Slide
            </GlassButton>
          )}
          {deck.presentonPath && (
            <a
              href={`/api/presenton-download?path=${encodeURIComponent(
                deck.presentonPath
              )}&title=${encodeURIComponent(deck.title)}`}
            >
              <GlassButton
                variant="secondary"
                size="sm"
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              >
                Presenton .pptx
              </GlassButton>
            </a>
          )}
          <GlassButton
            variant="primary"
            size="sm"
            loading={isExporting}
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
            onClick={onExportPptx}
          >
            Export .pptx
          </GlassButton>
        </div>
      </GlassCard>

      {/* Main 16:9 Glass Slide Stage */}
      <div className="relative">
        <GlassCard
          variant="elevated"
          liquidEdge
          className="relative overflow-hidden p-5 sm:p-8"
        >
          {isEditing ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Editing Slide {safeIndex + 1}
                </h3>
                <div className="flex items-center gap-2">
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    leftIcon={<X className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setIsEditing(false)}
                  >
                    Cancel
                  </GlassButton>
                  <GlassButton
                    variant="primary"
                    size="sm"
                    leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                    onClick={saveEdit}
                  >
                    Save Changes
                  </GlassButton>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="slide-edit-title"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Slide Title
                  </label>
                  <input
                    id="slide-edit-title"
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="focus-ring glass-surface-subtle w-full rounded-[12px] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="slide-edit-layout"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Layout
                  </label>
                  <select
                    id="slide-edit-layout"
                    value={draftLayout}
                    onChange={(e) =>
                      setDraftLayout(
                        e.target.value as NonNullable<SlideItem["layout"]>
                      )
                    }
                    className="focus-ring glass-surface-subtle w-full rounded-[12px] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="title">Title Slide</option>
                    <option value="bullets">Bullet List</option>
                    <option value="two-column">Two Columns</option>
                    <option value="summary">Summary</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="slide-edit-bullets"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Bullet Points (one per line)
                </label>
                <textarea
                  id="slide-edit-bullets"
                  rows={5}
                  value={draftBulletsText}
                  onChange={(e) => setDraftBulletsText(e.target.value)}
                  className="focus-ring glass-surface-subtle w-full rounded-[12px] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="slide-edit-notes"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Speaker Notes
                </label>
                <textarea
                  id="slide-edit-notes"
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  className="focus-ring glass-surface-subtle w-full rounded-[12px] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
          ) : (
            <div className="min-h-[320px] sm:min-h-[380px] flex flex-col justify-between">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${deck.id}-${currentSlide.id}-${safeIndex}`}
                  initial={{ opacity: 0, x: direction * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -24 }}
                  transition={{ duration: 0.2 }}
                  className="flex-1 flex flex-col justify-center"
                >
                  {layout === "title" ? (
                    <div className="space-y-6 py-4">
                      <div className="border-l-4 border-[var(--accent-primary)] pl-5">
                        {folderName && (
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                            {folderName}
                          </p>
                        )}
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                          {currentSlide.title}
                        </h3>
                      </div>

                      <div className="glass-surface-subtle rounded-[16px] p-5">
                        <ul className="space-y-2.5">
                          {currentSlide.bullets.map((bullet, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 text-sm sm:text-base text-[var(--text-secondary)]"
                            >
                              <span
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                                aria-hidden="true"
                              />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : layout === "two-column" ? (
                    <div className="space-y-5">
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                        {currentSlide.title}
                      </h3>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="glass-surface-subtle rounded-[16px] p-4 sm:p-5">
                          <ul className="space-y-2.5">
                            {leftBullets.map((bullet, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2.5 text-sm sm:text-[15px] text-[var(--text-secondary)]"
                              >
                                <span
                                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                                  aria-hidden="true"
                                />
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="glass-surface-subtle rounded-[16px] p-4 sm:p-5">
                          <ul className="space-y-2.5">
                            {rightBullets.map((bullet, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2.5 text-sm sm:text-[15px] text-[var(--text-secondary)]"
                              >
                                <span
                                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                                  aria-hidden="true"
                                />
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div>
                        {layout === "summary" && (
                          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-500">
                            Key Takeaways
                          </p>
                        )}
                        <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                          {currentSlide.title}
                        </h3>
                      </div>

                      <div
                        className={cn(
                          "glass-surface-subtle rounded-[16px] p-5 sm:p-6",
                          layout === "summary" && "ring-1 ring-emerald-500/30"
                        )}
                      >
                        <ul className="space-y-3">
                          {currentSlide.bullets.map((bullet, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 text-sm sm:text-base text-[var(--text-secondary)]"
                            >
                              <span
                                className={cn(
                                  "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                                  layout === "summary"
                                    ? "bg-emerald-500"
                                    : "bg-[var(--accent-primary)]"
                                )}
                                aria-hidden="true"
                              />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Slide Footer + Prev/Next Controls */}
              <div className="mt-6 flex items-center justify-between border-t border-[var(--glass-border)] pt-4">
                <span className="truncate text-xs text-[var(--text-muted)]">
                  {deck.title}
                </span>

                <div className="flex items-center gap-2">
                  <GlassButton
                    variant="secondary"
                    size="sm"
                    disabled={safeIndex === 0}
                    onClick={() => goToSlide(safeIndex - 1)}
                    aria-label="Previous slide"
                    leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
                  >
                    Prev
                  </GlassButton>
                  <span className="min-w-[4rem] text-center font-mono text-xs text-[var(--text-secondary)]">
                    {safeIndex + 1} / {totalSlides}
                  </span>
                  <GlassButton
                    variant="secondary"
                    size="sm"
                    disabled={safeIndex >= totalSlides - 1}
                    onClick={() => goToSlide(safeIndex + 1)}
                    aria-label="Next slide"
                    rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
                  >
                    Next
                  </GlassButton>
                </div>
              </div>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Speaker Notes */}
      {showNotes && !isEditing && (
        <GlassCard variant="subtle" className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <StickyNote className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            Speaker Notes
          </div>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {currentSlide.speakerNotes?.trim()
              ? currentSlide.speakerNotes
              : "No speaker notes for this slide."}
          </p>
        </GlassCard>
      )}

      {/* Horizontal Slide Strip */}
      <div
        aria-label="Slide thumbnails"
        className="flex gap-2.5 overflow-x-auto pb-1"
      >
        {deck.slides.map((slide, idx) => {
          const active = idx === safeIndex;
          return (
            <button
              key={slide.id || idx}
              type="button"
              onClick={() => goToSlide(idx)}
              className={cn(
                "focus-ring glass-surface-subtle flex w-44 shrink-0 flex-col justify-between rounded-[14px] p-3 text-left transition-all cursor-pointer",
                active
                  ? "ring-2 ring-[var(--accent-primary)] bg-[var(--glass-bg-elevated)]"
                  : "opacity-80 hover:opacity-100"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
                  #{idx + 1}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {slide.layout ?? "bullets"}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs font-medium text-[var(--text-primary)]">
                {slide.title}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
