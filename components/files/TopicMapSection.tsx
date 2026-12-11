"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookOpen, FileText, Layers, Search } from "lucide-react";
import { GlassCard } from "@/components/ui";
import type { StudyFile, TopicSummary } from "@/lib/db";
import { cn } from "@/lib/utils";

export interface TopicMapSectionProps {
  files: StudyFile[];
  topics: TopicSummary[];
}

export function TopicMapSection({ files, topics }: TopicMapSectionProps) {
  const [selectedFileId, setSelectedFileId] = useState<string>("all");
  const [topicQuery, setTopicQuery] = useState("");

  const fileNameById = useMemo(
    () => new Map(files.map((f) => [f.id, f.name])),
    [files]
  );

  const filteredTopics = useMemo(() => {
    const q = topicQuery.trim().toLowerCase();
    return topics.filter((topic) => {
      if (selectedFileId !== "all" && topic.fileId !== selectedFileId) {
        return false;
      }
      if (!q) return true;
      return (
        topic.title.toLowerCase().includes(q) ||
        topic.summary.toLowerCase().includes(q) ||
        topic.keyConcepts.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [topics, selectedFileId, topicQuery]);

  if (topics.length === 0) {
    return (
      <section aria-label="Topic Map" className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <Layers
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Topic Map
          </h2>
        </div>

        <GlassCard variant="subtle" className="px-6 py-10 text-center">
          <div className="glass-surface mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-[14px] text-[var(--accent-primary)]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
            No Topic Map generated yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
            Upload one or more PDFs above and StudyForge will extract key
            topics, summaries, and concepts into an interactive Topic Map.
          </p>
        </GlassCard>
      </section>
    );
  }

  return (
    <section aria-label="Topic Map" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 px-1">
          <Layers
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Topic Map
          </h2>
          <span className="glass-surface-subtle rounded-full px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
            {filteredTopics.length}
          </span>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={topicQuery}
            onChange={(e) => setTopicQuery(e.target.value)}
            placeholder="Filter topics or concepts..."
            aria-label="Filter topics or concepts"
            className="glass-surface-subtle focus-ring w-full rounded-[11px] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {/* File Filter Pills when >1 file */}
      {files.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedFileId("all")}
            className={cn(
              "focus-ring rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              selectedFileId === "all"
                ? "bg-[var(--accent-primary)] text-white"
                : "glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            All PDFs ({topics.length})
          </button>
          {files.map((f) => {
            const count = topics.filter((t) => t.fileId === f.id).length;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFileId(f.id)}
                className={cn(
                  "focus-ring inline-flex max-w-[220px] items-center gap-1.5 truncate rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                  selectedFileId === f.id
                    ? "bg-[var(--accent-primary)] text-white"
                    : "glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{f.name}</span>
                <span className="opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Topic Cards Grid */}
      {filteredTopics.length === 0 ? (
        <GlassCard variant="subtle" className="px-6 py-8 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            No topics matched &ldquo;{topicQuery}&rdquo;.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredTopics.map((topic, idx) => {
            const sourceName = fileNameById.get(topic.fileId);

            return (
              <motion.div
                key={topic.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(idx * 0.025, 0.2),
                }}
              >
                <GlassCard className="flex h-full flex-col justify-between gap-3.5 p-5">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold leading-snug text-[var(--text-primary)]">
                        {topic.title}
                      </h3>
                      {topic.pageRange && (
                        <span className="glass-surface-subtle shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] text-[var(--accent-primary)]">
                          pp. {topic.pageRange}
                        </span>
                      )}
                    </div>

                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {topic.summary}
                    </p>
                  </div>

                  <div className="space-y-2.5 border-t border-[var(--glass-border)] pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {topic.keyConcepts.map((concept) => (
                        <span
                          key={concept}
                          className="glass-surface-subtle rounded-full px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
                        >
                          {concept}
                        </span>
                      ))}
                    </div>

                    {sourceName && (
                      <p className="flex items-center gap-1.5 truncate text-[11px] text-[var(--text-muted)]">
                        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{sourceName}</span>
                      </p>
                    )}
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>
      )}
    </section>
  );
}
