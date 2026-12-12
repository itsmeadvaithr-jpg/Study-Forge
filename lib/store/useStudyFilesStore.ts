"use client";

import { create } from "zustand";
import { fetchWithRetry, toFriendlyErrorMessage } from "@/lib/ai/fetch-with-retry";
import type { ExtractedTopic } from "@/lib/ai/schemas";
import {
  storageRepository,
  type StudyFile,
  type TopicSummary,
} from "@/lib/db";
import { chunkPdfBlob, generatePdfThumbnail } from "@/lib/pdf";

export type AnalysisStage =
  | "reading"
  | "chunking"
  | "analyzing"
  | "validating"
  | "done"
  | "error";

export interface AnalysisJobProgress {
  jobId: string;
  fileId?: string;
  folderId: string;
  fileName: string;
  stage: AnalysisStage;
  progress: number; // 0-100
  message: string;
  chunkIndex?: number;
  totalChunks?: number;
  wasChunked?: boolean;
  topicCount?: number;
  error?: string;
  updatedAt: number;
}

interface StudyFilesState {
  activeFolderId: string | null;
  files: StudyFile[];
  topics: TopicSummary[];
  fileCountsByFolder: Record<string, number>;
  isLoading: boolean;
  jobs: Record<string, AnalysisJobProgress>;

  refreshFileCounts: () => Promise<void>;
  loadFolderContent: (folderId: string | null) => Promise<void>;
  uploadAndAnalyzeFiles: (
    folderId: string,
    folderName: string | undefined,
    rawFiles: File[]
  ) => Promise<{ succeeded: number; failed: number }>;
  reanalyzeFile: (fileId: string, folderName?: string) => Promise<boolean>;
  deleteFile: (fileId: string) => Promise<void>;
  dismissJob: (jobId: string) => void;
  clearCompletedJobs: () => void;
}

async function analyzeStudyFileWithChunks(
  studyFile: StudyFile,
  folderName: string | undefined,
  jobId: string,
  updateJob: (patch: Partial<AnalysisJobProgress>) => void
): Promise<number> {
  updateJob({
    stage: "chunking",
    progress: 28,
    message: "Inspecting PDF pages & size...",
  });

  const { totalPages, chunks, wasChunked } = await chunkPdfBlob(
    studyFile.blob,
    (current, estimated) => {
      updateJob({
        stage: "chunking",
        progress: 28 + Math.min(10, Math.round((current / estimated) * 10)),
        message:
          estimated > 1
            ? `Splitting oversized PDF (part ${current} of ~${estimated})...`
            : "Preparing document for analysis...",
      });
    }
  );

  if (studyFile.pageCount !== totalPages) {
    studyFile = {
      ...studyFile,
      pageCount: totalPages,
      updatedAt: Date.now(),
    };
    await storageRepository.saveFile(studyFile);
  }

  const collectedTopics: TopicSummary[] = [];

  for (const chunk of chunks) {
    const chunkBaseProgress =
      38 + Math.round((chunk.index / chunks.length) * 50);

    updateJob({
      stage: "analyzing",
      progress: chunkBaseProgress,
      chunkIndex: chunk.index,
      totalChunks: chunks.length,
      wasChunked,
      message: wasChunked
        ? `Analyzing chunk ${chunk.index + 1} of ${chunks.length} (pp. ${chunk.pageRange})...`
        : "Analyzing document with Gemini...",
    });

    const apiKey =
      typeof window !== "undefined"
        ? window.localStorage.getItem("study_architect_gemini_api_key")?.trim()
        : "";

    const response = await fetchWithRetry(
      "/api/analyze",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { "x-gemini-api-key": apiKey } : {}),
        },
        body: JSON.stringify({
          fileName: studyFile.name,
          folderName,
          chunkIndex: chunk.index,
          totalChunks: chunk.totalChunks,
          pageRange: chunk.pageRange,
          pdfBase64: chunk.base64,
        }),
      },
      {
        onRetry: (attempt, _delayMs, reason) => {
          updateJob({
            stage: "analyzing",
            progress: chunkBaseProgress,
            message: `${reason} — retrying${wasChunked ? ` chunk ${chunk.index + 1}` : ""} (attempt ${attempt})...`,
          });
        },
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      topics?: ExtractedTopic[];
      error?: string;
    };

    if (!response.ok || !payload.topics) {
      throw new Error(
        toFriendlyErrorMessage(
          payload.error || `Analysis failed with status ${response.status}.`
        )
      );
    }

    const now = Date.now();
    for (const item of payload.topics) {
      collectedTopics.push({
        id: crypto.randomUUID(),
        fileId: studyFile.id,
        folderId: studyFile.folderId,
        title: item.title,
        summary: item.summary,
        keyConcepts: item.keyConcepts,
        pageRange: item.pageRange || (wasChunked ? chunk.pageRange : undefined),
        createdAt: now + collectedTopics.length,
      });
    }
  }

  updateJob({
    stage: "validating",
    progress: 92,
    message: "Saving Topic Map to local library...",
  });

  await storageRepository.replaceTopicsForFile(studyFile.id, collectedTopics);

  await storageRepository.saveFile({
    ...studyFile,
    analysisStatus: "ready",
    analysisError: undefined,
    updatedAt: Date.now(),
  });

  updateJob({
    stage: "done",
    progress: 100,
    topicCount: collectedTopics.length,
    message: `Extracted ${collectedTopics.length} ${
      collectedTopics.length === 1 ? "topic" : "topics"
    }`,
  });

  return collectedTopics.length;
}

