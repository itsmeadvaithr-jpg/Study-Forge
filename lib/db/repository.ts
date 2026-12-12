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

export interface IStorageRepository {
  // Folders
  getAllFolders(): Promise<Folder[]>;
  getFolderById(id: string): Promise<Folder | undefined>;
  getChildFolders(parentId: string | null): Promise<Folder[]>;
  createFolder(input: CreateFolderInput): Promise<Folder>;
  updateFolder(id: string, input: UpdateFolderInput): Promise<Folder>;
  moveFolder(id: string, newParentId: string | null): Promise<Folder>;
  getFolderDescendantStats(id: string): Promise<FolderDescendantStats>;
  deleteFolderCascade(id: string): Promise<void>;
  searchFolders(query: string): Promise<Folder[]>;

  // Study Files (Step 3+)
  getFilesByFolder(folderId: string): Promise<StudyFile[]>;
  getFileCountsByFolder(): Promise<Record<string, number>>;
  getFileById(id: string): Promise<StudyFile | undefined>;
  saveFile(file: StudyFile): Promise<StudyFile>;
  deleteFile(id: string): Promise<void>;

  // Topic Summaries (Step 3+)
  getTopicsByFolder(folderId: string): Promise<TopicSummary[]>;
  saveTopics(topics: TopicSummary[]): Promise<void>;
  replaceTopicsForFile(fileId: string, topics: TopicSummary[]): Promise<void>;

  // Exams & Attempts (Step 4-6+)
  getExamsByFolder(folderId: string): Promise<Exam[]>;
  getExamById(id: string): Promise<Exam | undefined>;
  saveExam(exam: Exam): Promise<Exam>;
  deleteExam(id: string): Promise<void>;

  getAttemptsByExam(examId: string): Promise<ExamAttempt[]>;
  getAttemptsByFolder(folderId: string): Promise<ExamAttempt[]>;
  saveAttempt(attempt: ExamAttempt): Promise<ExamAttempt>;

  // Slide Decks (Step 7+)
  getDecksByFolder(folderId: string): Promise<SlideDeck[]>;
  getDeckById(id: string): Promise<SlideDeck | undefined>;
  saveDeck(deck: SlideDeck): Promise<SlideDeck>;
  deleteDeck(id: string): Promise<void>;
}
