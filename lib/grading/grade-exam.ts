import { getStoredGeminiApiKey } from "@/lib/ai/apiKey";
import { fetchWithRetry, toFriendlyErrorMessage } from "@/lib/ai/fetch-with-retry";
import type {
  GradeResponse,
  GradeShortAnswerItem,
  InsightsRequest,
  InsightsResponse,
} from "@/lib/ai/schemas";
import type { DifficultyLevel, Exam, ExamAttempt, ExamQuestion } from "@/lib/db/types";

export interface QuestionFeedbackEntry {
  score: number;
  maxScore: number;
  feedback: string;
}

export interface GradeExamOutcome {
  score: number;
  maxScore: number;
  gradingFeedback: Record<string, QuestionFeedbackEntry>;
  usedAiRubric: boolean;
  aiWarning?: string;
}

export interface TopicStat {
  topic: string;
  earnedPoints: number;
  maxPoints: number;
  accuracyPercent: number;
  questionCount: number;
  missedCount: number;
}

export interface DifficultyStat {
  difficulty: DifficultyLevel;
  label: string;
  earnedPoints: number;
  maxPoints: number;
  accuracyPercent: number;
  questionCount: number;
  correctCount: number;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

export function gradeObjectiveQuestion(
  question: ExamQuestion,
  userAnswer: string | string[] | undefined
): QuestionFeedbackEntry {
  const maxScore = question.points || 1;

  if (question.type === "mcq") {
    const chosen = typeof userAnswer === "string" ? userAnswer.trim() : "";
    const expected =
      typeof question.correctAnswer === "string"
        ? question.correctAnswer.trim()
        : "";
    if (!chosen) {
      return {
        score: 0,
        maxScore,
        feedback: "No option selected.",
      };
    }
    const isCorrect = normalizeText(chosen) === normalizeText(expected);
    return {
      score: isCorrect ? maxScore : 0,
      maxScore,
      feedback: isCorrect
        ? "Correct answer selected."
        : `Incorrect. Expected "${expected}".`,
    };
  }

  if (question.type === "true_false") {
    const chosen = typeof userAnswer === "string" ? normalizeText(userAnswer) : "";
    const expected =
      typeof question.correctAnswer === "string"
        ? normalizeText(question.correctAnswer)
        : "";
    if (!chosen) {
      return {
        score: 0,
        maxScore,
        feedback: "No selection made.",
      };
    }
    const isCorrect = chosen === expected;
    return {
      score: isCorrect ? maxScore : 0,
      maxScore,
      feedback: isCorrect
        ? "Correct."
        : `Incorrect. The correct answer is ${question.correctAnswer}.`,
    };
  }

  if (question.type === "multi_select") {
    const selectedArr = Array.isArray(userAnswer) ? userAnswer : [];
    const expectedArr = Array.isArray(question.correctAnswer)
      ? question.correctAnswer
      : [question.correctAnswer];

    if (selectedArr.length === 0) {
      return {
        score: 0,
        maxScore,
        feedback: "No options selected.",
      };
    }

    const expectedSet = new Set(expectedArr.map(normalizeText));
    const selectedSet = new Set(selectedArr.map(normalizeText));

    let correctPicked = 0;
    let wrongPicked = 0;
    for (const item of selectedSet) {
      if (expectedSet.has(item)) {
        correctPicked += 1;
      } else {
        wrongPicked += 1;
      }
    }

    if (correctPicked === expectedSet.size && wrongPicked === 0) {
      return {
        score: maxScore,
        maxScore,
        feedback: "All correct options selected.",
      };
    }

    const rawRatio = (correctPicked - wrongPicked) / Math.max(1, expectedSet.size);
    const partialScore = Math.max(
      0,
      Math.round(rawRatio * maxScore * 10) / 10
    );

    return {
      score: partialScore,
      maxScore,
      feedback:
        partialScore > 0
          ? `Partial credit: ${correctPicked} of ${expectedSet.size} correct options selected${
              wrongPicked > 0 ? ` (${wrongPicked} incorrect)` : ""
            }.`
          : `Incorrect selection. Expected ${expectedArr.join(", ")}.`,
    };
  }

  // Fallback for short_answer if called directly
  const text = typeof userAnswer === "string" ? userAnswer.trim() : "";
  return {
    score: 0,
    maxScore,
    feedback: text
      ? "Pending AI rubric grading."
      : "No answer provided.",
  };
}

export async function gradeExamAttempt(
  exam: Exam,
  answers: Record<string, string | string[]>
): Promise<GradeExamOutcome> {
  const feedbackMap: Record<string, QuestionFeedbackEntry> = {};
  const shortAnswerItems: GradeShortAnswerItem[] = [];

  for (const question of exam.questions) {
    const userAnswer = answers[question.id];
    if (question.type === "short_answer") {
      const text = typeof userAnswer === "string" ? userAnswer.trim() : "";
      const maxScore = question.points || 1;
      if (!text) {
        feedbackMap[question.id] = {
          score: 0,
          maxScore,
          feedback: "No answer provided.",
        };
      } else {
        shortAnswerItems.push({
          questionId: question.id,
          topic: question.topic,
          prompt: question.prompt,
          modelAnswer:
            typeof question.correctAnswer === "string"
              ? question.correctAnswer
              : question.correctAnswer.join("; "),
          explanation: question.explanation,
          maxScore,
          studentAnswer: text,
        });
      }
    } else {
      feedbackMap[question.id] = gradeObjectiveQuestion(question, userAnswer);
    }
  }

  let usedAiRubric = false;
  let aiWarning: string | undefined;

  if (shortAnswerItems.length > 0) {
    const apiKey = getStoredGeminiApiKey();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) {
      headers["x-gemini-api-key"] = apiKey;
    }

    try {
      const response = await fetchWithRetry("/api/grade", {
        method: "POST",
        headers,
        body: JSON.stringify({
          examTitle: exam.title,
          items: shortAnswerItems,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as GradeResponse;
        for (const item of data.results) {
          feedbackMap[item.questionId] = {
            score: item.score,
            maxScore: item.maxScore,
            feedback: item.feedback,
          };
        }
        usedAiRubric = true;
      } else {
        const errData = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        aiWarning = toFriendlyErrorMessage(
          errData?.error,
          "Short-answer AI rubric grading could not complete."
        );
        for (const item of shortAnswerItems) {
          feedbackMap[item.questionId] = {
            score: 0,
            maxScore: item.maxScore,
            feedback:
              "Short-answer AI grading unavailable. Configure your Gemini API key and click Re-grade Short Answers on the results page.",
          };
        }
      }
    } catch (err) {
      aiWarning = toFriendlyErrorMessage(
        err,
        "Network error while grading short-answer questions."
      );
      for (const item of shortAnswerItems) {
        feedbackMap[item.questionId] = {
          score: 0,
          maxScore: item.maxScore,
          feedback:
            "Short-answer AI grading failed due to a network error. You can retry on the results page.",
        };
      }
    }
  }

  let totalScore = 0;
  let maxScore = 0;
  for (const question of exam.questions) {
    const entry = feedbackMap[question.id] ?? {
      score: 0,
      maxScore: question.points || 1,
      feedback: "Not graded.",
    };
    totalScore += entry.score;
    maxScore += entry.maxScore;
  }

  return {
    score: Math.round(totalScore * 10) / 10,
    maxScore: Math.round(maxScore * 10) / 10,
    gradingFeedback: feedbackMap,
    usedAiRubric,
    aiWarning,
  };
}

export function computeTopicStats(
  exam: Exam,
  attempt: ExamAttempt
): TopicStat[] {
  const map = new Map<
    string,
    { earned: number; max: number; count: number; missed: number }
  >();

  for (const q of exam.questions) {
    const fb =
      attempt.gradingFeedback?.[q.id] ??
      gradeObjectiveQuestion(q, attempt.answers[q.id]);
    const current = map.get(q.topic) ?? {
      earned: 0,
      max: 0,
      count: 0,
      missed: 0,
    };
    current.earned += fb.score;
    current.max += fb.maxScore;
    current.count += 1;
    if (fb.score < fb.maxScore) {
      current.missed += 1;
    }
    map.set(q.topic, current);
  }

  return Array.from(map.entries())
    .map(([topic, data]) => ({
      topic,
      earnedPoints: Math.round(data.earned * 10) / 10,
      maxPoints: Math.round(data.max * 10) / 10,
      accuracyPercent:
        data.max > 0 ? Math.round((data.earned / data.max) * 100) : 0,
      questionCount: data.count,
      missedCount: data.missed,
    }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
}

export function computeDifficultyStats(
  exam: Exam,
  attempt: ExamAttempt
): DifficultyStat[] {
  const levels: DifficultyLevel[] = ["easy", "medium", "hard"];
  const labels: Record<DifficultyLevel, string> = {
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
  };

  return levels
    .map((level) => {
      const matching = exam.questions.filter((q) => q.difficulty === level);
      let earned = 0;
      let max = 0;
      let correctCount = 0;

      for (const q of matching) {
        const fb =
          attempt.gradingFeedback?.[q.id] ??
          gradeObjectiveQuestion(q, attempt.answers[q.id]);
        earned += fb.score;
        max += fb.maxScore;
        if (fb.score >= fb.maxScore) {
          correctCount += 1;
        }
      }

      return {
        difficulty: level,
        label: labels[level],
        earnedPoints: Math.round(earned * 10) / 10,
        maxPoints: Math.round(max * 10) / 10,
        accuracyPercent: max > 0 ? Math.round((earned / max) * 100) : 0,
        questionCount: matching.length,
        correctCount,
      };
    })
    .filter((d) => d.questionCount > 0);
}

export function buildLocalFallbackInsights(
  exam: Exam,
  attempt: ExamAttempt,
  topicStats: TopicStat[]
): InsightsResponse {
  const score = attempt.score ?? 0;
  const maxScore = Math.max(1, attempt.maxScore);
  const pct = Math.round((score / maxScore) * 100);

  const weak = topicStats.filter((t) => t.accuracyPercent < 75 || t.missedCount > 0);
  const strong = topicStats.filter((t) => t.accuracyPercent >= 80);

  const overallSummary =
    pct >= 85
      ? `Strong performance at ${pct}% (${score}/${maxScore}). ${
          strong.length > 0
            ? `You demonstrated solid command of ${strong
                .slice(0, 2)
                .map((s) => s.topic)
                .join(" and ")}.`
            : ""
        }`
      : `You scored ${pct}% (${score}/${maxScore}) on ${exam.title}. Focus on the lower-scoring topics below to close conceptual gaps before your next attempt.`;

  const weakTopics = weak.slice(0, 6).map((t) => ({
    topic: t.topic,
    accuracyPercent: t.accuracyPercent,
    priority: (t.accuracyPercent < 50
      ? "high"
      : t.accuracyPercent < 75
        ? "medium"
        : "low") as "high" | "medium" | "low",
    diagnosis: `Accuracy was ${t.accuracyPercent}% (${t.earnedPoints}/${t.maxPoints} pts) with ${t.missedCount} missed or partial question(s).`,
    actionItems: [
      `Review your source notes and Topic Map summary for ${t.topic}.`,
      `Re-attempt missed questions in ${t.topic} and explain each answer aloud.`,
    ],
  }));

  const studyPlan =
    weakTopics.length > 0
      ? [
          `Start with ${weakTopics[0].topic} (${weakTopics[0].accuracyPercent}% accuracy).`,
          "Review the explanations for every missed question in the Answer Review below.",
          "Launch a targeted Weak-Topic Practice Exam to verify retention.",
        ]
      : [
          "Review any flagged questions to confirm full confidence.",
          "Try increasing difficulty to Hard on your next practice exam.",
        ];

  return {
    overallSummary,
    weakTopics,
    studyPlan,
  };
}

export function buildInsightsRequestPayload(
  exam: Exam,
  attempt: ExamAttempt,
  topicStats: TopicStat[],
  folderName?: string
): InsightsRequest {
  const score = attempt.score ?? 0;
  const maxScore = Math.max(1, attempt.maxScore);
  const percentage = Math.round((score / maxScore) * 100);

  const missedQuestions = exam.questions
    .filter((q) => {
      const fb = attempt.gradingFeedback?.[q.id];
      return fb ? fb.score < fb.maxScore : true;
    })
    .slice(0, 25)
    .map((q) => {
      const ans = attempt.answers[q.id];
      const studentAnswer = Array.isArray(ans)
        ? ans.join(", ")
        : typeof ans === "string"
          ? ans
          : "(No answer)";
      const correctAnswer = Array.isArray(q.correctAnswer)
        ? q.correctAnswer.join(", ")
        : q.correctAnswer;
      return {
        topic: q.topic,
        difficulty: q.difficulty,
        prompt: q.prompt.slice(0, 580),
        studentAnswer: studentAnswer.slice(0, 580) || "(No answer)",
        correctAnswer: correctAnswer.slice(0, 580),
        feedback: attempt.gradingFeedback?.[q.id]?.feedback.slice(0, 580),
      };
    });

  return {
    examTitle: exam.title,
    folderName,
    score,
    maxScore,
    percentage,
    topicStats,
    missedQuestions,
  };
}
