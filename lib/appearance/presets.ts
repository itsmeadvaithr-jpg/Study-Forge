import { db } from "@/lib/db/database";
import type { CustomBackgroundRecord } from "@/lib/db/types";

export type ThemeMode = "light" | "dark";

export interface AccentPalette {
  primary: string;
  hover: string;
  soft: string;
  secondary: string;
  shadow: string;
}

export interface BackgroundPreset {
  id: string;
  name: string;
  description: string;
  theme: ThemeMode;
  canvas: string;
  mesh1: string;
  mesh2: string;
  mesh3: string;
  mesh4: string;
  /** Lightweight CSS gradient used when reduce-graphics is enabled or for swatch previews */
  staticGradient: string;
  /** Preview swatch colors */
  swatches: [string, string, string];
  /** Accent palette matched to this wallpaper */
  accent: AccentPalette;
}

export const LIGHT_BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: "aurora-mist",
    name: "Aurora Mist",
    description: "Cool sky, lavender & mint",
    theme: "light",
    canvas: "#eef2f9",
    mesh1: "rgba(99, 148, 255, 0.24)",
    mesh2: "rgba(168, 130, 255, 0.20)",
    mesh3: "rgba(56, 211, 189, 0.16)",
    mesh4: "rgba(255, 168, 212, 0.14)",
    staticGradient:
      "radial-gradient(circle at 15% 15%, rgba(99,148,255,0.18), transparent 50%), radial-gradient(circle at 85% 25%, rgba(168,130,255,0.16), transparent 50%), #eef2f9",
    swatches: ["#eef2f9", "#6394ff", "#a882ff"],
    accent: {
      primary: "#2563eb",
      hover: "#1d4ed8",
      soft: "rgba(37, 99, 235, 0.12)",
      secondary: "#7c3aed",
      shadow: "rgba(37, 99, 235, 0.42)",
    },
  },
  {
    id: "warm-sand",
    name: "Warm Sand",
    description: "Soft parchment, amber & peach",
    theme: "light",
    canvas: "#f7f3eb",
    mesh1: "rgba(245, 158, 11, 0.20)",
    mesh2: "rgba(251, 146, 60, 0.18)",
    mesh3: "rgba(244, 114, 182, 0.14)",
    mesh4: "rgba(234, 179, 8, 0.14)",
    staticGradient:
      "radial-gradient(circle at 20% 20%, rgba(245,158,11,0.16), transparent 52%), radial-gradient(circle at 80% 75%, rgba(251,146,60,0.14), transparent 50%), #f7f3eb",
    swatches: ["#f7f3eb", "#f59e0b", "#fb923c"],
    accent: {
      primary: "#b45309",
      hover: "#92400e",
      soft: "rgba(180, 83, 9, 0.13)",
      secondary: "#c2410c",
      shadow: "rgba(180, 83, 9, 0.38)",
    },
  },
  {
    id: "botanical-sage",
    name: "Botanical Sage",
    description: "Crisp eucalyptus & seafoam",
    theme: "light",
    canvas: "#ecf5f1",
    mesh1: "rgba(16, 185, 129, 0.20)",
    mesh2: "rgba(20, 184, 166, 0.18)",
    mesh3: "rgba(56, 189, 248, 0.15)",
    mesh4: "rgba(132, 204, 22, 0.12)",
    staticGradient:
      "radial-gradient(circle at 18% 20%, rgba(16,185,129,0.16), transparent 50%), radial-gradient(circle at 82% 30%, rgba(56,189,248,0.14), transparent 50%), #ecf5f1",
    swatches: ["#ecf5f1", "#10b981", "#38bdf8"],
    accent: {
      primary: "#047857",
      hover: "#065f46",
      soft: "rgba(4, 120, 87, 0.12)",
      secondary: "#0f766e",
      shadow: "rgba(4, 120, 87, 0.38)",
    },
  },
  {
    id: "rose-quartz",
    name: "Rose Quartz",
    description: "Blush pearl, iris & coral",
    theme: "light",
    canvas: "#f7eff4",
    mesh1: "rgba(244, 114, 182, 0.20)",
    mesh2: "rgba(167, 139, 250, 0.18)",
    mesh3: "rgba(251, 113, 133, 0.15)",
    mesh4: "rgba(96, 165, 250, 0.12)",
    staticGradient:
      "radial-gradient(circle at 20% 15%, rgba(244,114,182,0.16), transparent 52%), radial-gradient(circle at 80% 80%, rgba(167,139,250,0.16), transparent 50%), #f7eff4",
    swatches: ["#f7eff4", "#f472b6", "#a78bfa"],
    accent: {
      primary: "#be185d",
      hover: "#9d174d",
      soft: "rgba(190, 24, 93, 0.12)",
      secondary: "#7c3aed",
      shadow: "rgba(190, 24, 93, 0.38)",
    },
  },
  {
    id: "minimal-paper",
    name: "Minimal Paper",
    description: "Clean distraction-free slate",
    theme: "light",
    canvas: "#f1f5f9",
    mesh1: "rgba(148, 163, 184, 0.16)",
    mesh2: "rgba(100, 116, 139, 0.12)",
    mesh3: "rgba(59, 130, 246, 0.08)",
    mesh4: "rgba(203, 213, 225, 0.18)",
    staticGradient:
      "linear-gradient(180deg, #f8fafc 0%, #eef2f6 100%)",
    swatches: ["#f8fafc", "#cbd5e1", "#94a3b8"],
    accent: {
      primary: "#334155",
      hover: "#1e293b",
      soft: "rgba(51, 65, 85, 0.12)",
      secondary: "#475569",
      shadow: "rgba(51, 65, 85, 0.35)",
    },
  },
];

