"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronRight,
  Layers,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "@/components/ui";
import type { Folder } from "@/lib/db";
import { getFolderColorConfig } from "@/lib/folder-theme";
import { FolderIcon } from "./FolderIcon";
import {
  buildFolderTree,
  getSearchVisibleFolderIds,
  isDescendantOrSelf,
  type FolderTreeNode,
} from "@/lib/folder-tree";
import { useLibraryStore } from "@/lib/store/useLibraryStore";
import { cn } from "@/lib/utils";

export interface FolderTreeProps {
  onCreateSubfolder: (parentId: string | null) => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
}

export function FolderTree({
  onCreateSubfolder,
  onEditFolder,
  onDeleteFolder,
}: FolderTreeProps) {
  const {
    folders,
    activeFolderId,
    expandedFolderIds,
    searchQuery,
    draggingFolderId,
    setActiveFolderId,
    toggleFolderExpanded,
    setDraggingFolderId,
    moveFolder,
  } = useLibraryStore();

  const [dropTargetId, setDropTargetId] = useState<string | "ROOT" | null>(null);

  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const searchVisibleIds = useMemo(
    () => getSearchVisibleFolderIds(folders, searchQuery),
    [folders, searchQuery]
  );

  const canDropOnTarget = (targetParentId: string | null): boolean => {
    if (!draggingFolderId) return false;
    const dragged = folders.find((f) => f.id === draggingFolderId);
    if (!dragged) return false;
    if (dragged.parentId === targetParentId) return false;
    if (
      targetParentId !== null &&
      isDescendantOrSelf(folders, targetParentId, draggingFolderId)
    ) {
      return false;
    }
    return true;
  };

  const handleDrop = async (
    e: React.DragEvent,
    targetParentId: string | null
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);

    const draggedId =
      draggingFolderId || e.dataTransfer.getData("text/plain") || null;
    setDraggingFolderId(null);
    if (!draggedId) return;

    if (!canDropOnTarget(targetParentId)) return;

    try {
      const moved = await moveFolder(draggedId, targetParentId);
      const destName =
        targetParentId === null
          ? "Library Root"
          : folders.find((f) => f.id === targetParentId)?.name ?? "folder";
      toast({
        title: "Folder moved",
        description: `Moved "${moved.name}" into ${destName}.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Move failed",
        description:
          err instanceof Error ? err.message : "Could not move folder.",
        variant: "error",
      });
    }
  };

  const renderNode = (node: FolderTreeNode) => {
    const { folder, children, depth } = node;
    if (searchVisibleIds && !searchVisibleIds.has(folder.id)) {
      return null;
    }

    const hasChildren = children.length > 0;
    const isExpanded = searchVisibleIds
      ? true
      : Boolean(expandedFolderIds[folder.id]);
    const isActive = activeFolderId === folder.id;
    const isDragging = draggingFolderId === folder.id;
    const isDropTarget = dropTargetId === folder.id;
    const validDrop = canDropOnTarget(folder.id);

    const colorCfg = getFolderColorConfig(folder.color);

    return (
      <div key={folder.id} className="select-none">
        <div
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            setDraggingFolderId(folder.id);
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", folder.id);
          }}
          onDragEnd={() => {
            setDraggingFolderId(null);
            setDropTargetId(null);
          }}
          onDragOver={(e) => {
            if (!canDropOnTarget(folder.id)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "move";
            if (dropTargetId !== folder.id) {
              setDropTargetId(folder.id);
            }
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            if (dropTargetId === folder.id) {
              setDropTargetId(null);
            }
          }}
          onDrop={(e) => handleDrop(e, folder.id)}
          style={{ paddingLeft: `${8 + depth * 16}px` }}
          className={cn(
            "group relative flex items-center gap-1.5 rounded-[12px] pr-1.5 py-1.5 text-sm transition-all",
            isActive
              ? "glass-surface glass-surface-elevated text-[var(--text-primary)] font-medium"
              : "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]",
            isDragging && "opacity-45",
            isDropTarget &&
              validDrop &&
              "ring-2 ring-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
          )}
        >
          {/* Expand / Collapse Chevron */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleFolderExpanded(folder.id);
            }}
            aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
            tabIndex={hasChildren ? 0 : -1}
            className={cn(
              "focus-ring flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-transform",
              hasChildren
                ? "hover:bg-[var(--glass-bg)] hover:text-[var(--text-primary)] cursor-pointer"
                : "opacity-0 pointer-events-none"
            )}
          >
            <ChevronRight
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-150",
                isExpanded && "rotate-90"
              )}
              aria-hidden="true"
            />
          </button>

          {/* Select Folder Button */}
          <button
            type="button"
            onClick={() => setActiveFolderId(folder.id)}
            className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-md py-0.5 text-left cursor-pointer"
          >
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px]"
              style={{
                backgroundColor: colorCfg.softBg,
                color: colorCfg.text,
              }}
            >
              <FolderIcon icon={folder.icon} className="h-3.5 w-3.5" />
            </span>
            <span className="truncate">{folder.name}</span>
          </button>

          {/* Quick Actions (hover / focus-within) */}
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCreateSubfolder(folder.id);
              }}
              aria-label={`New subfolder inside ${folder.name}`}
              title="New subfolder"
              className="focus-ring flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--glass-bg)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEditFolder(folder);
              }}
              aria-label={`Customize ${folder.name}`}
              title="Customize"
              className="focus-ring flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--glass-bg)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteFolder(folder);
              }}
              aria-label={`Delete ${folder.name}`}
              title="Delete"
              className="focus-ring flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--status-danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Children */}
        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {children.map((child) => renderNode(child))}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav aria-label="Subject folders" className="space-y-1">
      {/* Root "All Subjects" item (also acts as drop-to-root target) */}
      <button
        type="button"
        onClick={() => setActiveFolderId(null)}
        onDragOver={(e) => {
          if (!canDropOnTarget(null)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (dropTargetId !== "ROOT") setDropTargetId("ROOT");
        }}
        onDragLeave={() => {
          if (dropTargetId === "ROOT") setDropTargetId(null);
        }}
        onDrop={(e) => handleDrop(e, null)}
        className={cn(
          "focus-ring flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2 text-sm transition-all cursor-pointer",
          activeFolderId === null
            ? "glass-surface glass-surface-elevated font-medium text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]",
          dropTargetId === "ROOT" &&
            canDropOnTarget(null) &&
            "ring-2 ring-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
        )}
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="flex-1 truncate text-left">All Subjects</span>
        <span className="tabular-nums text-xs text-[var(--text-muted)]">
          {folders.length}
        </span>
      </button>

      {/* Folder Tree */}
      <div className="space-y-0.5 pt-1">
        {tree.map((node) => renderNode(node))}
      </div>

      {searchQuery.trim() !== "" &&
        searchVisibleIds !== null &&
        searchVisibleIds.size === 0 && (
          <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
            No folders match &ldquo;{searchQuery}&rdquo;.
          </p>
        )}
    </nav>
  );
}
