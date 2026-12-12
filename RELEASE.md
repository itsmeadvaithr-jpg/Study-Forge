# StudyForge — Release & Architecture Summary

> **Purpose:** Concise changelog and file-level summary so subsequent build steps can orient quickly without re-reading every file.

---

## Step 1 — Scaffold & Liquid Glass Design System (Completed)

### Summary
- Scaffolded Next.js 16 App Router project with TypeScript (`strict: true`), Tailwind CSS v4, ESLint, `framer-motion`, and `lucide-react`.
- Configured Google Fonts (`Inter`, `Inter_Tight`, `JetBrains_Mono`) and fluid `clamp()` typography scale in `app/globals.css`.
- Implemented light & dark theme tokens with `prefers-color-scheme` detection + manual `ThemeToggle` persisted in `localStorage`, plus global `<MotionConfig reducedMotion="user">`.
- Built the Liquid Glass surface system (`.glass-surface`, `.glass-surface-elevated`, `.glass-surface-subtle`, specular gradient border, pointer-reactive radial spotlight, optional `#liquid-glass-refraction` SVG filter with fallback) and drifting gradient mesh background.
- Built core UI primitives in `components/ui/`.
- Created `.env.example` documenting server-only `ANTHROPIC_API_KEY`.

### Key Files
- `app/globals.css` — CSS custom properties (light/dark), fluid type scale, `.glass-surface` recipe, `.focus-ring`, mesh drift animations, reduced-motion rules.
- `app/layout.tsx` — Loads `Inter`, `Inter_Tight`, `JetBrains_Mono`; wraps app in `ThemeProvider`, `LiquidBackground`, and `ToastContainer`.
- `app/(library)/page.tsx` — Step 1 StudyForge shell with hero card, capability grid, and interactive UI primitives preview modal.
- `components/theme/ThemeProvider.tsx` & `components/theme/ThemeToggle.tsx` — Theme context (`useTheme`) and animated sun/moon toggle.
- `components/layout/LiquidBackground.tsx` — Animated 4-blob gradient mesh + `#liquid-glass-refraction` SVG filter.
- `components/ui/GlassCard.tsx` — Pointer-reactive radial highlight, `variant` (`default | elevated | subtle`), `liquidEdge`, Framer Motion props.
- `components/ui/GlassButton.tsx` — `variant` (`primary | secondary | ghost | danger`), `size` (`sm | md | lg`), `loading`, icons.
- `components/ui/SegmentedControl.tsx` — Accessible `radiogroup` with Framer Motion `layoutId` spring pill.
- `components/ui/Toggle.tsx` — Accessible `role="switch"` with spring thumb.
- `components/ui/Modal.tsx` — Accessible `role="dialog"` with Escape close, backdrop blur, scroll lock.
- `components/ui/Toast.tsx` — `toast()` helper + `ToastContainer` (`aria-live="polite"`).
- `components/ui/Skeleton.tsx` — Glass pulse skeleton.
- `components/ui/index.ts` — Barrel exports for all UI primitives.
- `lib/utils.ts` — `cn()` class-name helper.

---

## Step 2 — Persistence & Folder Library (Completed)

### Summary
- Installed `dexie` (IndexedDB) and `zustand` for local-first persistence and UI state management.
- Defined domain types (`Folder`, `StudyFile`, `TopicSummary`, `Exam`, `ExamAttempt`, `SlideDeck`) and abstracted IndexedDB behind `IStorageRepository` + `DexieRepository` (`StudyForgeDB`).
- Implemented Zustand library store (`useLibraryStore`) for active folder selection, expanded tree state, search filtering, mobile drawer state, and folder CRUD/reparenting.
- Built nested subject folder management UI: recursive tree sidebar (`FolderTree`, `Sidebar`), `Breadcrumbs`, search filtering, create/customize modal (`FolderModal` with 8 color accents and 12 Lucide icons — zero emojis), cascading delete confirmation (`DeleteFolderModal`), and drag-and-drop reparenting with cycle prevention.

