import { NextResponse } from "next/server";
import {
  GradeRequestSchema,
  GradeResponseSchema,
  type GradeRequest,
} from "@/lib/ai/schemas";

export const maxDuration = 90;

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_ATTEMPTS = 3;

const SYSTEM_PROMPT = [
  "You are an expert academic grader evaluating student short-answer responses against a grading rubric.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no prose outside JSON):",
  "{",
  '  "results": [',
  "    {",
  '      "questionId": "string (exact questionId from input)",',
  '      "score": number (between 0 and maxScore; half-point increments like 0.5 or 1.5 are allowed for partial credit),',
  '      "maxScore": number (exact maxScore from input),',
  '      "feedback": "string (1-3 concise, constructive sentences explaining what was right, what was missing, and how to improve)"',
  "    }",
  "  ]",
  "}",
  "Grading Rubric Rules:",
  "- Grade fairly for conceptual understanding, accuracy, and completeness relative to the modelAnswer and explanation.",
  "- Award full points when the student demonstrates the core concept accurately even if phrasing differs from the modelAnswer.",
  "- Award partial credit when the student captures part of the concept but omits key details or has minor inaccuracies.",
  "- Award 0 points if the answer is blank, off-topic, or fundamentally incorrect.",
  "- Clamp score strictly between 0 and maxScore.",
  "- Return one result for EVERY input item with the exact matching questionId and maxScore.",
  "- Never include emojis anywhere in feedback.",
].join("\n");

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function isRetryableStatus(status: number | undefined): boolean {
  if (!status) return false;
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildUserPrompt(input: GradeRequest): string {
  return JSON.stringify(
    {
      examTitle: input.examTitle ?? "Practice Exam",
      items: input.items,
    },
    null,
    2
  );
}

export async function POST(request: Request) {
  const userApiKey = request.headers.get("x-gemini-api-key")?.trim();
  const envApiKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey =
    userApiKey ||
    (envApiKey && envApiKey !== "your_gemini_api_key_here" ? envApiKey : "");

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Gemini API key is not configured. Please enter your free Google Gemini API key.",
      },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedInput = GradeRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: "Invalid grade request payload.",
        details: parsedInput.error.flatten(),
      },
      { status: 400 }
    );
  }

  const input = parsedInput.data;
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }> = [
    {
      role: "user",
      parts: [{ text: buildUserPrompt(input) }],
    },
  ];

  let lastError = "Failed to grade short-answer responses.";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents,
          generationConfig: {
            temperature: 0.15,
            responseMimeType: "application/json",
          },
        }),
      });

      const payload = (await response.json().catch(() => null)) as GeminiResponse | null;

      if (!response.ok) {
        lastError =
          payload?.error?.message ||
          `Gemini API returned status ${response.status}.`;
        if (attempt < MAX_ATTEMPTS && isRetryableStatus(response.status)) {
          await sleep(800 * Math.pow(2, attempt - 1));
          continue;
        }
        return NextResponse.json({ error: lastError }, { status: response.status });
      }

      const rawText =
        payload?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("") ?? "";

      if (!rawText.trim()) {
        lastError = "Model returned an empty grading response.";
        if (attempt < MAX_ATTEMPTS) {
          await sleep(600 * attempt);
          continue;
        }
        return NextResponse.json({ error: lastError }, { status: 502 });
      }

      const cleaned = stripCodeFences(rawText);
      let jsonParsed: unknown;
      try {
        jsonParsed = JSON.parse(cleaned);
      } catch {
        lastError = "Model returned malformed JSON during grading.";
        if (attempt < MAX_ATTEMPTS) {
          contents.push({ role: "model", parts: [{ text: rawText }] });
          contents.push({
            role: "user",
            parts: [
              {
                text: "Your previous response was not valid JSON. Return ONLY valid JSON matching { \"results\": [...] } with no markdown fences.",
              },
            ],
          });
          continue;
        }
        return NextResponse.json({ error: lastError }, { status: 502 });
      }

      const validated = GradeResponseSchema.safeParse(jsonParsed);
      if (!validated.success) {
        lastError = "Grading response failed schema validation.";
        if (attempt < MAX_ATTEMPTS) {
          contents.push({ role: "model", parts: [{ text: rawText }] });
          contents.push({
            role: "user",
            parts: [
              {
                text: `Schema validation failed: ${JSON.stringify(
                  validated.error.flatten().fieldErrors
                )}. Return ONLY valid JSON matching the exact schema.`,
              },
            ],
          });
          continue;
        }
        return NextResponse.json(
          { error: lastError, details: validated.error.flatten() },
          { status: 502 }
        );
      }

      // Normalize and clamp scores to each item's exact maxScore
      const itemMap = new Map(input.items.map((item) => [item.questionId, item]));
      const resultMap = new Map(
        validated.data.results.map((r) => [r.questionId, r])
      );

      const normalizedResults = input.items.map((item) => {
        const graded = resultMap.get(item.questionId);
        if (!graded) {
          return {
            questionId: item.questionId,
            score: 0,
            maxScore: item.maxScore,
            feedback:
              "Automated rubric grading did not return feedback for this item.",
          };
        }
        const expectedMax = itemMap.get(item.questionId)?.maxScore ?? item.maxScore;
        const clampedScore = Math.min(
          expectedMax,
          Math.max(0, Math.round(graded.score * 10) / 10)
        );
        return {
          questionId: item.questionId,
          score: clampedScore,
          maxScore: expectedMax,
          feedback: graded.feedback,
        };
      });

      return NextResponse.json({ results: normalizedResults });
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : "Network error calling Gemini API.";
      if (attempt < MAX_ATTEMPTS) {
        await sleep(800 * Math.pow(2, attempt - 1));
        continue;
      }
    }
  }

  return NextResponse.json({ error: lastError }, { status: 502 });
}
