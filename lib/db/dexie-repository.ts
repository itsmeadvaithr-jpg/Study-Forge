import { db } from "./database";
import type { IStorageRepository } from "./repository";
import type {
  CreateFolderInput,
  Exam,
  ExamAttempt,
  Folder,
  FolderDescendantStats,
  SlideDeck,
  StudyFile,
  TopicSummary,
  UpdateFolderInput,
} from "./types";

function sortFolders(folders: Folder[]): Folder[] {
  return [...folders].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.createdAt - b.createdAt;
  });
}

export class DexieRepository implements IStorageRepository {
  async getAllFolders(): Promise<Folder[]> {
    const all = await db.folders.toArray();
    return sortFolders(all);
  }

  async getFolderById(id: string): Promise<Folder | undefined> {
    return db.folders.get(id);
  }

  async getChildFolders(parentId: string | null): Promise<Folder[]> {
    // IndexedDB does not index null values, so filter in memory for root folders.
    if (parentId === null) {
      const all = await db.folders.toArray();
      return sortFolders(all.filter((f) => f.parentId === null));
    }
    const children = await db.folders.where("parentId").equals(parentId).toArray();
    return sortFolders(children);
  }

  async createFolder(input: CreateFolderInput): Promise<Folder> {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error("Folder name cannot be empty.");
    }

    const parentId = input.parentId ?? null;
    if (parentId !== null) {
      const parent = await db.folders.get(parentId);
      if (!parent) {
        throw new Error("Parent folder does not exist.");
      }
    }

    const siblings = await this.getChildFolders(parentId);
    const maxOrder = siblings.reduce((max, f) => Math.max(max, f.order), -1);
    const now = Date.now();

    const folder: Folder = {
      id: crypto.randomUUID(),
      name: trimmedName,
      parentId,
      color: input.color ?? "blue",
      icon: input.icon ?? "folder",
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };

    await db.folders.add(folder);
    return folder;
  }

  async updateFolder(id: string, input: UpdateFolderInput): Promise<Folder> {
    const existing = await db.folders.get(id);
    if (!existing) {
      throw new Error("Folder not found.");
    }

    if (input.parentId !== undefined && input.parentId !== existing.parentId) {
      await this.moveFolder(id, input.parentId);
    }

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) {
      throw new Error("Folder name cannot be empty.");
    }

    const refreshed = (await db.folders.get(id)) ?? existing;
    const updated: Folder = {
      ...refreshed,
      name: nextName,
      color: input.color ?? refreshed.color,
      icon: input.icon ?? refreshed.icon,
      order: input.order ?? refreshed.order,
      updatedAt: Date.now(),
    };

    await db.folders.put(updated);
    return updated;
  }

  async moveFolder(id: string, newParentId: string | null): Promise<Folder> {
    const folder = await db.folders.get(id);
    if (!folder) {
      throw new Error("Folder not found.");
    }

    if (id === newParentId) {
      throw new Error("Cannot move a folder into itself.");
    }

    if (folder.parentId === newParentId) {
      return folder;
    }

    const allFolders = await db.folders.toArray();
    const byId = new Map(allFolders.map((f) => [f.id, f]));

    if (newParentId !== null) {
      if (!byId.has(newParentId)) {
        throw new Error("Destination folder does not exist.");
      }
      // Walk up from destination to root to prevent cycles.
      let cursor: string | null = newParentId;
      while (cursor !== null) {
        if (cursor === id) {
          throw new Error("Cannot move a folder into one of its subfolders.");
        }
        cursor = byId.get(cursor)?.parentId ?? null;
      }
    }

    const siblings = allFolders.filter(
      (f) => f.parentId === newParentId && f.id !== id
    );
    const maxOrder = siblings.reduce((max, f) => Math.max(max, f.order), -1);

    const updated: Folder = {
      ...folder,
      parentId: newParentId,
      order: maxOrder + 1,
      updatedAt: Date.now(),
    };

    await db.folders.put(updated);
    return updated;
  }

  private async collectDescendantFolderIds(rootId: string): Promise<string[]> {
    const allFolders = await db.folders.toArray();
    const childrenMap = new Map<string, string[]>();
    for (const f of allFolders) {
      if (f.parentId !== null) {
        const list = childrenMap.get(f.parentId) ?? [];
        list.push(f.id);
        childrenMap.set(f.parentId, list);
      }
    }

    const result: string[] = [rootId];
    const queue: string[] = [rootId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const kids = childrenMap.get(current) ?? [];
      for (const kid of kids) {
        result.push(kid);
        queue.push(kid);
      }
    }
    return result;
  }

  async getFolderDescendantStats(id: string): Promise<FolderDescendantStats> {
    const folderIds = await this.collectDescendantFolderIds(id);
    const [fileCount, examCount, deckCount] = await Promise.all([
      db.files.where("folderId").anyOf(folderIds).count(),
      db.exams.where("folderId").anyOf(folderIds).count(),
      db.decks.where("folderId").anyOf(folderIds).count(),
    ]);

    return {
      subfolderCount: Math.max(0, folderIds.length - 1),
      fileCount,
      examCount,
      deckCount,
    };
  }

  async deleteFolderCascade(id: string): Promise<void> {
    const folderIds = await this.collectDescendantFolderIds(id);

    await db.transaction(
      "rw",
      [db.folders, db.files, db.topics, db.exams, db.attempts, db.decks],
      async () => {
        await db.attempts.where("folderId").anyOf(folderIds).delete();
        await db.exams.where("folderId").anyOf(folderIds).delete();
        await db.topics.where("folderId").anyOf(folderIds).delete();
        await db.files.where("folderId").anyOf(folderIds).delete();
        await db.decks.where("folderId").anyOf(folderIds).delete();
        await db.folders.bulkDelete(folderIds);
      }
    );
  }

  async searchFolders(query: string): Promise<Folder[]> {
    const normalized = query.trim().toLowerCase();
    const all = await this.getAllFolders();
    if (!normalized) return all;
    return all.filter((f) => f.name.toLowerCase().includes(normalized));
  }

  // Study Files (Step 3+)
  async getFilesByFolder(folderId: string): Promise<StudyFile[]> {
    return db.files.where("folderId").equals(folderId).sortBy("createdAt");
  }

  async getFileCountsByFolder(): Promise<Record<string, number>> {
    const counts: Record<string, number> = {};
    await db.files.each((file) => {
      counts[file.folderId] = (counts[file.folderId] ?? 0) + 1;
    });
    return counts;
  }

  async getFileById(id: string): Promise<StudyFile | undefined> {
    return db.files.get(id);
  }

  async saveFile(file: StudyFile): Promise<StudyFile> {
    await db.files.put(file);
    return file;
  }

  async deleteFile(id: string): Promise<void> {
    await db.transaction("rw", [db.files, db.topics], async () => {
      await db.topics.where("fileId").equals(id).delete();
      await db.files.delete(id);
    });
  }

  // Topic Summaries (Step 3+)
  async getTopicsByFolder(folderId: string): Promise<TopicSummary[]> {
    return db.topics.where("folderId").equals(folderId).sortBy("createdAt");
  }

  async saveTopics(topics: TopicSummary[]): Promise<void> {
    await db.topics.bulkPut(topics);
  }

  async replaceTopicsForFile(
    fileId: string,
    topics: TopicSummary[]
  ): Promise<void> {
    await db.transaction("rw", [db.topics], async () => {
      await db.topics.where("fileId").equals(fileId).delete();
      if (topics.length > 0) {
        await db.topics.bulkPut(topics);
      }
    });
  }

  // Exams & Attempts (Step 4-6+)
  async getExamsByFolder(folderId: string): Promise<Exam[]> {
    return db.exams.where("folderId").equals(folderId).sortBy("createdAt");
  }

  async getExamById(id: string): Promise<Exam | undefined> {
    return db.exams.get(id);
  }

  async saveExam(exam: Exam): Promise<Exam> {
    await db.exams.put(exam);
    return exam;
  }

  async deleteExam(id: string): Promise<void> {
    await db.transaction("rw", [db.exams, db.attempts], async () => {
      await db.attempts.where("examId").equals(id).delete();
      await db.exams.delete(id);
    });
  }

  async getAttemptsByExam(examId: string): Promise<ExamAttempt[]> {
    return db.attempts.where("examId").equals(examId).sortBy("startedAt");
  }

  async getAttemptsByFolder(folderId: string): Promise<ExamAttempt[]> {
    return db.attempts.where("folderId").equals(folderId).sortBy("startedAt");
  }

  async saveAttempt(attempt: ExamAttempt): Promise<ExamAttempt> {
    await db.attempts.put(attempt);
    return attempt;
  }

  // Slide Decks (Step 7+)
  async getDecksByFolder(folderId: string): Promise<SlideDeck[]> {
    return db.decks.where("folderId").equals(folderId).sortBy("createdAt");
  }

  async getDeckById(id: string): Promise<SlideDeck | undefined> {
    return db.decks.get(id);
  }

  async saveDeck(deck: SlideDeck): Promise<SlideDeck> {
    await db.decks.put(deck);
    return deck;
  }

  async deleteDeck(id: string): Promise<void> {
    await db.decks.delete(id);
  }
}
