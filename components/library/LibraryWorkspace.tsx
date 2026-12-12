"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BookOpen,
  ClipboardList,
  FileText,
  FileUp,
  FolderOpen,
  FolderPlus,
  Menu,
  Pencil,
  Presentation,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AnalysisProgressList,
  PdfDropzone,
  StudyFileCard,
  TopicMapSection,
} from "@/components/files";
import { FolderDecksSection } from "@/components/slides/FolderDecksSection";
import { HeaderControls } from "@/components/theme/HeaderControls";
import {
  ApiKeyModal,
  GlassButton,
  GlassCard,
  Skeleton,
  toast,
} from "@/components/ui";
import {
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
} from "@/lib/ai/apiKey";
import type { Folder, StudyFile } from "@/lib/db";
import { getFolderColorConfig } from "@/lib/folder-theme";
import { FolderIcon } from "./FolderIcon";
import { isDescendantOrSelf } from "@/lib/folder-tree";
import { useLibraryStore } from "@/lib/store/useLibraryStore";
import { useStudyFilesStore } from "@/lib/store/useStudyFilesStore";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "./Breadcrumbs";
import { DeleteFolderModal } from "./DeleteFolderModal";
import { FolderModal } from "./FolderModal";
import { Sidebar } from "./Sidebar";

