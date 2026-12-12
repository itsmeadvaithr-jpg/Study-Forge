"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FolderPlus, Search, Sparkles, X } from "lucide-react";
import { GlassButton } from "@/components/ui";
import type { Folder } from "@/lib/db";
import { useLibraryStore } from "@/lib/store/useLibraryStore";
import { FolderTree } from "./FolderTree";

export interface SidebarProps {
  onCreateFolder: (parentId: string | null) => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
}

export function Sidebar({
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
}: SidebarProps) {
  const {
    searchQuery,
    setSearchQuery,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    activeFolderId,
  } = useLibraryStore();

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen, setMobileSidebarOpen]);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="glass-surface glass-surface-elevated flex h-9 w-9 items-center justify-center rounded-[11px] text-[var(--accent-primary)]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="font-display text-base font-bold leading-tight text-[var(--text-primary)]">
              StudyForge
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Subject Library
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close sidebar"
          className="focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)] lg:hidden cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Search Input */}
      <div className="px-3 pb-3">
        <div className="glass-surface glass-surface-subtle flex items-center gap-2 rounded-[12px] px-3 py-2">
          <Search
            className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search folders..."
            aria-label="Search subject folders"
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4">
        <FolderTree
          onCreateSubfolder={onCreateFolder}
          onEditFolder={onEditFolder}
          onDeleteFolder={onDeleteFolder}
        />
      </div>

      {/* Footer CTA */}
      <div className="border-t border-[var(--glass-border-end)] p-3">
        <GlassButton
          variant="primary"
          size="sm"
          className="w-full"
          leftIcon={<FolderPlus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => onCreateFolder(activeFolderId)}
        >
          {activeFolderId ? "New Subfolder" : "New Subject Folder"}
        </GlassButton>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block lg:w-72 xl:w-80 shrink-0">
        <div className="glass-surface sticky top-6 h-[calc(100vh-3rem)] overflow-hidden rounded-[24px]">
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-black/50"
              aria-hidden="true"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              className="glass-surface glass-popup relative z-10 h-full w-80 max-w-[85vw] overflow-hidden rounded-r-[24px]"
              aria-label="Subject folder navigation"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
