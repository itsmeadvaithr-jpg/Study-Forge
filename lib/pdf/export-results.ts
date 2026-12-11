import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { InsightsResponse } from "@/lib/ai/schemas";
import type { Exam, ExamAttempt } from "@/lib/db/types";
import type { DifficultyStat, TopicStat } from "@/lib/grading/grade-exam";

export interface ExportResultsPdfOptions {
  exam: Exam;
  attempt: ExamAttempt;
  folderName?: string;
  topicStats: TopicStat[];
  difficultyStats: DifficultyStat[];
  insights?: InsightsResponse | null;
}

/**
 * Sanitize text for WinAnsi encoding in StandardFonts (Helvetica).
 * Replaces smart quotes/dashes and strips unsupported characters.
 */
function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        // Hard-break very long tokens
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${secs}s`;
}

export async function exportExamResultsPdf({
  exam,
  attempt,
  folderName,
  topicStats,
  difficultyStats,
  insights,
}: ExportResultsPdfOptions): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;

  const colors = {
    text: rgb(0.08, 0.11, 0.18),
    muted: rgb(0.39, 0.45, 0.55),
    accent: rgb(0.15, 0.39, 0.92),
    success: rgb(0.02, 0.59, 0.41),
    warning: rgb(0.85, 0.47, 0.02),
    danger: rgb(0.86, 0.15, 0.15),
    border: rgb(0.85, 0.88, 0.93),
  };

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawWrapped = (
    text: string,
    opts: {
      font?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      indent?: number;
      lineGap?: number;
    } = {}
  ) => {
    const font = opts.font ?? fontRegular;
    const size = opts.size ?? 10;
    const color = opts.color ?? colors.text;
    const indent = opts.indent ?? 0;
    const lineGap = opts.lineGap ?? 4;
    const lines = wrapText(text, font, size, contentWidth - indent);

    for (const line of lines) {
      ensureSpace(size + lineGap + 2);
      page.drawText(line, {
        x: margin + indent,
        y: y - size,
        size,
        font,
        color,
      });
      y -= size + lineGap;
    }
  };

  const drawDivider = () => {
    ensureSpace(14);
    y -= 4;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageWidth - margin, y },
      thickness: 0.75,
      color: colors.border,
    });
    y -= 10;
  };

  // Header
  drawWrapped("StudyForge - Exam Results Report", {
    font: fontBold,
    size: 11,
    color: colors.accent,
  });
  y -= 2;
  drawWrapped(exam.title, {
    font: fontBold,
    size: 18,
    color: colors.text,
    lineGap: 6,
  });

  const score = attempt.score ?? 0;
  const maxScore = Math.max(1, attempt.maxScore);
  const pct = Math.round((score / maxScore) * 100);
  const completedDate = new Date(
    attempt.completedAt ?? attempt.startedAt
  ).toLocaleString();
  const durationMs =
    attempt.completedAt !== null
      ? Math.max(0, attempt.completedAt - attempt.startedAt)
      : 0;

  const metaParts = [
    folderName ? `Subject: ${folderName}` : null,
    `Completed: ${completedDate}`,
    `Time Spent: ${formatDuration(durationMs)}`,
  ].filter(Boolean);

  drawWrapped(metaParts.join("  |  "), {
    size: 9.5,
    color: colors.muted,
    lineGap: 6,
  });

  drawWrapped(
    `Final Score: ${score} / ${maxScore} (${pct}%)   |   Questions: ${exam.questions.length}   |   Difficulty: ${exam.difficulty.toUpperCase()}`,
    {
      font: fontBold,
      size: 11.5,
      color: pct >= 75 ? colors.success : pct >= 50 ? colors.warning : colors.danger,
      lineGap: 6,
    }
  );

  drawDivider();

  // Topic Breakdown
  drawWrapped("Topic Performance", {
    font: fontBold,
    size: 13,
    color: colors.text,
    lineGap: 6,
  });
  for (const stat of topicStats) {
    drawWrapped(
      `- ${stat.topic}: ${stat.accuracyPercent}% (${stat.earnedPoints}/${stat.maxPoints} pts, ${stat.questionCount} questions)`,
      { size: 10, indent: 6, lineGap: 4 }
    );
  }

  y -= 4;
  drawWrapped("Difficulty Breakdown", {
    font: fontBold,
    size: 13,
    color: colors.text,
    lineGap: 6,
  });
  for (const diff of difficultyStats) {
    drawWrapped(
      `- ${diff.label}: ${diff.accuracyPercent}% (${diff.correctCount}/${diff.questionCount} full credit, ${diff.earnedPoints}/${diff.maxPoints} pts)`,
      { size: 10, indent: 6, lineGap: 4 }
    );
  }

  // Insights
  if (insights) {
    drawDivider();
    drawWrapped("Where to Work More - Study Insights", {
      font: fontBold,
      size: 13,
      color: colors.text,
      lineGap: 6,
    });
    drawWrapped(insights.overallSummary, {
      size: 10,
      color: colors.muted,
      lineGap: 6,
    });

    for (const weak of insights.weakTopics) {
      drawWrapped(
        `[${weak.priority.toUpperCase()}] ${weak.topic} (${weak.accuracyPercent}%)`,
        { font: fontBold, size: 10.5, indent: 6, lineGap: 3 }
      );
      drawWrapped(weak.diagnosis, { size: 9.5, indent: 12, lineGap: 3 });
      for (const action of weak.actionItems) {
        drawWrapped(`* ${action}`, {
          size: 9.5,
          color: colors.muted,
          indent: 16,
          lineGap: 3,
        });
      }
      y -= 3;
    }

    if (insights.studyPlan.length > 0) {
      drawWrapped("Recommended Next Steps:", {
        font: fontBold,
        size: 10.5,
        lineGap: 4,
      });
      insights.studyPlan.forEach((step, idx) => {
        drawWrapped(`${idx + 1}. ${step}`, {
          size: 9.5,
          indent: 8,
          lineGap: 3,
        });
      });
    }
  }

  // Answer Review
  drawDivider();
  drawWrapped("Question-by-Question Answer Review", {
    font: fontBold,
    size: 13,
    color: colors.text,
    lineGap: 8,
  });

  exam.questions.forEach((q, idx) => {
    const fb = attempt.gradingFeedback?.[q.id];
    const earned = fb?.score ?? 0;
    const maxPts = fb?.maxScore ?? q.points ?? 1;
    const statusLabel =
      earned >= maxPts
        ? "CORRECT"
        : earned > 0
          ? "PARTIAL"
          : "INCORRECT";
    const statusColor =
      earned >= maxPts
        ? colors.success
        : earned > 0
          ? colors.warning
          : colors.danger;

    ensureSpace(64);
    drawWrapped(
      `Q${idx + 1} [${statusLabel} - ${earned}/${maxPts} pts] (${q.topic} | ${q.difficulty.toUpperCase()})`,
      { font: fontBold, size: 10.5, color: statusColor, lineGap: 4 }
    );
    drawWrapped(q.prompt, { size: 10, indent: 6, lineGap: 4 });

    const rawAns = attempt.answers[q.id];
    const studentAns = Array.isArray(rawAns)
      ? rawAns.length > 0
        ? rawAns.join(", ")
        : "(No answer)"
      : typeof rawAns === "string" && rawAns.trim()
        ? rawAns.trim()
        : "(No answer)";
    const expectedAns = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.join(", ")
      : q.correctAnswer;

    drawWrapped(`Your Answer: ${studentAns}`, {
      size: 9.5,
      color: colors.text,
      indent: 10,
      lineGap: 3,
    });
    drawWrapped(`Correct / Model Answer: ${expectedAns}`, {
      size: 9.5,
      color: colors.success,
      indent: 10,
      lineGap: 3,
    });
    if (fb?.feedback) {
      drawWrapped(`Feedback: ${fb.feedback}`, {
        size: 9.5,
        color: colors.muted,
        indent: 10,
        lineGap: 3,
      });
    }
    drawWrapped(`Explanation: ${q.explanation}`, {
      size: 9.5,
      color: colors.muted,
      indent: 10,
      lineGap: 6,
    });
    y -= 4;
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(blob);
  const slug = exam.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug || "exam"}-results.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