export function LibraryWorkspace() {
  const {
    folders,
    isLoading,
    hasLoaded,
    activeFolderId,
    searchQuery,
    draggingFolderId,
    loadFolders,
    setActiveFolderId,
    setSearchQuery,
    setMobileSidebarOpen,
    setDraggingFolderId,
    moveFolder,
    seedSampleFolders,
  } = useLibraryStore();

  const [folderModalState, setFolderModalState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    folder: Folder | null;
    defaultParentId: string | null;
  }>({
    open: false,
    mode: "create",
    folder: null,
    defaultParentId: null,
  });

  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [dropTargetCardId, setDropTargetCardId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const {
    files,
    topics,
    fileCountsByFolder,
    isLoading: isFilesLoading,
    jobs,
    loadFolderContent,
    refreshFileCounts,
    uploadAndAnalyzeFiles,
    reanalyzeFile,
    deleteFile,
    dismissJob,
    clearCompletedJobs,
  } = useStudyFilesStore();

  useEffect(() => {
    loadFolders().catch((err) => {
      toast({
        title: "Failed to load library",
        description:
          err instanceof Error ? err.message : "Could not open IndexedDB.",
        variant: "error",
      });
    });
  }, [loadFolders]);

  useEffect(() => {
    loadFolderContent(activeFolderId).catch((err) => {
      toast({
        title: "Failed to load folder files",
        description:
          err instanceof Error ? err.message : "Could not read folder data.",
        variant: "error",
      });
    });
  }, [activeFolderId, loadFolderContent]);

  useEffect(() => {
    refreshFileCounts().catch(() => {});
  }, [folders.length, refreshFileCounts]);

  const activeFolderJobs = useMemo(() => {
    if (!activeFolderId) return [];
    return Object.values(jobs)
      .filter((job) => job.folderId === activeFolderId)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [jobs, activeFolderId]);

  const topicCountByFile = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of topics) {
      map.set(t.fileId, (map.get(t.fileId) ?? 0) + 1);
    }
    return map;
  }, [topics]);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) ?? null,
    [folders, activeFolderId]
  );

  const childCountByParent = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of folders) {
      if (f.parentId !== null) {
        counts.set(f.parentId, (counts.get(f.parentId) ?? 0) + 1);
      }
    }
    return counts;
  }, [folders]);

  const displayedFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return folders.filter((f) => f.name.toLowerCase().includes(q));
    }
    return folders.filter((f) => f.parentId === activeFolderId);
  }, [folders, activeFolderId, searchQuery]);

  const openCreateModal = (parentId: string | null) => {
    setFolderModalState({
      open: true,
      mode: "create",
      folder: null,
      defaultParentId: parentId,
    });
  };

  const openEditModal = (folder: Folder) => {
    setFolderModalState({
      open: true,
      mode: "edit",
      folder,
      defaultParentId: folder.parentId,
    });
  };

  const [pendingFiles, setPendingFiles] = useState<File[] | null>(null);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);

  const processFiles = async (selectedFiles: File[]) => {
    if (!activeFolder) return;
    const { succeeded, failed } = await uploadAndAnalyzeFiles(
      activeFolder.id,
      activeFolder.name,
      selectedFiles
    );

    if (succeeded > 0 && failed === 0) {
      toast({
        title: "PDF analysis complete",
        description: `Analyzed ${succeeded} ${succeeded === 1 ? "PDF" : "PDFs"} in "${activeFolder.name}".`,
        variant: "success",
      });
    } else if (failed > 0) {
      toast({
        title:
          succeeded > 0 ? "Completed with errors" : "PDF analysis failed",
        description: `${succeeded} succeeded, ${failed} failed. Check the pipeline card for details.`,
        variant: "error",
      });
    }
  };

  const handleFilesSelected = async (selectedFiles: File[]) => {
    if (!activeFolder) return;
    if (!getStoredGeminiApiKey()) {
      setPendingFiles(selectedFiles);
      setApiKeyModalOpen(true);
      return;
    }
    await processFiles(selectedFiles);
  };

  const handleReanalyzeFile = async (file: StudyFile) => {
    const ok = await reanalyzeFile(file.id, activeFolder?.name);
    if (ok) {
      toast({
        title: "Topic Map updated",
        description: `Re-analyzed "${file.name}".`,
        variant: "success",
      });
    } else {
      toast({
        title: "Re-analysis failed",
        description: `Could not analyze "${file.name}".`,
        variant: "error",
      });
    }
  };

  const handleDeleteFile = async (file: StudyFile) => {
    await deleteFile(file.id);
    toast({
      title: "PDF removed",
      description: `Deleted "${file.name}" and its Topic Map entries.`,
      variant: "info",
    });
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    try {
      await seedSampleFolders();
      toast({
        title: "Sample subjects created",
        description: "Added Computer Science, Molecular Biology, and Linear Algebra.",
        variant: "success",
      });
    } finally {
      setSeeding(false);
    }
  };

  const canDropOnFolder = (targetId: string): boolean => {
    if (!draggingFolderId) return false;
    const dragged = folders.find((f) => f.id === draggingFolderId);
    if (!dragged || dragged.parentId === targetId) return false;
    return !isDescendantOrSelf(folders, targetId, draggingFolderId);
  };

  const handleCardDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetCardId(null);

    const draggedId =
      draggingFolderId || e.dataTransfer.getData("text/plain") || null;
    setDraggingFolderId(null);
    if (!draggedId || !canDropOnFolder(targetId)) return;

    try {
      const moved = await moveFolder(draggedId, targetId);
      const dest = folders.find((f) => f.id === targetId);
      toast({
        title: "Folder moved",
        description: `Moved "${moved.name}" into "${dest?.name ?? "folder"}".`,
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

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1440px] gap-7 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* Sidebar Tree */}
      <Sidebar
        onCreateFolder={openCreateModal}
        onEditFolder={openEditModal}
        onDeleteFolder={(folder) => setDeletingFolder(folder)}
      />

      {/* Main Content */}
      <main id="main-content" className="flex min-w-0 flex-1 flex-col gap-7">
        {/* Top Bar */}
        <header className="glass-surface glass-popup flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open folder sidebar"
              className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] glass-surface-subtle text-[var(--text-primary)] lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <Breadcrumbs />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <GlassButton
              variant="primary"
              size="sm"
              leftIcon={<FolderPlus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => openCreateModal(activeFolderId)}
            >
              <span className="hidden sm:inline">
                {activeFolderId ? "New Subfolder" : "New Subject"}
              </span>
              <span className="sm:hidden">New</span>
            </GlassButton>
            <HeaderControls />
          </div>
        </header>

        {/* Active Folder Banner OR Root Intro */}
        {activeFolder ? (
          <motion.section
            key={activeFolder.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <GlassCard variant="elevated" liquidEdge className="p-5 sm:p-6">
              {(() => {
                const colorCfg = getFolderColorConfig(activeFolder.color);
                const subCount = childCountByParent.get(activeFolder.id) ?? 0;

                return (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px]"
                        style={{
                          backgroundColor: colorCfg.softBg,
                          color: colorCfg.text,
                          boxShadow: `inset 0 0 0 1px ${colorCfg.ring}`,
                        }}
                      >
                        <FolderIcon icon={activeFolder.icon} className="h-7 w-7" />
                      </div>
                      <div className="min-w-0">
                        <h1 className="truncate font-display text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                          {activeFolder.name}
                        </h1>
                        {(() => {
                          const pdfCount =
                            fileCountsByFolder[activeFolder.id] ?? files.length;
                          return (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {subCount} {subCount === 1 ? "subfolder" : "subfolders"} •{" "}
                              {pdfCount} {pdfCount === 1 ? "PDF" : "PDFs"}
                            </p>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/exam/${activeFolder.id}/setup`}>
                        <GlassButton
                          variant="primary"
                          size="sm"
                          leftIcon={<ClipboardList className="h-4 w-4" aria-hidden="true" />}
                        >
                          Practice Exam
                        </GlassButton>
                      </Link>
                      <Link href={`/slides/${activeFolder.id}`}>
                        <GlassButton
                          variant="secondary"
                          size="sm"
                          leftIcon={<Presentation className="h-4 w-4" aria-hidden="true" />}
                        >
                          Generate Slides
                        </GlassButton>
                      </Link>
                      <GlassButton
                        variant="secondary"
                        size="sm"
                        leftIcon={<FileUp className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => pdfInputRef.current?.click()}
                      >
                        Upload PDFs
                      </GlassButton>
                      <GlassButton
                        variant="ghost"
                        size="sm"
                        leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => openEditModal(activeFolder)}
                      >
                        Customize
                      </GlassButton>
                      <GlassButton
                        variant="ghost"
                        size="sm"
                        leftIcon={<Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />}
                        onClick={() => setDeletingFolder(activeFolder)}
                      >
                        <span className="text-[var(--status-danger)]">Delete</span>
                      </GlassButton>
                    </div>
                  </div>
                );
              })()}
            </GlassCard>
          </motion.section>
        ) : (
          <GlassCard variant="elevated" liquidEdge className="p-5 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <span className="glass-surface glass-surface-subtle inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--accent-primary)]">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  IndexedDB Local-First Library
                </span>
                <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Subject Folders
                </h1>
                <p className="max-w-xl text-sm text-[var(--text-secondary)]">
                  Organize courses into nested folders, customize icons and colors,
                  or drag and drop folders in the sidebar to restructure your library.
                </p>
              </div>
              {folders.length === 0 && hasLoaded && (
                <GlassButton
                  variant="secondary"
                  size="sm"
                  loading={seeding}
                  leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                  onClick={handleSeedSamples}
                >
                  Load Sample Subjects
                </GlassButton>
              )}
            </div>
          </GlassCard>
        )}

        {/* Search Banner when searching */}
        {searchQuery.trim() !== "" && (
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              Showing {displayedFolders.length}{" "}
              {displayedFolders.length === 1 ? "folder" : "folders"} matching
              &ldquo;{searchQuery}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Clear search
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {!hasLoaded && isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <GlassCard key={n} className="p-5 space-y-3">
                <Skeleton className="h-10 w-10 rounded-[12px]" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/3" />
              </GlassCard>
            ))}
          </div>
        ) : displayedFolders.length > 0 ? (
          <section
            aria-label={activeFolder ? "Subfolders" : "Subject folders"}
            className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
          >
            {displayedFolders.map((folder, idx) => {
              const colorCfg = getFolderColorConfig(folder.color);
              const subCount = childCountByParent.get(folder.id) ?? 0;
              const isDropTarget = dropTargetCardId === folder.id;
              const validDrop = canDropOnFolder(folder.id);

              return (
                <div
                  key={folder.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggingFolderId(folder.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", folder.id);
                  }}
                  onDragEnd={() => {
                    setDraggingFolderId(null);
                    setDropTargetCardId(null);
                  }}
                  onDragOver={(e) => {
                    if (!canDropOnFolder(folder.id)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dropTargetCardId !== folder.id) {
                      setDropTargetCardId(folder.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dropTargetCardId === folder.id) {
                      setDropTargetCardId(null);
                    }
                  }}
                  onDrop={(e) => handleCardDrop(e, folder.id)}
                  className="h-full"
                >
                  <GlassCard
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.2) }}
                    className={cn(
                      "group relative flex h-full flex-col justify-between p-5 transition-all hover:-translate-y-0.5",
                      draggingFolderId === folder.id && "opacity-50",
                      isDropTarget &&
                        validDrop &&
                        "ring-2 ring-[var(--accent-primary)]"
                    )}
                  >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className="focus-ring flex min-w-0 flex-1 items-start gap-3.5 rounded-[12px] text-left cursor-pointer"
                    >
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px]"
                        style={{
                          backgroundColor: colorCfg.softBg,
                          color: colorCfg.text,
                          boxShadow: `inset 0 0 0 1px ${colorCfg.ring}`,
                        }}
                      >
                        <FolderIcon icon={folder.icon} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-display text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                          {folder.name}
                        </h2>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {subCount}{" "}
                          {subCount === 1 ? "subfolder" : "subfolders"} •{" "}
                          {fileCountsByFolder[folder.id] ?? 0}{" "}
                          {(fileCountsByFolder[folder.id] ?? 0) === 1
                            ? "PDF"
                            : "PDFs"}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => openEditModal(folder)}
                        aria-label={`Customize ${folder.name}`}
                        title="Customize"
                        className="focus-ring flex h-8 w-8 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingFolder(folder)}
                        aria-label={`Delete ${folder.name}`}
                        title="Delete"
                        className="focus-ring flex h-8 w-8 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--status-danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  </GlassCard>
                </div>
              );
            })}
          </section>
        ) : !activeFolder || searchQuery.trim() !== "" ? (
          <GlassCard className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="glass-surface glass-surface-subtle mb-4 flex h-12 w-12 items-center justify-center rounded-[16px] text-[var(--accent-primary)]">
              <FolderOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              {searchQuery.trim()
                ? "No matching folders"
                : "Your subject library is empty"}
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
              {searchQuery.trim()
                ? `No folders matched "${searchQuery}". Try a different search term.`
                : "Create your first subject folder to start organizing study PDFs, practice exams, and slide decks."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {searchQuery.trim() ? (
                <GlassButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setSearchQuery("")}
                >
                  Clear Search
                </GlassButton>
              ) : (
                <GlassButton
                  variant="primary"
                  size="sm"
                  leftIcon={<FolderPlus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => openCreateModal(activeFolderId)}
                >
                  Create Subject Folder
                </GlassButton>
              )}
            </div>
          </GlassCard>
        ) : null}

        {/* Active Folder PDF Upload, Files & Topic Map (Step 3) */}
        {activeFolder && searchQuery.trim() === "" && (
          <div className="space-y-7">
            <section aria-label="Study PDFs" className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <FileText
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Study PDFs
                  </h2>
                  <span className="glass-surface-subtle rounded-full px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
                    {files.length}
                  </span>
                </div>
              </div>

              <PdfDropzone
                folderName={activeFolder.name}
                inputRef={pdfInputRef}
                onFilesSelected={handleFilesSelected}
              />

              <AnalysisProgressList
                jobs={activeFolderJobs}
                onDismiss={dismissJob}
                onClearCompleted={clearCompletedJobs}
              />

              {isFilesLoading && files.length === 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {[1, 2].map((n) => (
                    <GlassCard key={n} className="space-y-3 p-5">
                      <Skeleton className="h-28 w-full rounded-[12px]" />
                      <Skeleton className="h-5 w-3/4" />
                      <Skeleton className="h-4 w-1/2" />
                    </GlassCard>
                  ))}
                </div>
              ) : files.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {files.map((file) => (
                    <StudyFileCard
                      key={file.id}
                      file={file}
                      topicCount={topicCountByFile.get(file.id) ?? 0}
                      onReanalyze={handleReanalyzeFile}
                      onDelete={handleDeleteFile}
                    />
                  ))}
                </div>
              ) : null}
            </section>

            <TopicMapSection files={files} topics={topics} />

            <FolderDecksSection
              folderId={activeFolder.id}
              folderName={activeFolder.name}
            />
          </div>
        )}
      </main>

      {/* Create / Edit Modal */}
      <FolderModal
        open={folderModalState.open}
        onClose={() =>
          setFolderModalState((prev) => ({ ...prev, open: false }))
        }
        mode={folderModalState.mode}
        folder={folderModalState.folder}
        defaultParentId={folderModalState.defaultParentId}
      />

      {/* Delete Confirmation Modal */}
      <DeleteFolderModal
        folder={deletingFolder}
        onClose={() => setDeletingFolder(null)}
      />

      {/* Gemini API Key Modal */}
      <ApiKeyModal
        open={apiKeyModalOpen}
        onClose={() => {
          setApiKeyModalOpen(false);
          setPendingFiles(null);
        }}
        onSave={(apiKey) => {
          setStoredGeminiApiKey(apiKey);
          setApiKeyModalOpen(false);
          const filesToProcess = pendingFiles;
          setPendingFiles(null);
          if (filesToProcess && filesToProcess.length > 0) {
            void processFiles(filesToProcess);
          }
        }}
      />
    </div>
  );
}