### Key Files
- `lib/db/types.ts` — Domain interfaces and input types for folders, files, topics, exams, attempts, and slide decks.
- `lib/db/repository.ts` — `IStorageRepository` storage abstraction.
- `lib/db/database.ts` — `StudyForgeDB` Dexie.js schema (`folders`, `files`, `topics`, `exams`, `attempts`, `decks`).
- `lib/db/dexie-repository.ts` — `DexieRepository` implementation with cycle-safe `moveFolder` and transactional `deleteFolderCascade`.
- `lib/db/index.ts` — Barrel exports and `storageRepository` singleton.
- `lib/folder-theme.ts` — Color accent palette and Lucide icon registry (no emojis).
- `lib/folder-tree.ts` — Pure tree builder, breadcrumb trail, cycle check, and search visibility helpers.
- `lib/store/useLibraryStore.ts` — Zustand store for folder library state and actions.
- `components/library/FolderModal.tsx` — Create/edit modal with live preview, parent selector, color swatches, and Lucide icon picker.
- `components/library/DeleteFolderModal.tsx` — Cascading delete confirmation showing nested subfolder/item counts.
- `components/library/FolderTree.tsx` — Recursive drag-and-drop folder tree with expand/collapse and quick actions.
- `components/library/Sidebar.tsx` — Sticky glass sidebar (desktop) + slide-over drawer (mobile) with search.
- `components/library/Breadcrumbs.tsx` — Clickable breadcrumb navigation bar.
- `components/library/LibraryWorkspace.tsx` — Main library workspace with active folder banner, subfolder grid, and empty states.
- `app/(library)/page.tsx` — Renders `LibraryWorkspace`.

---

## Step 3 — PDF Upload & Analysis (Completed)

### Summary
- Installed `pdfjs-dist`, `pdf-lib`, `@anthropic-ai/sdk`, and `zod`, and served `pdf.worker.min.mjs` from `public/`.
- Built client-side PDF utilities: `generatePdfThumbnail` (`pdfjs-dist` page count + page-1 WebP thumbnail rendering) and `chunkPdfBlob` (`pdf-lib` automatic page-slice chunking for PDFs exceeding 18 MB or 80 pages).
- Implemented `POST /api/analyze` (`app/api/analyze/route.ts`) using `@anthropic-ai/sdk` with `cache_control: { type: "ephemeral" }` on base64 PDF `document` blocks, strict Zod validation (`TopicExtractionResponseSchema`), and up to 3-attempt retry logic for malformed JSON/schema errors or transient API errors.
- Extended `IStorageRepository` and `DexieRepository` with `getFileCountsByFolder` and `replaceTopicsForFile`, and created `useStudyFilesStore` (`lib/store/useStudyFilesStore.ts`) to orchestrate staged analysis progress (`reading` -> `chunking` -> `analyzing` -> `validating` -> `done`/`error`).
- Built multi-file drag-and-drop upload (`PdfDropzone`), staged progress pipeline (`AnalysisProgressList`), PDF file cards with thumbnails & retry/delete (`StudyFileCard`), and searchable/filterable `TopicMapSection` cards (zero emojis, Lucide icons only), integrated into `LibraryWorkspace`.

### Key Files
- `lib/pdf/thumbnail.ts` — Browser `pdfjs-dist` page-1 thumbnail & page-count extractor.
- `lib/pdf/chunker.ts` — `pdf-lib` oversized PDF chunker (`MAX_CHUNK_BYTES = 18 MB`, `MAX_CHUNK_PAGES = 80`).
- `lib/ai/schemas.ts` — Zod schemas for `/api/analyze` requests and Claude Topic Map responses.
- `app/api/analyze/route.ts` — Server-only Route Handler using `@anthropic-ai/sdk` with prompt caching and retry.
- `lib/store/useStudyFilesStore.ts` — Zustand store for folder PDFs, topics, file counts, and staged analysis jobs.
- `components/files/PdfDropzone.tsx` — Multi-file PDF drag-and-drop and file picker.
- `components/files/AnalysisProgressList.tsx` — Staged progress UI with chunk indicator and stage pills.
- `components/files/StudyFileCard.tsx` — PDF card with page-1 thumbnail, size, page count, status, retry, and delete.
- `components/files/TopicMapSection.tsx` — Topic Map cards with source PDF filter pills, search, summaries, and key concepts.
- `public/pdf.worker.min.mjs` — Local PDF.js worker asset.

---

## Upcoming Steps
- **Step 8:** Polish, empty states, skeletons, backoff, WCAG AA & 360px responsive audit.

---

## Step 4 — Exam Setup & Generation (Completed)

