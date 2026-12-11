"use client";

import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { GlassCard } from "@/components/ui";
import type { StudyFile } from "@/lib/db";
import { cn } from "@/lib/utils";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface StudyFileCardProps {
  file: StudyFile;
  topicCount: number;
  onReanalyze: (file: StudyFile) => void;
  onDelete: (file: StudyFile) => void;
}

export function StudyFileCard({
  file,
  topicCount,
  onReanalyze,
  onDelete,
}: StudyFileCardProps) {
  const isAnalyzing = file.analysisStatus === "analyzing";
  const isError = file.analysisStatus === "error";
  const isReady = file.analysisStatus === "ready";

  return (
    <GlassCard className="group flex flex-col justify-between gap-3 p-4">
      <div className="flex items-start gap-3.5">
        {/* PDF Page 1 Thumbnail */}
        <div className="relative h-20 w-15 shrink-0 overflow-hidden rounded-[10px] border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)]">
          {file.thumbnailDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={file.thumbnailDataUrl}
              alt={`First page preview of ${file.name}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Metadata */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <h4
            title={file.name}
            className="truncate font-display text-sm font-semibold text-[var(--text-primary)]"
          >
            {file.name}
          </h4>

          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            {file.pageCount} {file.pageCount === 1 ? "page" : "pages"} •{" "}
            {formatFileSize(file.size)}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                isReady &&
                  "bg-[var(--status-success-soft)] text-[var(--status-success)]",
                isAnalyzing &&
                  "bg-[var(--accent-soft)] text-[var(--accent-primary)]",
                isError &&
                  "bg-[var(--status-danger-soft)] text-[var(--status-danger)]",
                file.analysisStatus === "pending" &&
                  "bg-[var(--glass-bg-subtle)] text-[var(--text-secondary)]"
              )}
            >
              {isAnalyzing ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : isError ? (
                <AlertCircle className="h-3 w-3" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              )}
              {isReady
                ? `${topicCount} ${topicCount === 1 ? "topic" : "topics"}`
                : isAnalyzing
                  ? "Analyzing"
                  : isError
                    ? "Error"
                    : "Pending"}
            </span>
          </div>
        </div>
      </div>

      {isError && file.analysisError && (
        <p className="rounded-[10px] bg-[var(--status-danger-soft)] px-2.5 py-1.5 text-xs text-[var(--status-danger)]">
          {file.analysisError}
        </p>
      )}

      {/* Actions */}
      <div className="flex items-center justify-end gap-1.5 border-t border-[var(--glass-border)] pt-2.5">
        <button
          type="button"
          disabled={isAnalyzing}
          onClick={() => onReanalyze(file)}
          className="focus-ring inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", isAnalyzing && "animate-spin")}
            aria-hidden="true"
          />
          {isError ? "Retry" : "Re-analyze"}
        </button>
        <button
          type="button"
          disabled={isAnalyzing}
          onClick={() => onDelete(file)}
          aria-label={`Delete ${file.name}`}
          className="focus-ring inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-xs font-medium text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)] disabled:opacity-50 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete
        </button>
      </div>
    </GlassCard>
  );
}
