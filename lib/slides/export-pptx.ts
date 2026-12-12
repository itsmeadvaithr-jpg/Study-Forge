"use client";

import type PptxGenJS from "pptxgenjs";
import type { SlideDeck, SlideItem } from "@/lib/db";

function sanitizeFileName(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, "-");
  return cleaned.length > 0 ? cleaned.slice(0, 80) : "studyforge-slides";
}

function addFooter(
  pptxSlide: PptxGenJS.Slide,
  deckTitle: string,
  slideNumber: number,
  totalSlides: number,
  darkMode: boolean
) {
  const textColor = darkMode ? "94A3B8" : "64748B";
  const lineColor = darkMode ? "334155" : "E2E8F0";

  pptxSlide.addShape("line", {
    x: 0.6,
    y: 6.9,
    w: 12.13,
    h: 0,
    line: { color: lineColor, width: 0.75 },
  });

  pptxSlide.addText(deckTitle, {
    x: 0.6,
    y: 7.0,
    w: 9.5,
    h: 0.3,
    fontSize: 10,
    fontFace: "Arial",
    color: textColor,
  });

  pptxSlide.addText(`${slideNumber} / ${totalSlides}`, {
    x: 10.7,
    y: 7.0,
    w: 2.03,
    h: 0.3,
    fontSize: 10,
    fontFace: "Arial",
    color: textColor,
    align: "right",
  });
}

function renderTitleSlide(
  pptxSlide: PptxGenJS.Slide,
  slide: SlideItem,
  deck: SlideDeck,
  folderName?: string
) {
  pptxSlide.background = { color: "0F172A" };

  // Left vertical accent bar
  pptxSlide.addShape("rect", {
    x: 0.6,
    y: 1.1,
    w: 0.12,
    h: 1.4,
    fill: { color: "3B82F6" },
  });

  if (folderName) {
    pptxSlide.addText(folderName.toUpperCase(), {
      x: 0.9,
      y: 1.05,
      w: 11.4,
      h: 0.35,
      fontSize: 11,
      bold: true,
      fontFace: "Arial",
      color: "60A5FA",
      charSpacing: 1.5,
    });
  }

  pptxSlide.addText(slide.title || deck.title, {
    x: 0.9,
    y: 1.45,
    w: 11.4,
    h: 1.4,
    fontSize: 34,
    bold: true,
    fontFace: "Arial",
    color: "F8FAFC",
    valign: "top",
  });

  if (slide.bullets.length > 0) {
    pptxSlide.addShape("roundRect", {
      x: 0.9,
      y: 3.3,
      w: 11.4,
      h: 2.9,
      fill: { color: "1E293B" },
      line: { color: "334155", width: 1 },
      rectRadius: 0.12,
    });

    const bulletItems = slide.bullets.map((b) => ({
      text: b,
      options: {
        bullet: { code: "2022" },
        color: "E2E8F0",
        fontSize: 16,
        breakLine: true,
        paraSpaceAfter: 10,
      },
    }));

    pptxSlide.addText(bulletItems, {
      x: 1.25,
      y: 3.55,
      w: 10.7,
      h: 2.4,
      fontFace: "Arial",
      valign: "top",
    });
  }
}

function renderStandardBulletsSlide(
  pptxSlide: PptxGenJS.Slide,
  slide: SlideItem,
  isSummary: boolean
) {
  pptxSlide.background = { color: "F8FAFC" };

  // Top accent bar
  pptxSlide.addShape("rect", {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.1,
    fill: { color: isSummary ? "10B981" : "2563EB" },
  });

  if (isSummary) {
    pptxSlide.addText("KEY TAKEAWAYS", {
      x: 0.6,
      y: 0.35,
      w: 4,
      h: 0.28,
      fontSize: 10,
      bold: true,
      fontFace: "Arial",
      color: "059669",
      charSpacing: 1.4,
    });
  }

  pptxSlide.addText(slide.title, {
    x: 0.6,
    y: isSummary ? 0.65 : 0.45,
    w: 12.13,
    h: 0.75,
    fontSize: 26,
    bold: true,
    fontFace: "Arial",
    color: "0F172A",
  });

  // Content card
  pptxSlide.addShape("roundRect", {
    x: 0.6,
    y: 1.5,
    w: 12.13,
    h: 5.1,
    fill: { color: "FFFFFF" },
    line: { color: isSummary ? "A7F3D0" : "E2E8F0", width: 1.25 },
    rectRadius: 0.12,
  });

  const bulletItems = slide.bullets.map((b) => ({
    text: b,
    options: {
      bullet: { code: "2022" },
      color: "1E293B",
      fontSize: 17,
      breakLine: true,
      paraSpaceAfter: 14,
    },
  }));

  pptxSlide.addText(bulletItems, {
    x: 0.95,
    y: 1.85,
    w: 11.4,
    h: 4.4,
    fontFace: "Arial",
    valign: "top",
  });
}