export const DARK_BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: "midnight-nebula",
    name: "Midnight Nebula",
    description: "Deep indigo, cobalt & violet",
    theme: "dark",
    canvas: "#070b14",
    mesh1: "rgba(59, 130, 246, 0.22)",
    mesh2: "rgba(139, 92, 246, 0.20)",
    mesh3: "rgba(20, 184, 166, 0.16)",
    mesh4: "rgba(236, 72, 153, 0.12)",
    staticGradient:
      "radial-gradient(circle at 18% 18%, rgba(59,130,246,0.16), transparent 50%), radial-gradient(circle at 85% 28%, rgba(139,92,246,0.15), transparent 50%), #070b14",
    swatches: ["#070b14", "#3b82f6", "#8b5cf6"],
    accent: {
      primary: "#3b82f6",
      hover: "#60a5fa",
      soft: "rgba(59, 130, 246, 0.20)",
      secondary: "#a78bfa",
      shadow: "rgba(59, 130, 246, 0.45)",
    },
  },
  {
    id: "emerald-abyss",
    name: "Emerald Abyss",
    description: "Obsidian teal & aurora green",
    theme: "dark",
    canvas: "#06100e",
    mesh1: "rgba(16, 185, 129, 0.22)",
    mesh2: "rgba(6, 182, 212, 0.18)",
    mesh3: "rgba(52, 211, 153, 0.14)",
    mesh4: "rgba(59, 130, 246, 0.12)",
    staticGradient:
      "radial-gradient(circle at 20% 20%, rgba(16,185,129,0.16), transparent 50%), radial-gradient(circle at 80% 75%, rgba(6,182,212,0.14), transparent 50%), #06100e",
    swatches: ["#06100e", "#10b981", "#06b6d4"],
    accent: {
      primary: "#059669",
      hover: "#10b981",
      soft: "rgba(16, 185, 129, 0.20)",
      secondary: "#2dd4bf",
      shadow: "rgba(16, 185, 129, 0.42)",
    },
  },
  {
    id: "crimson-dusk",
    name: "Crimson Dusk",
    description: "Deep plum, ember & rose",
    theme: "dark",
    canvas: "#110810",
    mesh1: "rgba(236, 72, 153, 0.20)",
    mesh2: "rgba(168, 85, 247, 0.20)",
    mesh3: "rgba(249, 115, 22, 0.14)",
    mesh4: "rgba(244, 63, 94, 0.14)",
    staticGradient:
      "radial-gradient(circle at 15% 20%, rgba(236,72,153,0.15), transparent 50%), radial-gradient(circle at 82% 70%, rgba(168,85,247,0.15), transparent 50%), #110810",
    swatches: ["#110810", "#ec4899", "#a855f7"],
    accent: {
      primary: "#db2777",
      hover: "#ec4899",
      soft: "rgba(236, 72, 153, 0.20)",
      secondary: "#c084fc",
      shadow: "rgba(236, 72, 153, 0.42)",
    },
  },
  {
    id: "oceanic-trench",
    name: "Oceanic Trench",
    description: "Abyssal navy, cyan & sapphire",
    theme: "dark",
    canvas: "#050d1a",
    mesh1: "rgba(14, 165, 233, 0.22)",
    mesh2: "rgba(37, 99, 235, 0.22)",
    mesh3: "rgba(45, 212, 191, 0.14)",
    mesh4: "rgba(99, 102, 241, 0.14)",
    staticGradient:
      "radial-gradient(circle at 20% 25%, rgba(14,165,233,0.16), transparent 50%), radial-gradient(circle at 80% 30%, rgba(37,99,235,0.16), transparent 50%), #050d1a",
    swatches: ["#050d1a", "#0ea5e9", "#2563eb"],
    accent: {
      primary: "#0284c7",
      hover: "#0ea5e9",
      soft: "rgba(14, 165, 233, 0.20)",
      secondary: "#38bdf8",
      shadow: "rgba(14, 165, 233, 0.42)",
    },
  },
  {
    id: "oled-obsidian",
    name: "OLED Obsidian",
    description: "Ultra-clean dark charcoal",
    theme: "dark",
    canvas: "#05070c",
    mesh1: "rgba(71, 85, 105, 0.14)",
    mesh2: "rgba(51, 65, 85, 0.12)",
    mesh3: "rgba(96, 165, 250, 0.08)",
    mesh4: "rgba(30, 41, 59, 0.16)",
    staticGradient:
      "linear-gradient(180deg, #05070c 0%, #0b101b 100%)",
    swatches: ["#05070c", "#1e293b", "#475569"],
    accent: {
      primary: "#4f46e5",
      hover: "#6366f1",
      soft: "rgba(99, 102, 241, 0.20)",
      secondary: "#94a3b8",
      shadow: "rgba(99, 102, 241, 0.42)",
    },
  },
];

