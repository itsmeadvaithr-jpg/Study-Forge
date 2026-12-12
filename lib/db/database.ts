import Dexie, { type EntityTable } from "dexie";
import type {
  CustomBackgroundRecord,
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
  backgrounds!: EntityTable<CustomBackgroundRecord, "theme">;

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

    this.version(2).stores({
      folders: "id, parentId, name, order, createdAt, updatedAt",
      files: "id, folderId, name, analysisStatus, createdAt",
      topics: "id, fileId, folderId, title, createdAt",
      exams: "id, folderId, createdAt",
      attempts: "id, examId, folderId, status, startedAt",
      decks: "id, folderId, createdAt",
      backgrounds: "theme, updatedAt",
    });
  }
}

export const db = new StudyForgeDB();
