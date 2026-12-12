import { z } from "zod";

export const AnalyzeRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(300),
  folderName: z.string().trim().max(150).optional(),
  chunkIndex: z.number().int().min(0).default(0),
  totalChunks: z.number().int().min(1).default(1),
  pageRange: z.string().trim().max(50).optional(),
  pdfBase64: z.string().min(1),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const ExtractedTopicSchema = z.object({
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1200),
  keyConcepts: z.array(z.string().trim().min(1).max(80)).min(1).max(10),
  pageRange: z.string().trim().max(50).optional(),
});

export const TopicExtractionResponseSchema = z.object({
  topics: z.array(ExtractedTopicSchema).min(1).max(20),
});

export type ExtractedTopic = z.infer<typeof ExtractedTopicSchema>;
export type TopicExtractionResponse = z.infer<
  typeof TopicExtractionResponseSchema
>;

export const QuestionTypeSchema = z.enum([
  "mcq",
  "multi_select",
  "true_false",
  "short_answer",
]);

export const DifficultyLevelSchema = z.enum(["easy", "medium", "hard"]);

export const ExamDifficultySchema = z.enum([
  "easy",
  "medium",
  "hard",
  "mixed",
]);

export const GenerateExamTopicInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(1600),
  keyConcepts: z.array(z.string().trim().min(1).max(100)).min(1).max(15),
  pageRange: z.string().trim().max(50).optional(),
});

export const GenerateExamRequestSchema = z.object({
  folderName: z.string().trim().min(1).max(150),
  title: z.string().trim().min(1).max(200).optional(),
  difficulty: ExamDifficultySchema,
  questionCount: z.number().int().min(3).max(50),
  questionTypes: z.array(QuestionTypeSchema).min(1).max(4),
  topics: z.array(GenerateExamTopicInputSchema).min(1).max(60),
  timerMinutes: z.number().int().min(5).max(180).nullable().optional(),
  pdfDocuments: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(300),
        pdfBase64: z.string().min(1),
      })
    )
    .max(5)
    .optional(),
});

export type GenerateExamRequest = z.infer<typeof GenerateExamRequestSchema>;

export const GeneratedQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    type: QuestionTypeSchema,
    difficulty: DifficultyLevelSchema,
    topic: z.string().trim().min(1).max(200),
    prompt: z.string().trim().min(1).max(2000),
    options: z.array(z.string().trim().min(1).max(500)).optional(),
    correctAnswer: z.union([
      z.string().trim().min(1).max(1000),
      z.array(z.string().trim().min(1).max(500)).min(1),
    ]),
    explanation: z.string().trim().min(1).max(2000),
    points: z.number().int().min(1).max(20).default(1),
  })
  .superRefine((q, ctx) => {
    if (q.type === "mcq") {
      if (!q.options || q.options.length < 2 || q.options.length > 6) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "MCQ questions must provide 2 to 6 options.",
        });
      }
      if (typeof q.correctAnswer !== "string") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correctAnswer"],
          message: "MCQ correctAnswer must be a single option string.",
        });
      } else if (q.options && !q.options.includes(q.correctAnswer)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correctAnswer"],
          message: "MCQ correctAnswer must match one of the options.",
        });
      }
    } else if (q.type === "multi_select") {
      if (!q.options || q.options.length < 3 || q.options.length > 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "Multi-select questions must provide 3 to 8 options.",
        });
      }
      if (!Array.isArray(q.correctAnswer) || q.correctAnswer.length < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correctAnswer"],
          message:
            "Multi-select correctAnswer must be a non-empty array of option strings.",
        });
      } else if (
        q.options &&
        q.correctAnswer.some((ans) => !q.options!.includes(ans))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correctAnswer"],
          message:
            "Every multi-select correctAnswer item must match one of the options.",
        });
      }
    } else if (q.type === "true_false") {
      if (
        typeof q.correctAnswer !== "string" ||
        (q.correctAnswer !== "True" && q.correctAnswer !== "False")
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correctAnswer"],
          message: 'True/False correctAnswer must be "True" or "False".',
        });
      }
    } else if (q.type === "short_answer") {
      if (typeof q.correctAnswer !== "string") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correctAnswer"],
          message: "Short-answer correctAnswer must be a string.",
        });
      }
    }
  });

export const GenerateExamResponseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  questions: z.array(GeneratedQuestionSchema).min(1).max(50),
});

export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;
export type GenerateExamResponse = z.infer<typeof GenerateExamResponseSchema>;

// Step 6 — Grading & Insights Schemas
export const GradeShortAnswerItemSchema = z.object({
  questionId: z.string().trim().min(1).max(80),
  topic: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(2000),
  modelAnswer: z.string().trim().min(1).max(1000),
  explanation: z.string().trim().max(2000).optional(),
  maxScore: z.number().min(1).max(20),
  studentAnswer: z.string().trim().max(4000),
});

export const GradeRequestSchema = z.object({
  examTitle: z.string().trim().max(200).optional(),
  items: z.array(GradeShortAnswerItemSchema).min(1).max(50),
});

