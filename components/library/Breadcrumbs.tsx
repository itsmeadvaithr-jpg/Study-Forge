"use client";

import React, { useMemo } from "react";
import { ChevronRight, Home } from "lucide-react";
import { getFolderColorConfig } from "@/lib/folder-theme";
import { FolderIcon } from "./FolderIcon";
import { getFolderBreadcrumbs } from "@/lib/folder-tree";
import { useLibraryStore } from "@/lib/store/useLibraryStore";
import { cn } from "@/lib/utils";

export function Breadcrumbs() {
  const { folders, activeFolderId, setActiveFolderId } = useLibraryStore();

  const trail = useMemo(
    () => getFolderBreadcrumbs(folders, activeFolderId),
    [folders, activeFolderId]
  );

  return (
    <nav
      aria-label="Folder breadcrumbs"
      className="flex flex-wrap items-center gap-1 text-sm"
    >
      <button
        type="button"
        onClick={() => setActiveFolderId(null)}
        className={cn(
          "focus-ring inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 transition-colors cursor-pointer",
          activeFolderId === null
            ? "glass-surface glass-surface-elevated font-medium text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]"
        )}
      >
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
        <span>All Subjects</span>
      </button>

      {trail.map((crumb, index) => {
        const isLast = index === trail.length - 1;
        const colorCfg = getFolderColorConfig(crumb.color);

        return (
          <React.Fragment key={crumb.id}>
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => setActiveFolderId(crumb.id)}
              aria-current={isLast ? "page" : undefined}
              className={cn(
                "focus-ring inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 transition-colors cursor-pointer max-w-[200px]",
                isLast
                  ? "glass-surface glass-surface-elevated font-medium text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]"
              )}
            >
              <FolderIcon
                icon={crumb.icon}
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: colorCfg.text }}
              />
              <span className="truncate">{crumb.name}</span>
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
}
