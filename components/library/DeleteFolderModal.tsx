"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { GlassButton, Modal, toast } from "@/components/ui";
import {
  storageRepository,
  type Folder,
  type FolderDescendantStats,
} from "@/lib/db";
import { useLibraryStore } from "@/lib/store/useLibraryStore";

export interface DeleteFolderModalProps {
  folder: Folder | null;
  onClose: () => void;
}

export function DeleteFolderModal({ folder, onClose }: DeleteFolderModalProps) {
  const { deleteFolder } = useLibraryStore();
  const [statsRecord, setStatsRecord] = useState<{
    folderId: string;
    stats: FolderDescendantStats;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!folder) return;
    let cancelled = false;
    const targetId = folder.id;

    storageRepository
      .getFolderDescendantStats(targetId)
      .then((result) => {
        if (!cancelled) {
          setStatsRecord({ folderId: targetId, stats: result });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatsRecord({
            folderId: targetId,
            stats: { subfolderCount: 0, fileCount: 0, examCount: 0, deckCount: 0 },
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [folder]);

  const stats =
    folder && statsRecord?.folderId === folder.id ? statsRecord.stats : null;
  const loadingStats = folder !== null && stats === null;

  const handleConfirmDelete = async () => {
    if (!folder) return;
    setDeleting(true);
    try {
      const deletedName = folder.name;
      await deleteFolder(folder.id);
      toast({
        title: "Folder deleted",
        description: `"${deletedName}" and its contents were removed.`,
        variant: "info",
      });
      onClose();
    } catch (err) {
      toast({
        title: "Delete failed",
        description:
          err instanceof Error ? err.message : "Could not delete folder.",
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  const hasNestedContent =
    stats !== null &&
    (stats.subfolderCount > 0 ||
      stats.fileCount > 0 ||
      stats.examCount > 0 ||
      stats.deckCount > 0);

  return (
    <Modal
      open={folder !== null}
      onClose={onClose}
      title="Delete Subject Folder"
      description={
        folder
          ? `Are you sure you want to delete "${folder.name}"?`
          : undefined
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-[16px] border border-[var(--status-danger)]/25 bg-[var(--status-danger-soft)] p-3.5">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-danger)]"
            aria-hidden="true"
          />
          <div className="text-sm text-[var(--text-primary)]">
            {loadingStats ? (
              <p className="text-[var(--text-secondary)]">
                Checking nested folders and study materials...
              </p>
            ) : hasNestedContent && stats ? (
              <div className="space-y-1.5">
                <p className="font-medium">
                  This action permanently deletes this folder and all nested
                  items:
                </p>
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-[var(--text-secondary)]">
                  {stats.subfolderCount > 0 && (
                    <li>
                      {stats.subfolderCount}{" "}
                      {stats.subfolderCount === 1 ? "subfolder" : "subfolders"}
                    </li>
                  )}
                  {stats.fileCount > 0 && (
                    <li>
                      {stats.fileCount}{" "}
                      {stats.fileCount === 1 ? "PDF file" : "PDF files"}
                    </li>
                  )}
                  {stats.examCount > 0 && (
                    <li>
                      {stats.examCount}{" "}
                      {stats.examCount === 1 ? "practice exam" : "practice exams"}
                    </li>
                  )}
                  {stats.deckCount > 0 && (
                    <li>
                      {stats.deckCount}{" "}
                      {stats.deckCount === 1 ? "slide deck" : "slide decks"}
                    </li>
                  )}
                </ul>
              </div>
            ) : (
              <p className="text-[var(--text-secondary)]">
                This folder is empty. Deleting it cannot be undone.
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <GlassButton
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={deleting}
          >
            Cancel
          </GlassButton>
          <GlassButton
            variant="danger"
            size="sm"
            loading={deleting}
            onClick={handleConfirmDelete}
          >
            Delete Folder
          </GlassButton>
        </div>
      </div>
    </Modal>
  );
}
