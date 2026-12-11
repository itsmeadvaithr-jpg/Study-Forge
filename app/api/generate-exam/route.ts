import { NextResponse } from "next/server";
import {
  GenerateExamRequestSchema,
  GenerateExamResponseSchema,
  type GenerateExamRequest,
} from "@/lib/ai/schemas";

export const maxDuration = 120;

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_ATTEMPTS = 3;

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiStreamChunk {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    cachedContentTokenCount?: number;
  };
  error?: {
    code?: number;
    message?: string;
  };
}

const SYSTEM_PROMPT = [
  "You are an expert academic assessment designer.",
  "Generate a rigorous, well-balanced practice exam grounded strictly in the provided study topics and documents.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no prose outside JSON):",
  "{",
  '  "title": "string",',
  '  "questions": [',
  "    {",
  '      "id": "q-1",',
  '      "type": "mcq" | "multi_select" | "true_false" | "short_answer",',
  '      "difficulty": "easy" | "medium" | "hard",',
  '      "topic": "string (must match one of the provided topic titles)",',
  '      "prompt": "string (clear, unambiguous question text)",',
  '      "options": ["string", ...] (required for mcq [4 options], multi_select [4-5 options], true_false ["True", "False"]; omit for short_answer),',
  '      "correctAnswer": "string" | ["string", ...] (for mcq: exact string from options; for multi_select: array of 2+ exact strings from options; for true_false: "True" or "False"; for short_answer: concise model answer),',
  '      "explanation": "string (2-3 sentences explaining why the answer is correct and addressing key concepts)",',
  '      "points": number (1 for easy, 2 for medium, 3 for hard)',
  "    }",
  "  ]",
  "}",
  "Strict Rules:",
  "- Generate the EXACT requested number of questions.",
  "- Use ONLY the requested question types, distributed evenly across the exam.",
  "- Match the requested difficulty (if 'mixed', include roughly 30% easy, 45% medium, 25% hard).",
  "- Distribute questions proportionally across all provided topics.",
  "- For mcq and multi_select, ensure distractors are plausible and options are distinct.",
  "- Never include emojis or pictographs anywhere in titles, prompts, options, topics, or explanations.",
].join("\n");

export interface ExamStreamEvent {
  type: "status" | "progress" | "complete" | "error";
  stage?: "preparing" | "generating" | "validating";
  message?: string;
  progress?: number;
  generatedCount?: number;
  totalCount?: number;
  exam?: {
    title: string;
    questions: Array<{
      id: string;
      type: "mcq" | "multi_select" | "true_false" | "short_answer";
      difficulty: "easy" | "medium" | "hard";
      topic: string;
      prompt: string;
      options?: string[];
      correctAnswer: string | string[];
      explanation: string;
      points: number;
    }>;
  };
  usage?: {
    inputTokens: number;
    outputTokens: number;
    cacheCreationInputTokens: number;
    cacheReadInputTokens: number;
  };
  error?: string;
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

function normalizeExamPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.questions)) return raw;

  const normalizedQuestions = obj.questions.map((item, idx) => {
    if (!item || typeof item !== "object") return item;
    const q = { ...(item as Record<string, unknown>) };

    if (typeof q.id !== "string" || !q.id.trim()) {
      q.id = `q-${idx + 1}`;
    }

    if (q.type === "true_false") {
      q.options = ["True", "False"];
      if (typeof q.correctAnswer === "boolean") {
        q.correctAnswer = q.correctAnswer ? "True" : "False";
      } else if (typeof q.correctAnswer === "string") {
        const lower = q.correctAnswer.trim().toLowerCase();
        if (lower === "true") q.correctAnswer = "True";
        if (lower === "false") q.correctAnswer = "False";
      }
    }

    if (q.type === "short_answer") {
      delete q.options;
    }

    if (typeof q.points !== "number" || !Number.isInteger(q.points) || q.points < 1) {
      q.points = q.difficulty === "hard" ? 3 : q.difficulty === "medium" ? 2 : 1;
    }

    return q;
  });

  return {
    ...obj,
    questions: normalizedQuestions,
  };
}