### Summary
- Extended `lib/ai/schemas.ts` with `GenerateExamRequestSchema`, `GeneratedQuestionSchema` (with `.superRefine()` invariants for `mcq`, `multi_select`, `true_false`, and `short_answer`), and `GenerateExamResponseSchema`.
- Built `POST /api/generate-exam` (`app/api/generate-exam/route.ts`) using `@anthropic-ai/sdk` streaming (`client.messages.stream`), prompt caching (`cache_control: { type: "ephemeral" }`), NDJSON progress events (`status`, `progress`, `complete`, `error`), normalization, Zod validation, and up to 3 automatic retries with corrective feedback.
- Built `/exam/[id]/setup` (`app/exam/[id]/setup/page.tsx` + `components/exam/ExamSetupClient.tsx`) supporting folder/exam resolution, exam title, difficulty (`SegmentedControl`), question count slider & presets (`3–50`), question type multi-select, searchable topic filter with custom topic creation, pre-exam timer configuration (`Toggle` + presets + custom minutes + pace estimate), live streaming progress bar with cancel support, and IndexedDB persistence via `storageRepository.saveExam`.
- Wired a **Practice Exam** entry button in `components/library/LibraryWorkspace.tsx` when a subject folder is active.
- Zero emojis used anywhere in the UI or prompts.

### Key Files
- `lib/ai/schemas.ts` — Exam generation request/response & per-question-type Zod schemas.
- `app/api/generate-exam/route.ts` — Streaming NDJSON `POST /api/generate-exam` Route Handler.
- `components/exam/ExamSetupClient.tsx` — Liquid Glass exam setup & streaming generation UI.
- `app/exam/[id]/setup/page.tsx` — Dynamic App Router page for `/exam/[id]/setup`.
- `components/library/LibraryWorkspace.tsx` — Added **Practice Exam** navigation button for active folders.

---

## Step 5 — Exam Mode (Completed)

### Summary
- Extended `ExamAttempt` in `lib/db/types.ts` with optional `flaggedIds` and `currentQuestionIndex` so flagged questions and active question position persist alongside answers in IndexedDB.
- Built `ExamTimer` (`components/exam/ExamTimer.tsx`) featuring a sticky SVG countdown ring computed from `attempt.startedAt` (persisted across page refresh, turning amber at <= 20% remaining, red at <= 5%, and auto-submitting at `0`) as well as a quiet elapsed timer for untimed exams.
- Built `QuestionCard` (`components/exam/QuestionCard.tsx`) supporting `mcq`, `multi_select`, `true_false`, and `short_answer` with option keycaps, flag toggle, topic/difficulty/points metadata, and word/character count.
- Built `QuestionNavigator` (`components/exam/QuestionNavigator.tsx`) and `SubmitExamModal` (`components/exam/SubmitExamModal.tsx`) showing answered, flagged, and unanswered counts with one-click jump-to-unanswered/flagged actions.
- Built `ExamTakeClient` (`components/exam/ExamTakeClient.tsx`) and `app/exam/[id]/take/page.tsx` with distraction-free single-question view, debounced + unload-flushed IndexedDB autosave, global keyboard shortcuts (`1–4`, `ArrowLeft`/`ArrowRight`, `F`, paused when typing in inputs), mobile navigator modal, and post-submission summary with retake support.
- Zero emojis used anywhere in the UI.

### Key Files
- `lib/db/types.ts` — Added `flaggedIds` and `currentQuestionIndex` to `ExamAttempt`.
- `components/exam/ExamTimer.tsx` — Sticky countdown ring (20% amber, 5% red, auto-submit at 0) and quiet elapsed timer.
- `components/exam/QuestionCard.tsx` — Single-question renderer for all 4 question types with flag toggle.
- `components/exam/QuestionNavigator.tsx` — Interactive question grid with answered/flagged/current states.
- `components/exam/SubmitExamModal.tsx` — Pre-submission confirmation modal with unanswered/flagged warnings.
- `components/exam/ExamTakeClient.tsx` — Distraction-free exam runner with autosave and keyboard shortcuts.
- `app/exam/[id]/take/page.tsx` — Dynamic App Router page for `/exam/[id]/take`.

---

## Step 6 — Grading, Analytics & Insights (Completed)

### Summary
- Installed `recharts` and extended `lib/ai/schemas.ts` with `GradeRequestSchema`, `GradeResponseSchema`, `InsightsRequestSchema`, and `InsightsResponseSchema`.
- Implemented deterministic local objective grading (`mcq`, `true_false`, and partial-credit `multi_select`) in `lib/grading/grade-exam.ts` paired with AI rubric short-answer grading via `POST /api/grade` (`app/api/grade/route.ts`).
- Implemented `POST /api/insights` (`app/api/insights/route.ts`) with Zod validation, retry logic, and a deterministic local fallback for "Where to Work More" diagnostics and study plans.
- Built `/exam/[id]/results/[attemptId]` (`app/exam/[id]/results/[attemptId]/page.tsx`, `components/exam/ExamResultsClient.tsx`, and `components/exam/ResultsCharts.tsx`) featuring 4 Recharts visualizations (Score Donut, Topic Accuracy Bar, Difficulty Breakdown, Folder Progress Line), filterable Answer Review, AI insights, one-click **Practice Weak Topics** exam prefill (`topics` & `weakMode` query params in `ExamSetupClient`), and multi-page PDF export (`lib/pdf/export-results.ts` via `pdf-lib`).
- Wired automatic grading and redirect to `/exam/[id]/results/[attemptId]` on exam submission in `ExamTakeClient`.
- Zero emojis used anywhere in the UI or prompts.