function renderTwoColumnSlide(
  pptxSlide: PptxGenJS.Slide,
  slide: SlideItem
) {
  pptxSlide.background = { color: "F8FAFC" };

  pptxSlide.addShape("rect", {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.1,
    fill: { color: "2563EB" },
  });

  pptxSlide.addText(slide.title, {
    x: 0.6,
    y: 0.45,
    w: 12.13,
    h: 0.75,
    fontSize: 26,
    bold: true,
    fontFace: "Arial",
    color: "0F172A",
  });

  const mid = Math.ceil(slide.bullets.length / 2);
  const leftBullets = slide.bullets.slice(0, mid);
  const rightBullets = slide.bullets.slice(mid);

  // Left card
  pptxSlide.addShape("roundRect", {
    x: 0.6,
    y: 1.5,
    w: 5.9,
    h: 5.1,
    fill: { color: "FFFFFF" },
    line: { color: "E2E8F0", width: 1.25 },
    rectRadius: 0.12,
  });

  if (leftBullets.length > 0) {
    pptxSlide.addText(
      leftBullets.map((b) => ({
        text: b,
        options: {
          bullet: { code: "2022" },
          color: "1E293B",
          fontSize: 16,
          breakLine: true,
          paraSpaceAfter: 12,
        },
      })),
      {
        x: 0.9,
        y: 1.85,
        w: 5.3,
        h: 4.4,
        fontFace: "Arial",
        valign: "top",
      }
    );
  }

  // Right card
  pptxSlide.addShape("roundRect", {
    x: 6.83,
    y: 1.5,
    w: 5.9,
    h: 5.1,
    fill: { color: "FFFFFF" },
    line: { color: "E2E8F0", width: 1.25 },
    rectRadius: 0.12,
  });

  if (rightBullets.length > 0) {
    pptxSlide.addText(
      rightBullets.map((b) => ({
        text: b,
        options: {
          bullet: { code: "2022" },
          color: "1E293B",
          fontSize: 16,
          breakLine: true,
          paraSpaceAfter: 12,
        },
      })),
      {
        x: 7.13,
        y: 1.85,
        w: 5.3,
        h: 4.4,
        fontFace: "Arial",
        valign: "top",
      }
    );
  }
}

export async function exportSlideDeckToPptx(
  deck: SlideDeck,
  folderName?: string
): Promise<string> {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pres = new PptxGenJS();

  pres.layout = "LAYOUT_WIDE";
  pres.title = deck.title;
  pres.subject = folderName ? `${folderName} Study Presentation` : "StudyForge Presentation";
  pres.author = "StudyForge";

  const totalSlides = deck.slides.length;

  deck.slides.forEach((slide, index) => {
    const pptxSlide = pres.addSlide();
    const layout = slide.layout ?? (index === 0 ? "title" : "bullets");

    if (layout === "title") {
      renderTitleSlide(pptxSlide, slide, deck, folderName);
      addFooter(pptxSlide, deck.title, index + 1, totalSlides, true);
    } else if (layout === "two-column") {
      renderTwoColumnSlide(pptxSlide, slide);
      addFooter(pptxSlide, deck.title, index + 1, totalSlides, false);
    } else {
      renderStandardBulletsSlide(pptxSlide, slide, layout === "summary");
      addFooter(pptxSlide, deck.title, index + 1, totalSlides, false);
    }

    if (slide.speakerNotes && slide.speakerNotes.trim().length > 0) {
      pptxSlide.addNotes(slide.speakerNotes.trim());
    }
  });

  const fileName = `${sanitizeFileName(deck.title)}.pptx`;
  await pres.writeFile({ fileName });
  return fileName;
}
