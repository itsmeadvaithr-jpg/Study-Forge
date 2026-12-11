import { NextResponse } from "next/server";
import {
  InsightsRequestSchema,
  InsightsResponseSchema,
  type InsightsRequest,
} from "@/lib/ai/schemas";

export const maxDuration = 90;

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_ATTEMPTS = 3;

const SYSTEM_PROMPT = [
  "You are an expert academic coach analyzing a student's practice exam performance.",
  "Provide actionable, encouraging, and specific study insights based strictly on the topic statistics and missed questions.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no prose outside JSON):",
  "{",
  '  "overallSummary": "string (2-3 concise sentences summarizing strengths and primary gaps)",',
  '  "weakTopics": [',
  "    {",
  '      "topic": "string (exact topic name from input)",',
  '      "accuracyPercent": number (0-100),',
  '      "priority": "high" | "medium" | "low",',
  '      "diagnosis": "string (1-2 sentences pinpointing what misconception or gap appeared)",',
  '      "actionItems": ["string (1-3 concrete, specific study actions)"]',
  "    }",
  "  ],",
  '  "studyPlan": ["string (3-5 ordered next steps for the student)"]',
  "}",
  "Rules:",
  "- Prioritize topics with accuracyPercent below 75% (or missed questions) in weakTopics, ordered from lowest accuracy to highest.",
  "- If all topics are >= 85%, still highlight the lowest-scoring or hardest topic for mastery reinforcement, or return an empty weakTopics array if 100%.",
  "- Keep feedback constructive, specific, and grounded in the missed questions provided.",
  "- Never include emojis anywhere in the JSON output.",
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

function buildUserPrompt(input: InsightsRequest): string {
  return JSON.stringify(input, null, 2);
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

  const parsedInput = InsightsRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: "Invalid insights request payload.",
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

  let lastError = "Failed to generate study insights.";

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
            temperature: 0.3,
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
        lastError = "Model returned an empty insights response.";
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
        lastError = "Model returned malformed JSON for insights.";
        if (attempt < MAX_ATTEMPTS) {
          contents.push({ role: "model", parts: [{ text: rawText }] });
          contents.push({
            role: "user",
            parts: [
              {
                text: "Your previous response was not valid JSON. Return ONLY valid JSON matching the requested schema.",
              },
            ],
          });
          continue;
        }
        return NextResponse.json({ error: lastError }, { status: 502 });
      }

      const validated = InsightsResponseSchema.safeParse(jsonParsed);
      if (!validated.success) {
        lastError = "Insights response failed schema validation.";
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

      return NextResponse.json(validated.data);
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