### Key Files
- `lib/ai/schemas.ts` — Added grading and insights Zod schemas.
- `lib/grading/grade-exam.ts` — Local objective grading, AI short-answer orchestration, topic/difficulty stats, and local insights fallback.
- `app/api/grade/route.ts` — Rubric short-answer grading Route Handler.
- `app/api/insights/route.ts` — Study insights Route Handler.
- `lib/pdf/export-results.ts` — Multi-page `pdf-lib` results report exporter.
- `components/exam/ResultsCharts.tsx` — Recharts Score Donut, Topic Bar, Difficulty Breakdown, and Folder Progress Line charts.
- `components/exam/ExamResultsClient.tsx` — Results dashboard, insights panel, weak-topic launcher, and answer review.
- `app/exam/[id]/results/[attemptId]/page.tsx` — Dynamic App Router page for `/exam/[id]/results/[attemptId]`.
- `components/exam/ExamTakeClient.tsx` — Grades attempt on submission and redirects to results.
- `components/exam/ExamSetupClient.tsx` — Prefills weak topics and title when launched from results insights.

---

## Step 7 — PowerPoint Generator (Completed)

### Summary
- Installed `pptxgenjs` and extended `lib/ai/schemas.ts` with `SlideLayoutSchema`, `SlideAudienceLevelSchema`, `GenerateSlidesRequestSchema`, `GeneratedSlideSchema`, and `GenerateSlidesResponseSchema`.
- Extended `IStorageRepository` (`lib/db/repository.ts`) and `DexieRepository` (`lib/db/dexie-repository.ts`) with `getDeckById` alongside `getDecksByFolder`, `saveDeck`, and `deleteDeck`.
- Built `POST /api/generate-slides` (`app/api/generate-slides/route.ts`) powered by self-hosted **Presenton** (`PRESENTON_URL`, default `http://localhost:5000`, optional `PRESENTON_API_KEY`) to generate presentations via `/api/v1/ppt/presentation/generate` and parse `.pptx` slide XML (`jszip`) into structured `SlideItem[]` for in-app preview, plus `GET /api/presenton-download` (`app/api/presenton-download/route.ts`) to download Presenton's `.pptx` directly.
- Built client-side `.pptx` exporter (`lib/slides/export-pptx.ts`) using `pptxgenjs` (`LAYOUT_WIDE` 16:9 slides, distinct layout renderers, and speaker notes).
- Built `SlideCarouselPreview` (`components/slides/SlideCarouselPreview.tsx`) featuring a 16:9 Liquid Glass slide stage, keyboard/button navigation, thumbnail strip, speaker notes toggle, inline slide editing, and `.pptx` export.
- Built `/slides/[id]` (`app/slides/[id]/page.tsx` + `components/slides/SlideDeckStudioClient.tsx`) and `FolderDecksSection` (`components/slides/FolderDecksSection.tsx`), wired into `LibraryWorkspace.tsx` so generated decks are saved to the current folder.
- Zero emojis used anywhere in the UI or prompts.

### Key Files
- `lib/ai/schemas.ts` — Slide generation request/response Zod schemas.
- `lib/db/repository.ts` & `lib/db/dexie-repository.ts` — Added `getDeckById`.
- `app/api/generate-slides/route.ts` — `POST /api/generate-slides` Route Handler.
- `lib/slides/export-pptx.ts` — Client-side `pptxgenjs` `.pptx` exporter.
- `components/slides/SlideCarouselPreview.tsx` — In-app Liquid Glass slide carousel preview with inline editing.
- `components/slides/SlideDeckStudioClient.tsx` — Slide Deck Studio UI and folder deck manager.
- `components/slides/FolderDecksSection.tsx` — Saved slide decks section inside active folders.
- `app/slides/[id]/page.tsx` — Dynamic App Router page for `/slides/[id]`.
- `components/library/LibraryWorkspace.tsx` — Added **Generate Slides** button and `FolderDecksSection` for active folders.
