"use client";

import React, { useRef, useState } from "react";
import { FileUp, UploadCloud } from "lucide-react";
import { GlassButton, GlassCard } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface PdfDropzoneProps {
  folderName: string;
  disabled?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onFilesSelected: (files: File[]) => void;
}

export function PdfDropzone({
  folderName,
  disabled = false,
  inputRef,
  onFilesSelected,
}: PdfDropzoneProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedRef = inputRef ?? internalRef;
  const [isDragging, setIsDragging] = useState(false);

  const handleFileList = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    onFilesSelected(files);
  };

  return (
    <div
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        if (!disabled) setIsDragging(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "copy";
        if (!disabled && !isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        if (disabled) return;
        handleFileList(e.dataTransfer.files);
      }}
    >
      <input
        ref={resolvedRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="sr-only"
        aria-label={`Upload PDF files to ${folderName}`}
        onChange={(e) => {
          handleFileList(e.target.files);
          e.target.value = "";
        }}
      />

      <GlassCard
        variant="subtle"
        className={cn(
          "border-2 border-dashed px-5 py-6 transition-all",
          isDragging
            ? "border-[var(--accent-primary)] bg-[var(--accent-soft)]/30 ring-2 ring-[var(--accent-primary)]/30"
            : "border-[var(--glass-border)] hover:border-[var(--accent-primary)]/50"
        )}
      >
        <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div className="flex flex-col items-center gap-3.5 sm:flex-row">
            <div
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] transition-colors",
                isDragging
                  ? "bg-[var(--accent-primary)] text-white"
                  : "glass-surface text-[var(--accent-primary)]"
              )}
            >
              <UploadCloud className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {isDragging
                  ? "Drop PDFs to start analysis"
                  : `Drop study PDFs into ${folderName}`}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Multi-file upload with automatic thumbnail rendering, oversized
                PDF chunking, and Gemini Topic Map extraction.
              </p>
            </div>
          </div>

          <GlassButton
            type="button"
            variant="primary"
            size="sm"
            disabled={disabled}
            leftIcon={<FileUp className="h-4 w-4" aria-hidden="true" />}
            onClick={() => resolvedRef.current?.click()}
            className="shrink-0"
          >
            Browse PDFs
          </GlassButton>
        </div>
      </GlassCard>
    </div>
  );
}
