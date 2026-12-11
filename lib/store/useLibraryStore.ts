"use client";

import { create } from "zustand";
import {
  storageRepository,
  type CreateFolderInput,
  type Folder,
  type UpdateFolderInput,
} from "@/lib/db";

interface LibraryState {
  folders: Folder[];
  isLoading: boolean;
  hasLoaded: boolean;
  activeFolderId: string | null;
  expandedFolderIds: Record<string, boolean>;
  searchQuery: string;
  mobileSidebarOpen: boolean;
  draggingFolderId: string | null;

  loadFolders: () => Promise<void>;
  setActiveFolderId: (id: string | null) => void;
  toggleFolderExpanded: (id: string) => void;
  expandFolder: (id: string) => void;
  expandAncestors: (id: string) => void;
  setSearchQuery: (query: string) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setDraggingFolderId: (id: string | null) => void;

  createFolder: (input: CreateFolderInput) => Promise<Folder>;
  updateFolder: (id: string, input: UpdateFolderInput) => Promise<Folder>;
  moveFolder: (id: string, newParentId: string | null) => Promise<Folder>;
  deleteFolder: (id: string) => Promise<void>;
  seedSampleFolders: () => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  folders: [],
  isLoading: false,
  hasLoaded: false,
  activeFolderId: null,
  expandedFolderIds: {},
  searchQuery: "",
  mobileSidebarOpen: false,
  draggingFolderId: null,

  loadFolders: async () => {
    if (get().isLoading) return;
    set({ isLoading: true });
    try {
      const folders = await storageRepository.getAllFolders();
      set({ folders, hasLoaded: true, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  setActiveFolderId: (id) => {
    set({ activeFolderId: id, mobileSidebarOpen: false });
    if (id !== null) {
      get().expandAncestors(id);
    }
  },

  toggleFolderExpanded: (id) => {
    set((state) => ({
      expandedFolderIds: {
        ...state.expandedFolderIds,
        [id]: !state.expandedFolderIds[id],
      },
    }));
  },

  expandFolder: (id) => {
    set((state) => ({
      expandedFolderIds: {
        ...state.expandedFolderIds,
        [id]: true,
      },
    }));
  },

  expandAncestors: (id) => {
    const { folders, expandedFolderIds } = get();
    const byId = new Map(folders.map((f) => [f.id, f]));
    const nextExpanded = { ...expandedFolderIds };
    let cursor = byId.get(id)?.parentId ?? null;
    while (cursor !== null) {
      nextExpanded[cursor] = true;
      cursor = byId.get(cursor)?.parentId ?? null;
    }
    set({ expandedFolderIds: nextExpanded });
  },

  setSearchQuery: (query) => set({ searchQuery: query }),

  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  setDraggingFolderId: (id) => set({ draggingFolderId: id }),

  createFolder: async (input) => {
    const created = await storageRepository.createFolder(input);
    const folders = await storageRepository.getAllFolders();
    set((state) => ({
      folders,
      expandedFolderIds:
        created.parentId !== null
          ? { ...state.expandedFolderIds, [created.parentId]: true }
          : state.expandedFolderIds,
    }));
    return created;
  },

  updateFolder: async (id, input) => {
    const updated = await storageRepository.updateFolder(id, input);
    const folders = await storageRepository.getAllFolders();
    set({ folders });
    return updated;
  },

  moveFolder: async (id, newParentId) => {
    const moved = await storageRepository.moveFolder(id, newParentId);
    const folders = await storageRepository.getAllFolders();
    set((state) => ({
      folders,
      expandedFolderIds:
        newParentId !== null
          ? { ...state.expandedFolderIds, [newParentId]: true }
          : state.expandedFolderIds,
    }));
    return moved;
  },

  deleteFolder: async (id) => {
    const { folders, activeFolderId } = get();
    // Check if activeFolderId is the deleted folder or a descendant of it
    const byId = new Map(folders.map((f) => [f.id, f]));
    let shouldResetActive = false;
    let cursor: string | null = activeFolderId;
    while (cursor !== null) {
      if (cursor === id) {
        shouldResetActive = true;
        break;
      }
      cursor = byId.get(cursor)?.parentId ?? null;
    }

    const parentIdOfDeleted = byId.get(id)?.parentId ?? null;
    await storageRepository.deleteFolderCascade(id);
    const nextFolders = await storageRepository.getAllFolders();
    set({
      folders: nextFolders,
      activeFolderId: shouldResetActive ? parentIdOfDeleted : activeFolderId,
    });
  },

  seedSampleFolders: async () => {
    const cs = await storageRepository.createFolder({
      name: "Computer Science",
      color: "blue",
      icon: "code",
    });
    await storageRepository.createFolder({
      name: "Algorithms & Data Structures",
      parentId: cs.id,
      color: "indigo",
      icon: "cpu",
    });
    await storageRepository.createFolder({
      name: "Operating Systems",
      parentId: cs.id,
      color: "cyan",
      icon: "cpu",
    });

    const bio = await storageRepository.createFolder({
      name: "Molecular Biology",
      color: "emerald",
      icon: "microscope",
    });
    await storageRepository.createFolder({
      name: "Genetics & Transcription",
      parentId: bio.id,
      color: "emerald",
      icon: "flask",
    });

    await storageRepository.createFolder({
      name: "Linear Algebra",
      color: "purple",
      icon: "calculator",
    });

    const folders = await storageRepository.getAllFolders();
    set({
      folders,
      expandedFolderIds: {
        [cs.id]: true,
        [bio.id]: true,
      },
    });
  },
}));