export const useStudyFilesStore = create<StudyFilesState>((set, get) => ({
  activeFolderId: null,
  files: [],
  topics: [],
  fileCountsByFolder: {},
  isLoading: false,
  jobs: {},

  refreshFileCounts: async () => {
    const fileCountsByFolder = await storageRepository.getFileCountsByFolder();
    set({ fileCountsByFolder });
  },

  loadFolderContent: async (folderId) => {
    set({ activeFolderId: folderId });
    if (!folderId) {
      const fileCountsByFolder = await storageRepository.getFileCountsByFolder();
      set({ files: [], topics: [], fileCountsByFolder, isLoading: false });
      return;
    }

    set({ isLoading: true });
    try {
      const [files, topics, fileCountsByFolder] = await Promise.all([
        storageRepository.getFilesByFolder(folderId),
        storageRepository.getTopicsByFolder(folderId),
        storageRepository.getFileCountsByFolder(),
      ]);

      if (get().activeFolderId === folderId) {
        set({ files, topics, fileCountsByFolder, isLoading: false });
      }
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  uploadAndAnalyzeFiles: async (folderId, folderName, rawFiles) => {
    let succeeded = 0;
    let failed = 0;

    const processSingleFile = async (rawFile: File) => {
      const jobId = crypto.randomUUID();
      const updateJob = (patch: Partial<AnalysisJobProgress>) => {
        set((state) => {
          const existing = state.jobs[jobId];
          if (!existing) return state;
          return {
            jobs: {
              ...state.jobs,
              [jobId]: { ...existing, ...patch, updatedAt: Date.now() },
            },
          };
        });
      };

      set((state) => ({
        jobs: {
          ...state.jobs,
          [jobId]: {
            jobId,
            folderId,
            fileName: rawFile.name,
            stage: "reading",
            progress: 8,
            message: "Reading PDF & rendering thumbnail...",
            updatedAt: Date.now(),
          },
        },
      }));

      let savedFile: StudyFile | null = null;

      try {
        const isPdf =
          rawFile.type === "application/pdf" ||
          rawFile.name.toLowerCase().endsWith(".pdf");

        if (!isPdf) {
          throw new Error("Only PDF files are supported.");
        }
        if (rawFile.size === 0) {
          throw new Error("PDF file is empty.");
        }

        let pageCount = 1;
        let thumbnailDataUrl: string | undefined;
        try {
          const thumb = await generatePdfThumbnail(rawFile);
          pageCount = thumb.pageCount;
          thumbnailDataUrl = thumb.thumbnailDataUrl;
        } catch {
          // Fallback if thumbnail rendering fails; pdf-lib will still inspect pages
          pageCount = 1;
        }

        const now = Date.now();
        savedFile = {
          id: crypto.randomUUID(),
          folderId,
          name: rawFile.name,
          size: rawFile.size,
          mimeType: "application/pdf",
          pageCount,
          blob: rawFile,
          thumbnailDataUrl,
          analysisStatus: "analyzing",
          createdAt: now,
          updatedAt: now,
        };

        await storageRepository.saveFile(savedFile);
        updateJob({ fileId: savedFile.id, progress: 20 });

        await get().loadFolderContent(folderId);

        await analyzeStudyFileWithChunks(
          savedFile,
          folderName,
          jobId,
          updateJob
        );

        await get().loadFolderContent(folderId);
        succeeded += 1;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to process PDF.";
        if (savedFile) {
          await storageRepository.saveFile({
            ...savedFile,
            analysisStatus: "error",
            analysisError: errorMessage,
            updatedAt: Date.now(),
          });
          await get().loadFolderContent(folderId);
        }
        updateJob({
          stage: "error",
          progress: 100,
          error: errorMessage,
          message: errorMessage,
        });
        failed += 1;
      }
    };

    for (const file of rawFiles) {
      await processSingleFile(file);
    }

    return { succeeded, failed };
  },

  reanalyzeFile: async (fileId, folderName) => {
    const existing = await storageRepository.getFileById(fileId);
    if (!existing) return false;

    const jobId = crypto.randomUUID();
    const updateJob = (patch: Partial<AnalysisJobProgress>) => {
      set((state) => {
        const current = state.jobs[jobId];
        if (!current) return state;
        return {
          jobs: {
            ...state.jobs,
            [jobId]: { ...current, ...patch, updatedAt: Date.now() },
          },
        };
      });
    };

    set((state) => ({
      jobs: {
        ...state.jobs,
        [jobId]: {
          jobId,
          fileId: existing.id,
          folderId: existing.folderId,
          fileName: existing.name,
          stage: "chunking",
          progress: 20,
          message: "Preparing document for re-analysis...",
          updatedAt: Date.now(),
        },
      },
    }));

    const analyzingFile: StudyFile = {
      ...existing,
      analysisStatus: "analyzing",
      analysisError: undefined,
      updatedAt: Date.now(),
    };
    await storageRepository.saveFile(analyzingFile);
    await get().loadFolderContent(existing.folderId);

    try {
      await analyzeStudyFileWithChunks(
        analyzingFile,
        folderName,
        jobId,
        updateJob
      );
      await get().loadFolderContent(existing.folderId);
      return true;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Re-analysis failed.";
      await storageRepository.saveFile({
        ...analyzingFile,
        analysisStatus: "error",
        analysisError: errorMessage,
        updatedAt: Date.now(),
      });
      await get().loadFolderContent(existing.folderId);
      updateJob({
        stage: "error",
        progress: 100,
        error: errorMessage,
        message: errorMessage,
      });
      return false;
    }
  },

  deleteFile: async (fileId) => {
    const target = await storageRepository.getFileById(fileId);
    await storageRepository.deleteFile(fileId);
    if (target) {
      await get().loadFolderContent(target.folderId);
    } else {
      await get().refreshFileCounts();
    }
  },

  dismissJob: (jobId) => {
    set((state) => {
      const next = { ...state.jobs };
      delete next[jobId];
      return { jobs: next };
    });
  },

  clearCompletedJobs: () => {
    set((state) => {
      const next: Record<string, AnalysisJobProgress> = {};
      for (const [id, job] of Object.entries(state.jobs)) {
        if (job.stage !== "done" && job.stage !== "error") {
          next[id] = job;
        }
      }
      return { jobs: next };
    });
  },
}));
