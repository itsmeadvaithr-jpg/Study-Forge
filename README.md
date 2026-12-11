# StudyForge

AI study companion that turns a student's PDFs into practice exams, topic analytics, and PowerPoint presentations — built with Next.js (App Router), TypeScript (strict mode), Tailwind CSS, Framer Motion, and the Anthropic Claude API.

## Tech Stack
- **Framework:** Next.js 16 (App Router) + TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4 + CSS custom properties (Liquid Glass UI, light & dark modes)
- **Animation:** Framer Motion (`MotionConfig reducedMotion="user"`)
- **Icons:** Lucide React
- **Planned Core Libraries (Steps 2–7):** Dexie.js (IndexedDB), Zustand, Zod, `@anthropic-ai/sdk`, Recharts, `pptxgenjs`, `pdf-lib`, `pdfjs-dist`

## Getting Started

1. Copy `.env.example` to `.env.local` and set your Anthropic API key:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   ANTHROPIC_API_KEY=your_anthropic_api_key_here
   ```
   > **Security:** `ANTHROPIC_API_KEY` is used strictly in server-side Route Handlers (`/api/*`) and never exposed to the client.

2. Install dependencies & run the dev server:
   ```bash
   npm install
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000).

## Project Structure
```text
app/
  (library)/page.tsx         # Subject library & dashboard
  api/analyze/route.ts       # Server-only Claude PDF Topic Map analyzer (prompt caching + Zod + retry)
  layout.tsx                 # Fonts (Inter, Inter Tight, JetBrains Mono), ThemeProvider, LiquidBackground, ToastContainer
  globals.css                # Design tokens, Liquid Glass surfaces, fluid type scale, animations
components/
  files/                     # PdfDropzone, AnalysisProgressList, StudyFileCard, TopicMapSection
  layout/LiquidBackground.tsx
  library/                   # Sidebar, FolderTree, Breadcrumbs, FolderModal, DeleteFolderModal, LibraryWorkspace
  theme/ThemeProvider.tsx
  theme/ThemeToggle.tsx
  ui/                        # GlassCard, GlassButton, SegmentedControl, Toggle, Modal, Toast, Skeleton
lib/
  ai/schemas.ts              # Zod request & Topic Map response schemas
  db/                        # StudyForgeDB (Dexie), IStorageRepository, DexieRepository, domain types
  pdf/                       # pdfjs-dist thumbnail generator & pdf-lib oversized PDF chunker
  store/useLibraryStore.ts   # Zustand library & UI state
  store/useStudyFilesStore.ts # Zustand PDF upload, staged analysis & Topic Map state
  folder-theme.ts            # Folder color accents & Lucide icon registry
  folder-tree.ts             # Tree builder, breadcrumbs, cycle detection, search helpers
  utils.ts                   # cn() helper
```

See [RELEASE.md](./RELEASE.md) for a concise summary of completed steps and current file inventory.