export type GradeShortAnswerItem = z.infer<typeof GradeShortAnswerItemSchema>;
export type GradeRequest = z.infer<typeof GradeRequestSchema>;

export const GradedShortAnswerResultSchema = z.object({
  questionId: z.string().trim().min(1).max(80),
  score: z.number().min(0).max(20),
  maxScore: z.number().min(1).max(20),
  feedback: z.string().trim().min(1).max(1200),
});

export const GradeResponseSchema = z.object({
  results: z.array(GradedShortAnswerResultSchema).min(1).max(50),
});

export type GradedShortAnswerResult = z.infer<
  typeof GradedShortAnswerResultSchema
>;
export type GradeResponse = z.infer<typeof GradeResponseSchema>;

export const InsightsTopicStatSchema = z.object({
  topic: z.string().trim().min(1).max(200),
  earnedPoints: z.number().min(0),
  maxPoints: z.number().min(0.1),
  accuracyPercent: z.number().min(0).max(100),
  questionCount: z.number().int().min(1),
  missedCount: z.number().int().min(0),
});

export const InsightsMissedQuestionSchema = z.object({
  topic: z.string().trim().min(1).max(200),
  difficulty: DifficultyLevelSchema,
  prompt: z.string().trim().min(1).max(600),
  studentAnswer: z.string().trim().max(600),
  correctAnswer: z.string().trim().max(600),
  feedback: z.string().trim().max(600).optional(),
});

export const InsightsRequestSchema = z.object({
  examTitle: z.string().trim().min(1).max(200),
  folderName: z.string().trim().max(150).optional(),
  score: z.number().min(0),
  maxScore: z.number().min(1),
  percentage: z.number().min(0).max(100),
  topicStats: z.array(InsightsTopicStatSchema).min(1).max(60),
  missedQuestions: z.array(InsightsMissedQuestionSchema).max(50),
});

export type InsightsTopicStat = z.infer<typeof InsightsTopicStatSchema>;
export type InsightsMissedQuestion = z.infer<
  typeof InsightsMissedQuestionSchema
>;
export type InsightsRequest = z.infer<typeof InsightsRequestSchema>;

export const WeakTopicInsightSchema = z.object({
  topic: z.string().trim().min(1).max(200),
  accuracyPercent: z.number().min(0).max(100),
  priority: z.enum(["high", "medium", "low"]),
  diagnosis: z.string().trim().min(1).max(600),
  actionItems: z.array(z.string().trim().min(1).max(300)).min(1).max(5),
});

export const InsightsResponseSchema = z.object({
  overallSummary: z.string().trim().min(1).max(1000),
  weakTopics: z.array(WeakTopicInsightSchema).max(20),
  studyPlan: z.array(z.string().trim().min(1).max(300)).min(1).max(6),
});

export type WeakTopicInsight = z.infer<typeof WeakTopicInsightSchema>;
export type InsightsResponse = z.infer<typeof InsightsResponseSchema>;

// ============================================================================
// Step 7: PowerPoint Slide Deck Generation
// ============================================================================

export const SlideLayoutSchema = z.enum([
  "title",
  "bullets",
  "two-column",
  "summary",
]);

export const SlideAudienceLevelSchema = z.enum([
  "introductory",
  "intermediate",
  "advanced",
]);

export const SlideTopicContextSchema = z.object({
  title: z.string().trim().min(1).max(180),
  summary: z.string().trim().min(1).max(1500),
  keyConcepts: z.array(z.string().trim().min(1).max(160)).max(20),
});

export const GenerateSlidesRequestSchema = z.object({
  folderName: z.string().trim().min(1).max(120),
  deckTitle: z.string().trim().min(1).max(160),
  slideCount: z.number().int().min(3).max(20),
  audienceLevel: SlideAudienceLevelSchema.default("intermediate"),
  selectedTopics: z.array(z.string().trim().min(1).max(180)).min(1).max(40),
  topicContext: z.array(SlideTopicContextSchema).max(40).default([]),
  includeSpeakerNotes: z.boolean().default(true),
});

export const GeneratedSlideSchema = z.object({
  title: z.string().trim().min(1).max(160),
  layout: SlideLayoutSchema,
  bullets: z.array(z.string().trim().min(1).max(320)).min(1).max(8),
  speakerNotes: z.string().trim().max(1200).optional(),
});

export const GenerateSlidesResponseSchema = z.object({
  deckTitle: z.string().trim().min(1).max(160),
  slides: z.array(GeneratedSlideSchema).min(1).max(25),
  presenton: z
    .object({
      presentationId: z.string().trim().min(1),
      downloadPath: z.string().trim().min(1),
      editPath: z.string().trim().optional(),
    })
    .optional(),
});

export type SlideLayout = z.infer<typeof SlideLayoutSchema>;
export type SlideAudienceLevel = z.infer<typeof SlideAudienceLevelSchema>;
export type GenerateSlidesRequest = z.infer<typeof GenerateSlidesRequestSchema>;
export type GeneratedSlide = z.infer<typeof GeneratedSlideSchema>;
export type GenerateSlidesResponse = z.infer<typeof GenerateSlidesResponseSchema>;