function buildTopicsContext(input: GenerateExamRequest): string {
  const topicLines = input.topics.map((topic, index) => {
    const pageInfo = topic.pageRange ? ` (pp. ${topic.pageRange})` : "";
    return [
      `${index + 1}. ${topic.title}${pageInfo}`,
      `   Summary: ${topic.summary}`,
      `   Key Concepts: ${topic.keyConcepts.join(", ")}`,
    ].join("\n");
  });

  return [
    `Subject Folder: ${input.folderName}`,
    input.title ? `Requested Exam Title: ${input.title}` : null,
    `Difficulty: ${input.difficulty}`,
    `Question Count: ${input.questionCount}`,
    `Allowed Question Types: ${input.questionTypes.join(", ")}`,
    input.timerMinutes
      ? `Target Exam Duration: ${input.timerMinutes} minutes`
      : "Timer: Untimed practice",
    "",
    "Study Topics:",
    ...topicLines,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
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

  const parsedInput = GenerateExamRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: "Invalid exam generation payload.",
        details: parsedInput.error.flatten(),
      },
      { status: 400 }
    );
  }

  const input = parsedInput.data;
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse`;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: ExamStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        sendEvent({
          type: "status",
          stage: "preparing",
          message: `Preparing ${input.topics.length} study ${input.topics.length === 1 ? "topic" : "topics"}...`,
          progress: 8,
        });

        const parts: GeminiPart[] = [];

        if (input.pdfDocuments && input.pdfDocuments.length > 0) {
          for (const doc of input.pdfDocuments) {
            parts.push({
              inlineData: {
                mimeType: "application/pdf",
                data: doc.pdfBase64,
              },
            });
          }
        }

        const contextText = buildTopicsContext(input);
        parts.push({
          text: `${contextText}\n\nGenerate the ${input.questionCount}-question practice exam JSON now.`,
        });

        const contents: GeminiContent[] = [
          {
            role: "user",
            parts,
          },
        ];

        let lastErrorMessage = "Failed to generate exam.";

        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
          sendEvent({
            type: "status",
            stage: "generating",
            message:
              attempt === 1
                ? `Drafting ${input.questionCount} questions with Gemini...`
                : `Refining exam structure (attempt ${attempt}/${MAX_ATTEMPTS})...`,
            progress: 18,
          });

          try {
            const apiRes = await fetch(endpoint, {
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
                  maxOutputTokens: 8192,
                  responseMimeType: "application/json",
                },
              }),
            });

            if (!apiRes.ok || !apiRes.body) {
              const errBody = (await apiRes.json().catch(() => ({}))) as {
                error?: { message?: string };
              };
              lastErrorMessage =
                errBody?.error?.message ||
                `Gemini API request failed (${apiRes.status}).`;

              if (attempt < MAX_ATTEMPTS && isRetryableStatus(apiRes.status)) {
                sendEvent({
                  type: "status",
                  stage: "generating",
                  message: `Temporary API limit hit. Retrying (${attempt + 1}/${MAX_ATTEMPTS})...`,
                  progress: 18,
                });
                await sleep(800 * attempt);
                continue;
              }
              break;
            }

            let textBuffer = "";
            let lastReportedCount = 0;
            let inputTokens = 0;
            let outputTokens = 0;
            let cachedTokens = 0;

            const reader = apiRes.body.getReader();
            const decoder = new TextDecoder();
            let sseRemainder = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              sseRemainder += decoder.decode(value, { stream: true });
              const lines = sseRemainder.split("\n");
              sseRemainder = lines.pop() ?? "";

              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith("data:")) continue;
                const jsonStr = line.slice(5).trim();
                if (!jsonStr || jsonStr === "[DONE]") continue;

                let chunk: GeminiStreamChunk;
                try {
                  chunk = JSON.parse(jsonStr) as GeminiStreamChunk;
                } catch {
                  continue;
                }

                if (chunk.usageMetadata) {
                  inputTokens = chunk.usageMetadata.promptTokenCount ?? inputTokens;
                  outputTokens =
                    chunk.usageMetadata.candidatesTokenCount ?? outputTokens;
                  cachedTokens =
                    chunk.usageMetadata.cachedContentTokenCount ?? cachedTokens;
                }

                const delta =
                  chunk.candidates?.[0]?.content?.parts
                    ?.map((p) => p.text ?? "")
                    .join("") ?? "";
                if (!delta) continue;

                textBuffer += delta;
                const matches = textBuffer.match(/"prompt"\s*:/g);
                const detectedCount = matches ? matches.length : 0;

                if (detectedCount > lastReportedCount) {
                  lastReportedCount = Math.min(detectedCount, input.questionCount);
                  const pct =
                    20 +
                    Math.min(
                      68,
                      Math.round((lastReportedCount / input.questionCount) * 68)
                    );
                  sendEvent({
                    type: "progress",
                    generatedCount: lastReportedCount,
                    totalCount: input.questionCount,
                    progress: pct,
                    message: `Drafted ${lastReportedCount} of ${input.questionCount} questions...`,
                  });
                }
              }
            }

            sendEvent({
              type: "status",
              stage: "validating",
              message: "Validating questions and answer keys...",
              progress: 92,
            });

            const cleaned = stripCodeFences(textBuffer);
            let jsonPayload: unknown;
            try {
              jsonPayload = JSON.parse(cleaned);
            } catch {
              lastErrorMessage = "Model returned non-JSON output.";
              if (attempt < MAX_ATTEMPTS) {
                contents.push(
                  { role: "model", parts: [{ text: textBuffer || "{}" }] },
                  {
                    role: "user",
                    parts: [
                      {
                        text: 'Your previous response was not valid JSON. Return ONLY raw JSON matching { "title": string, "questions": [...] } with no markdown fences or extra text.',
                      },
                    ],
                  }
                );
                continue;
              }
              break;
            }

            const normalized = normalizeExamPayload(jsonPayload);
            const validated = GenerateExamResponseSchema.safeParse(normalized);

            if (!validated.success) {
              lastErrorMessage = "Generated exam failed schema validation.";
              if (attempt < MAX_ATTEMPTS) {
                contents.push(
                  { role: "model", parts: [{ text: cleaned }] },
                  {
                    role: "user",
                    parts: [
                      {
                        text: `Schema validation failed: ${validated.error.issues
                          .slice(0, 6)
                          .map((i) => `${i.path.join(".")}: ${i.message}`)
                          .join("; ")}. Return corrected JSON only.`,
                      },
                    ],
                  }
                );
                continue;
              }
              break;
            }

            sendEvent({
              type: "complete",
              progress: 100,
              message: "Exam ready.",
              exam: {
                title: input.title?.trim() || validated.data.title,
                questions: validated.data.questions,
              },
              usage: {
                inputTokens,
                outputTokens,
                cacheCreationInputTokens: 0,
                cacheReadInputTokens: cachedTokens,
              },
            });
            controller.close();
            return;
          } catch (err) {
            lastErrorMessage =
              err instanceof Error ? err.message : "Gemini API request failed.";

            if (attempt < MAX_ATTEMPTS) {
              sendEvent({
                type: "status",
                stage: "generating",
                message: `Temporary error hit. Retrying (${attempt + 1}/${MAX_ATTEMPTS})...`,
                progress: 18,
              });
              await sleep(800 * attempt);
              continue;
            }
            break;
          }
        }

        sendEvent({
          type: "error",
          error: lastErrorMessage,
        });
        controller.close();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unexpected generation error.";
        sendEvent({
          type: "error",
          error: message,
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
