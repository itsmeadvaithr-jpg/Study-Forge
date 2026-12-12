import JSZip from "jszip";
import { NextResponse } from "next/server";
import {
  GenerateSlidesRequestSchema,
  GenerateSlidesResponseSchema,
  type GeneratedSlide,
  type GenerateSlidesRequest,
  type SlideAudienceLevel,
  type SlideLayout,
} from "@/lib/ai/schemas";

export const maxDuration = 120;

const DEFAULT_PRESENTON_URL = "http://localhost:5000";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_GEMINI_ATTEMPTS = 3;

const VALID_LAYOUTS = new Set<SlideLayout>([
  "title",
  "bullets",
  "two-column",
  "summary",
]);

const GEMINI_SYSTEM_PROMPT = [
  "You are an expert instructional designer creating a clean, high-impact academic PowerPoint presentation.",
  "Transform the provided subject topics and context into concise, well-structured slides.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no prose outside JSON):",
  "{",
  '  "deckTitle": "string",',
  '  "slides": [',
  "    {",
  '      "title": "string (clear, punchy slide heading)",',
  '      "layout": "title" | "bullets" | "two-column" | "summary",',
  '      "bullets": ["string (concise bullet point, 6-16 words each)"],',
  '      "speakerNotes": "string (optional 1-3 sentences for the presenter)"',
  "    }",
  "  ]",
  "}",
  "Rules:",
  "- Generate the exact number of slides requested in slideCount.",
  '- Slide 1 MUST use layout "title" with the deck title and 2-3 subtitle/agenda bullets.',
  '- The final slide SHOULD use layout "summary" with key takeaways.',
  '- Middle slides should alternate thoughtfully between "bullets" (3-5 bullets) and "two-column" (4-6 balanced bullets) where appropriate.',
  "- Keep every bullet concise, scannable, and free of markdown bold/italic syntax.",
  "- Adapt depth and terminology to the requested audienceLevel (introductory, intermediate, advanced).",
  "- If includeSpeakerNotes is true, provide helpful 1-3 sentence speakerNotes on each slide; if false, omit speakerNotes.",
  "- Never include emojis or decorative Unicode symbols anywhere in the JSON output.",
].join("\n");

interface PresentonGenerateResponse {
  presentation_id?: string;
  path?: string;
  edit_path?: string;
  detail?: string;
  error?: string;
  message?: string;
}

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

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function extractParagraphsFromXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [];

  for (const pBlock of pMatches) {
    const tMatches = pBlock.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    const line = tMatches
      .map((tTag) => decodeXmlEntities(tTag.replace(/<\/?a:t[^>]*>/g, "")))
      .join("")
      .trim();
    if (line.length > 0) {
      paragraphs.push(line);
    }
  }

  return paragraphs;
}

async function parsePptxToSlides(
  buffer: ArrayBuffer,
  input: GenerateSlidesRequest
): Promise<GeneratedSlide[]> {
  const zip = await JSZip.loadAsync(buffer);

  const slideFiles = Object.keys(zip.files)
    .map((name) => {
      const match = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
      return match ? { name, index: Number(match[1]) } : null;
    })
    .filter((entry): entry is { name: string; index: number } => entry !== null)
    .sort((a, b) => a.index - b.index);

  const slides: GeneratedSlide[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const entry = slideFiles[i];
    const xml = await zip.files[entry.name].async("string");
    const paragraphs = extractParagraphsFromXml(xml);

    const title = (paragraphs[0] ?? `Slide ${i + 1}`).slice(0, 160);
    const bodyLines = paragraphs
      .slice(1)
      .map((line) => line.slice(0, 320))
      .filter((line) => line.length > 0)
      .slice(0, 8);

    let layout: SlideLayout = "bullets";
    if (i === 0) {
      layout = "title";
    } else if (i === slideFiles.length - 1) {
      layout = "summary";
    }

    let speakerNotes: string | undefined;
    if (input.includeSpeakerNotes) {
      const notesPath = `ppt/notesSlides/notesSlide${entry.index}.xml`;
      const notesFile = zip.files[notesPath];
      if (notesFile) {
        const notesXml = await notesFile.async("string");
        const notesLines = extractParagraphsFromXml(notesXml).filter(
          (line) => !/^\d+$/.test(line)
        );
        if (notesLines.length > 0) {
          speakerNotes = notesLines.join(" ").slice(0, 1200);
        }
      }
    }

    slides.push({
      title,
      layout,
      bullets:
        bodyLines.length > 0
          ? bodyLines
          : [
              input.selectedTopics[i % input.selectedTopics.length] ??
                input.deckTitle,
            ],
      ...(speakerNotes ? { speakerNotes } : {}),
    });
  }

  return slides;
}

