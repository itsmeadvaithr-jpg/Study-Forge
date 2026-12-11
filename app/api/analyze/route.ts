import { NextResponse } from "next/server";
import {
  AnalyzeRequestSchema,
  TopicExtractionResponseSchema,
} from "@/lib/ai/schemas";

export const maxDuration = 120;

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_ATTEMPTS = 3;

const SYSTEM_PROMPT = [
  "You are an expert academic study architect.",
  "Analyze the attached PDF study document and extract a structured Topic Map.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no prose outside JSON):",
  '{ "topics": [ { "title": "string", "summary": "string (2-4 concise sentences)", "keyConcepts": ["string", ...], "pageRange": "string (optional, e.g. 1-4)" } ] }',
  "Rules:",
  "- Extract 2 to 12 cohesive, non-overlapping topics depending on document length.",
  "- Each topic must have 2 to 8 specific keyConcepts (terms, formulas, mechanisms, or theorems).",
  "- Do not include emojis anywhere in titles, summaries, or keyConcepts.",
].join("\n");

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

interface GeminiResponse {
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

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function isRetryableStatus(status: number | undefined): boolean {
  if (!status) return false;
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  const parsedInput = AnalyzeRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: "Invalid analyze payload.",
        details: parsedInput.error.flatten(),
      },
      { status: 400 }
    );
  }

  const { fileName, folderName, chunkIndex, totalChunks, pageRange, pdfBase64 } =
    parsedInput.data;

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contextLines = [
    `Document: ${fileName}`,
    folderName ? `Subject folder: ${folderName}` : null,
    totalChunks > 1
      ? `Chunk ${chunkIndex + 1} of ${totalChunks} (original pages ${pageRange ?? "unknown"}).`
      : pageRange
        ? `Pages: ${pageRange}.`
        : null,
    "Extract the Topic Map JSON from this PDF now.",
  ]
    .filter(Boolean)
    .join("\n");

  const contents: GeminiContent[] = [
    {
      role: "user",
      parts: [
        {
          inlineData: {
            mimeType: "application/pdf",
            data: pdfBase64,
          },
        },
        {
          text: contextLines,
        },
      ],
    },
  ];

  let lastErrorMessage = "Failed to analyze PDF.";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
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
            maxOutputTokens: 4096,
            responseMimeType: "application/json",
          },
        }),
      });

      const data = (await apiRes.json().catch(() => ({}))) as GeminiResponse;

      if (!apiRes.ok) {
        const errMsg =
          data?.error?.message || `Gemini API request failed (${apiRes.status}).`;
        lastErrorMessage = errMsg;

        if (attempt < MAX_ATTEMPTS && isRetryableStatus(apiRes.status)) {
          await sleep(800 * attempt);
          continue;
        }

        return NextResponse.json(
          { error: errMsg },
          { status: apiRes.status }
        );
      }

      const textOutput =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("\n") ?? "";

      const cleaned = stripCodeFences(textOutput);
      let jsonPayload: unknown;
      try {
        jsonPayload = JSON.parse(cleaned);
      } catch {
        lastErrorMessage = "Model returned non-JSON output.";
        if (attempt < MAX_ATTEMPTS) {
          contents.push(
            { role: "model", parts: [{ text: textOutput || "{}" }] },
            {
              role: "user",
              parts: [
                {
                  text: 'Your previous response was not valid JSON. Return ONLY raw JSON matching { "topics": [{ "title": string, "summary": string, "keyConcepts": string[], "pageRange"?: string }] } with no markdown or extra text.',
                },
              ],
            }
          );
          continue;
        }
        break;
      }

      const validated = TopicExtractionResponseSchema.safeParse(jsonPayload);
      if (!validated.success) {
        lastErrorMessage = "Model output failed schema validation.";
        if (attempt < MAX_ATTEMPTS) {
          contents.push(
            { role: "model", parts: [{ text: cleaned }] },
            {
              role: "user",
              parts: [
                {
                  text: `Schema validation failed: ${validated.error.issues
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

      return NextResponse.json({
        topics: validated.data.topics,
        usage: {
          inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
          cacheCreationInputTokens: 0,
          cacheReadInputTokens: data.usageMetadata?.cachedContentTokenCount ?? 0,
        },
      });
    } catch (err) {
      lastErrorMessage =
        err instanceof Error ? err.message : "Gemini API request failed.";
      if (attempt < MAX_ATTEMPTS) {
        await sleep(800 * attempt);
        continue;
      }
      return NextResponse.json({ error: lastErrorMessage }, { status: 500 });
    }
  }

  return NextResponse.json({ error: lastErrorMessage }, { status: 422 });
}
