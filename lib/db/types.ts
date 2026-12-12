export type FolderColorKey =
  | "blue"
  | "purple"
  | "emerald"
  | "amber"
  | "rose"
  | "cyan"
  | "indigo"
  | "slate";

export type FolderIconKey =
  | "folder"
  | "book-open"
  | "atom"
  | "code"
  | "calculator"
  | "flask"
  | "globe"
  | "graduation-cap"
  | "cpu"
  | "microscope"
  | "scale"
  | "palette";

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color: FolderColorKey;
  icon: FolderIconKey;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface CreateFolderInput {
  name: string;
  parentId?: string | null;
  color?: FolderColorKey;
  icon?: FolderIconKey;
}

export interface UpdateFolderInput {
  name?: string;
  parentId?: string | null;
  color?: FolderColorKey;
  icon?: FolderIconKey;
  order?: number;
}

export interface StudyFile {
  id: string;
  folderId: string;
  name: string;
  size: number;
  mimeType: string;
  pageCount: number;
  blob: Blob;
  thumbnailDataUrl?: string;
  analysisStatus: "pending" | "analyzing" | "ready" | "error";
  analysisError?: string;
  createdAt: number;
  updatedAt: number;
}

export interface TopicSummary {
  id: string;
  fileId: string;
  folderId: string;
  title: string;
  summary: string;
  keyConcepts: string[];
  pageRange?: string;
  createdAt: number;
}

export type QuestionType = "mcq" | "multi_select" | "true_false" | "short_answer";
export type DifficultyLevel = "easy" | "medium" | "hard";

export interface ExamQuestion {
  id: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  topic: string;
  prompt: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation: string;
  points: number;
}

export interface Exam {
  id: string;
  folderId: string;
  title: string;
  fileIds: string[];
  difficulty: DifficultyLevel | "mixed";
  questionCount: number;
  timerMinutes: number | null;
  questions: ExamQuestion[];
  createdAt: number;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  folderId: string;
  answers: Record<string, string | string[]>;
  flaggedIds?: string[];
  currentQuestionIndex?: number;
  score: number | null;
  maxScore: number;
  status: "in_progress" | "completed";
  startedAt: number;
  completedAt: number | null;
  gradingFeedback?: Record<
    string,
    { score: number; maxScore: number; feedback: string }
  >;
}

export interface SlideItem {
  id: string;
  title: string;
  bullets: string[];
  speakerNotes?: string;
  layout?: "title" | "bullets" | "two-column" | "summary";
}

export interface SlideDeck {
  id: string;
  folderId: string;
  title: string;
  fileIds: string[];
  slides: SlideItem[];
  presentonId?: string;
  presentonPath?: string;
  presentonEditPath?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FolderDescendantStats {
  subfolderCount: number;
  fileCount: number;
  examCount: number;
  deckCount: number;
}

export interface CustomBackgroundRecord {
  theme: "light" | "dark";
  blob: Blob;
  fileName: string;
  mimeType: string;
  updatedAt: number;
  accent?: {
    primary: string;
    hover: string;
    soft: string;
    secondary: string;
    shadow: string;
  };
}