function mapAudienceTone(level: SlideAudienceLevel): string {
  switch (level) {
    case "introductory":
      return "educational";
    case "advanced":
      return "academic";
    default:
      return "professional";
  }
}

function buildPresentonPrompt(input: GenerateSlidesRequest): string {
  const lines: string[] = [
    `Presentation Title: ${input.deckTitle}`,
    `Subject Folder: ${input.folderName}`,
    `Audience Level: ${input.audienceLevel}`,
    `Requested Slide Count: ${input.slideCount}`,
    `Topics to Cover: ${input.selectedTopics.join(", ")}`,
    "Formatting Rules: Keep bullet points concise and scannable. Do not include emojis anywhere in the slides.",
  ];

  if (input.includeSpeakerNotes) {
    lines.push("Include helpful presenter speaker notes for each slide.");
  }

  if (input.topicContext.length > 0) {
    lines.push("", "Source Topic Summaries:");
    for (const ctx of input.topicContext) {
      const concepts =
        ctx.keyConcepts.length > 0
          ? ` Key concepts: ${ctx.keyConcepts.join(", ")}.`
          : "";
      lines.push(`- ${ctx.title}: ${ctx.summary}${concepts}`);
    }
  }

  return lines.join("\n");
}

function resolvePresentonAssetUrl(baseUrl: string, assetPath: string): string {
  if (/^https?:\/\//i.test(assetPath)) {
    return assetPath;
  }
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
  return `${normalizedBase}${normalizedPath}`;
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

function normalizeGeminiSlidesPayload(
  raw: unknown,
  input: GenerateSlidesRequest
): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const record = raw as Record<string, unknown>;
  const rawSlides = Array.isArray(record.slides) ? record.slides : [];

  const normalizedSlides = rawSlides
    .slice(0, Math.max(input.slideCount, 1))
    .map((item, idx) => {
      if (!item || typeof item !== "object") return item;
      const slide = item as Record<string, unknown>;

      let layout: SlideLayout = "bullets";
      if (
        typeof slide.layout === "string" &&
        VALID_LAYOUTS.has(slide.layout as SlideLayout)
      ) {
        layout = slide.layout as SlideLayout;
      } else if (idx === 0) {
        layout = "title";
      } else if (idx === rawSlides.length - 1) {
        layout = "summary";
      }

      const rawBullets = Array.isArray(slide.bullets) ? slide.bullets : [];
      const bullets = rawBullets
        .map((b) => (typeof b === "string" ? b.trim() : ""))
        .filter((b) => b.length > 0)
        .slice(0, 8);

      const speakerNotes =
        input.includeSpeakerNotes &&
        typeof slide.speakerNotes === "string" &&
        slide.speakerNotes.trim().length > 0
          ? slide.speakerNotes.trim().slice(0, 1200)
          : undefined;

      return {
        title:
          typeof slide.title === "string" && slide.title.trim().length > 0
            ? slide.title.trim().slice(0, 160)
            : `Slide ${idx + 1}`,
        layout,
        bullets:
          bullets.length > 0
            ? bullets
            : [input.selectedTopics[0] ?? input.deckTitle],
        ...(speakerNotes ? { speakerNotes } : {}),
      };
    });

  return {
    deckTitle:
      typeof record.deckTitle === "string" && record.deckTitle.trim().length > 0
        ? record.deckTitle.trim().slice(0, 160)
        : input.deckTitle,
    slides: normalizedSlides,
  };
}

