import Dexie, { type EntityTable } from "dexie";
import type {
  Exam,
  ExamAttempt,
  Folder,
  SlideDeck,
  StudyFile,
  TopicSummary,
} from "./types";

export class StudyForgeDB extends Dexie {
  folders!: EntityTable<Folder, "id">;
  files!: EntityTable<StudyFile, "id">;
  topics!: EntityTable<TopicSummary, "id">;
  exams!: EntityTable<Exam, "id">;
  attempts!: EntityTable<ExamAttempt, "id">;
  decks!: EntityTable<SlideDeck, "id">;

  constructor() {
    super("StudyForgeDB");

    this.version(1).stores({
      folders: "id, parentId, name, order, createdAt, updatedAt",
      files: "id, folderId, name, analysisStatus, createdAt",
      topics: "id, fileId, folderId, title, createdAt",
      exams: "id, folderId, createdAt",
      attempts: "id, examId, folderId, status, startedAt",
      decks: "id, folderId, createdAt",
    });
  }
}

export const db = new StudyForgeDB();
