"use client";

import { useTheme } from "@/components/theme/ThemeProvider";
import { CUSTOM_BACKGROUND_ID, getPresetById } from "@/lib/appearance/presets";

export function LiquidBackground() {
  const { theme, lightBg, darkBg, customBgUrls, reduceGraphics } = useTheme();

  const activeBgId = theme === "dark" ? darkBg : lightBg;
  const customUrl = customBgUrls[theme];
  const isCustomActive = activeBgId === CUSTOM_BACKGROUND_ID && Boolean(customUrl);
  const preset = getPresetById(theme, activeBgId);

  if (isCustomActive && customUrl) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={customUrl}
          alt=""
          className="h-full w-full object-cover"
        />
        {/* Contrast-preserving scrim so UI text stays WCAG AA readable */}
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === "dark"
                ? "rgba(7, 11, 20, 0.45)"
                : "rgba(238, 242, 249, 0.35)",
          }}
        />
      </div>
    );
  }

  if (reduceGraphics) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{ background: preset.staticGradient }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Subtle drifting gradient mesh blobs */}
      <div
        className="animate-mesh-1 absolute -top-1/4 -left-1/6 h-[62vw] w-[62vw] max-h-[780px] max-w-[780px] rounded-full blur-[110px]"
        style={{ background: "var(--bg-mesh-1)" }}
      />
      <div
        className="animate-mesh-2 absolute top-1/5 -right-1/6 h-[56vw] w-[56vw] max-h-[720px] max-w-[720px] rounded-full blur-[120px]"
        style={{ background: "var(--bg-mesh-2)" }}
      />
      <div
        className="animate-mesh-3 absolute -bottom-1/4 left-1/4 h-[50vw] w-[50vw] max-h-[680px] max-w-[680px] rounded-full blur-[115px]"
        style={{ background: "var(--bg-mesh-3)" }}
      />
      <div
        className="animate-mesh-1 absolute bottom-1/6 right-1/4 h-[40vw] w-[40vw] max-h-[540px] max-w-[540px] rounded-full blur-[120px]"
        style={{ background: "var(--bg-mesh-4)" }}
      />

      {/* Optional SVG filter for subtle liquid refraction on hero glass */}
      <svg className="sr-only" width="0" height="0">
        <defs>
          <filter id="liquid-glass-refraction" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="3"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>
    </div>
  );
}