async function generateViaGemini(
  input: GenerateSlidesRequest,
  apiKey: string
): Promise<NextResponse> {
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }> = [
    {
      role: "user",
      parts: [{ text: JSON.stringify(input, null, 2) }],
    },
  ];

  let lastError = "Failed to generate slide deck.";

  for (let attempt = 1; attempt <= MAX_GEMINI_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: GEMINI_SYSTEM_PROMPT }],
          },
          contents,
          generationConfig: {
            temperature: 0.35,
            responseMimeType: "application/json",
          },
        }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as GeminiResponse | null;

      if (!response.ok) {
        lastError =
          payload?.error?.message ||
          `Gemini API returned status ${response.status}.`;
        if (attempt < MAX_GEMINI_ATTEMPTS && isRetryableStatus(response.status)) {
          await sleep(800 * Math.pow(2, attempt - 1));
          continue;
        }
        return NextResponse.json(
          { error: lastError },
          { status: response.status }
        );
      }

      const rawText =
        payload?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("") ?? "";

      if (!rawText.trim()) {
        lastError = "Model returned an empty slide deck response.";
        if (attempt < MAX_GEMINI_ATTEMPTS) {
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
        lastError = "Model returned malformed JSON for slide deck.";
        if (attempt < MAX_GEMINI_ATTEMPTS) {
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

      const normalized = normalizeGeminiSlidesPayload(jsonParsed, input);
      const validated = GenerateSlidesResponseSchema.safeParse(normalized);
      if (!validated.success) {
        lastError = "Slide deck response failed schema validation.";
        if (attempt < MAX_GEMINI_ATTEMPTS) {
          contents.push({ role: "model", parts: [{ text: rawText }] });
          contents.push({
            role: "user",
            parts: [
              {
                text: `Schema validation failed: ${JSON.stringify(
                  validated.error.flatten().fieldErrors
                )}. Return ONLY valid JSON matching the exact schema with ${input.slideCount} slides.`,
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
      if (attempt < MAX_GEMINI_ATTEMPTS) {
        await sleep(800 * Math.pow(2, attempt - 1));
        continue;
      }
    }
  }

  return NextResponse.json({ error: lastError }, { status: 502 });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedInput = GenerateSlidesRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error: "Invalid slide generation request payload.",
        details: parsedInput.error.flatten(),
      },
      { status: 400 }
    );
  }

  const input = parsedInput.data;
  const presentonUrl = (
    process.env.PRESENTON_URL?.trim() || DEFAULT_PRESENTON_URL
  ).replace(/\/+$/, "");
  const presentonApiKey = process.env.PRESENTON_API_KEY?.trim();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (presentonApiKey) {
    headers.Authorization = `Bearer ${presentonApiKey}`;
  }

  // 1. Try Presenton first when running locally or configured via PRESENTON_URL
  try {
    const generateResponse = await fetch(
      `${presentonUrl}/api/v1/ppt/presentation/generate`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          content: buildPresentonPrompt(input),
          n_slides: input.slideCount,
          language: "English",
          template: "general",
          tone: mapAudienceTone(input.audienceLevel),
          export_as: "pptx",
        }),
      }
    );

    const payload = (await generateResponse
      .json()
      .catch(() => null)) as PresentonGenerateResponse | null;

    if (!generateResponse.ok || !payload?.path || !payload?.presentation_id) {
      const msg =
        payload?.detail ||
        payload?.error ||
        payload?.message ||
        `Presenton API returned status ${generateResponse.status}.`;
      return NextResponse.json(
        { error: msg },
        { status: generateResponse.ok ? 502 : generateResponse.status }
      );
    }

    let slides: GeneratedSlide[] = [];
    try {
      const pptxUrl = resolvePresentonAssetUrl(presentonUrl, payload.path);
      const pptxRes = await fetch(pptxUrl, {
        headers: presentonApiKey
          ? { Authorization: `Bearer ${presentonApiKey}` }
          : undefined,
      });
      if (pptxRes.ok) {
        const arrayBuffer = await pptxRes.arrayBuffer();
        slides = await parsePptxToSlides(arrayBuffer, input);
      }
    } catch {
      // Fallback below if the .pptx binary could not be parsed
    }

    if (slides.length === 0) {
      slides = [
        {
          title: input.deckTitle,
          layout: "title",
          bullets: input.selectedTopics.slice(0, 5),
        },
      ];
    }

    const responsePayload = {
      deckTitle: input.deckTitle,
      slides,
      presenton: {
        presentationId: payload.presentation_id,
        downloadPath: payload.path,
        ...(payload.edit_path ? { editPath: payload.edit_path } : {}),
      },
    };

    const validated = GenerateSlidesResponseSchema.safeParse(responsePayload);
    if (!validated.success) {
      return NextResponse.json(
        {
          error: "Presenton response failed schema validation.",
          details: validated.error.flatten(),
        },
        { status: 502 }
      );
    }

    return NextResponse.json(validated.data);
  } catch {
    // Presenton is not reachable; fall back to Gemini + client-side pptxgenjs
  }

  // 2. Fallback: Gemini API + pptxgenjs when Presenton is not running
  const userApiKey = request.headers.get("x-gemini-api-key")?.trim();
  const envApiKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey =
    userApiKey ||
    (envApiKey && envApiKey !== "your_gemini_api_key_here" ? envApiKey : "");

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Presenton is not running on port 5000, and no Gemini API key is configured. Enter your free Google Gemini API key or start Presenton.",
      },
      { status: 401 }
    );
  }

  return generateViaGemini(input, apiKey);
}