export const DEFAULT_LIGHT_PRESET_ID = "aurora-mist";
export const DEFAULT_DARK_PRESET_ID = "midnight-nebula";
export const CUSTOM_BACKGROUND_ID = "custom";

export function getPresetById(
  theme: ThemeMode,
  id: string
): BackgroundPreset {
  const list =
    theme === "dark" ? DARK_BACKGROUND_PRESETS : LIGHT_BACKGROUND_PRESETS;
  return list.find((p) => p.id === id) ?? list[0];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Samples a custom background image/GIF to derive a vibrant, WCAG-safe accent palette.
 */
export async function extractAccentFromImage(
  blob: Blob,
  theme: ThemeMode
): Promise<AccentPalette | undefined> {
  if (typeof document === "undefined") return undefined;

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    ctx.drawImage(img, 0, 0, 24, 24);
    const { data } = ctx.getImageData(0, 0, 24, 24);

    let bestScore = -1;
    let bestHue = 221;
    let bestSat = 72;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      count++;

      const [h, s, l] = rgbToHsl(r, g, b);
      // Prefer saturated mid-tones over near-white or near-black pixels
      const lumWeight = 1 - Math.abs(l - 50) / 55;
      const score = s * Math.max(0.15, lumWeight);
      if (score > bestScore) {
        bestScore = score;
        bestHue = h;
        bestSat = s;
      }
    }

    if (count === 0) return undefined;
    if (bestSat < 18) {
      const [h, s] = rgbToHsl(sumR / count, sumG / count, sumB / count);
      bestHue = h;
      bestSat = Math.max(s, 35);
    }

    const sat = Math.min(82, Math.max(48, bestSat));
    const primaryL = theme === "dark" ? 46 : 38;
    const hoverL = theme === "dark" ? 54 : 31;

    const [pr, pg, pb] = hslToRgb(bestHue, sat, primaryL);
    const [hr, hg, hb] = hslToRgb(bestHue, sat, hoverL);
    const [sr, sg, sb] = hslToRgb((bestHue + 35) % 360, sat, theme === "dark" ? 64 : 44);

    return {
      primary: rgbToHex(pr, pg, pb),
      hover: rgbToHex(hr, hg, hb),
      soft: `rgba(${pr}, ${pg}, ${pb}, ${theme === "dark" ? 0.22 : 0.13})`,
      secondary: rgbToHex(sr, sg, sb),
      shadow: `rgba(${pr}, ${pg}, ${pb}, 0.40)`,
    };
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const MAX_CUSTOM_BG_BYTES = 25 * 1024 * 1024; // 25 MB

export async function saveCustomBackground(
  theme: ThemeMode,
  file: File
): Promise<CustomBackgroundRecord> {
  if (!file.type.startsWith("image/") && !file.name.toLowerCase().endsWith(".gif")) {
    throw new Error("Please select an image or .gif file.");
  }
  if (file.size > MAX_CUSTOM_BG_BYTES) {
    throw new Error("Background image must be 25 MB or smaller.");
  }

  const accent = await extractAccentFromImage(file, theme);

  const record: CustomBackgroundRecord = {
    theme,
    blob: file,
    fileName: file.name,
    mimeType: file.type || "image/png",
    updatedAt: Date.now(),
    accent,
  };

  await db.backgrounds.put(record);
  return record;
}

export async function getCustomBackground(
  theme: ThemeMode
): Promise<CustomBackgroundRecord | undefined> {
  return db.backgrounds.get(theme);
}

export async function deleteCustomBackground(theme: ThemeMode): Promise<void> {
  await db.backgrounds.delete(theme);
}
