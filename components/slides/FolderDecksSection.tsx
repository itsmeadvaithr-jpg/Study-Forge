"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Plus, Presentation, Trash2 } from "lucide-react";
import { GlassButton, GlassCard, Skeleton, toast } from "@/components/ui";
import { storageRepository, type SlideDeck } from "@/lib/db";
import { exportSlideDeckToPptx } from "@/lib/slides/export-pptx";

interface FolderDecksSectionProps {
  folderId: string;
  folderName: string;
}

export function FolderDecksSection({
  folderId,
  folderName,
}: FolderDecksSectionProps) {
  const [decks, setDecks] = useState<SlideDeck[]>([]);
  const [loadedFolderId, setLoadedFolderId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const loading = loadedFolderId !== folderId;

  useEffect(() => {
    let cancelled = false;
    storageRepository
      .getDecksByFolder(folderId)
      .then((loaded) => {
        if (!cancelled) {
          setDecks([...loaded].sort((a, b) => b.updatedAt - a.updatedAt));
          setLoadedFolderId(folderId);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadedFolderId(folderId);
      });
    return () => {
      cancelled = true;
    };
  }, [folderId]);

  const handleExport = async (deck: SlideDeck) => {
    setExportingId(deck.id);
    try {
      const fileName = await exportSlideDeckToPptx(deck, folderName);
      toast({
        title: "PowerPoint exported",
        description: `Downloaded ${fileName}.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Export failed",
        description:
          err instanceof Error ? err.message : "Could not export .pptx.",
        variant: "error",
      });
    } finally {
      setExportingId(null);
    }
  };

  const handleDelete = async (deckId: string) => {
    try {
      await storageRepository.deleteDeck(deckId);
      setDecks((prev) => prev.filter((d) => d.id !== deckId));
      toast({ title: "Slide deck deleted", variant: "info" });
    } catch (err) {
      toast({
        title: "Failed to delete deck",
        description:
          err instanceof Error ? err.message : "Could not delete slide deck.",
        variant: "error",
      });
    }
  };

  return (
    <section aria-label="Slide Decks" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <Presentation
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Slide Decks
          </h2>
          <span className="glass-surface-subtle rounded-full px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
            {decks.length}
          </span>
        </div>

        <Link href={`/slides/${folderId}`}>
          <GlassButton
            variant="secondary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            New Slide Deck
          </GlassButton>
        </Link>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2].map((n) => (
            <GlassCard key={n} className="space-y-3 p-5">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <div className="flex gap-2 pt-2">
                <Skeleton className="h-8 w-24 rounded-[12px]" />
                <Skeleton className="h-8 w-20 rounded-[12px]" />
              </div>
            </GlassCard>
          ))}
        </div>
      ) : decks.length === 0 ? (
        <GlassCard variant="subtle" className="p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Turn this folder&apos;s topics into a presentation with an interactive glass carousel and .pptx export.
          </p>
          <Link href={`/slides/${folderId}`}>
            <GlassButton
              variant="primary"
              size="sm"
              leftIcon={<Presentation className="h-4 w-4" aria-hidden="true" />}
            >
              Generate Slides
            </GlassButton>
          </Link>
        </GlassCard>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {decks.map((deck) => (
            <GlassCard
              key={deck.id}
              className="flex flex-col justify-between gap-4 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="glass-surface-subtle rounded-full px-2.5 py-0.5 font-mono text-[11px] text-[var(--accent-primary)]">
                    {deck.slides.length} slides
                  </span>
                </div>
                <h3 className="mt-2 truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                  {deck.title}
                </h3>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--glass-border)] pt-3">
                <Link href={`/slides/${deck.id}`}>
                  <GlassButton variant="secondary" size="sm">
                    Preview
                  </GlassButton>
                </Link>
                <div className="flex items-center gap-1.5">
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    loading={exportingId === deck.id}
                    leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => void handleExport(deck)}
                  >
                    .pptx
                  </GlassButton>
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleDelete(deck.id)}
                    aria-label={`Delete ${deck.title}`}
                  >
                    <Trash2
                      className="h-3.5 w-3.5 text-[var(--status-danger)]"
                      aria-hidden="true"
                    />
                  </GlassButton>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </section>
  );
}
