"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GlassCard } from "@/components/ui";
import type { Exam, ExamAttempt } from "@/lib/db/types";
import type { DifficultyStat, TopicStat } from "@/lib/grading/grade-exam";

export interface ResultsChartsProps {
  exam: Exam;
  attempt: ExamAttempt;
  topicStats: TopicStat[];
  difficultyStats: DifficultyStat[];
  folderAttempts: ExamAttempt[];
  examTitlesById: Record<string, string>;
}

const TOOLTIP_STYLE = {
  backgroundColor: "rgba(15, 23, 42, 0.92)",
  border: "1px solid rgba(255, 255, 255, 0.16)",
  borderRadius: "12px",
  color: "#f8fafc",
  fontSize: "12px",
  padding: "8px 12px",
  boxShadow: "0 12px 32px rgba(0, 0, 0, 0.35)",
};

function getAccuracyColor(pct: number): string {
  if (pct >= 75) return "#10b981"; // emerald-500
  if (pct >= 50) return "#f59e0b"; // amber-500
  return "#ef4444"; // red-500
}

function truncateLabel(label: string, maxLen = 16): string {
  if (label.length <= maxLen) return label;
  return `${label.slice(0, maxLen - 1)}...`;
}

export function ResultsCharts({
  exam,
  attempt,
  topicStats,
  difficultyStats,
  folderAttempts,
  examTitlesById,
}: ResultsChartsProps) {
  const score = attempt.score ?? 0;
  const maxScore = Math.max(1, attempt.maxScore);
  const overallPct = Math.round((score / maxScore) * 100);

  const donutData = useMemo(() => {
    let correctCount = 0;
    let partialCount = 0;
    let incorrectCount = 0;

    for (const q of exam.questions) {
      const fb = attempt.gradingFeedback?.[q.id];
      const earned = fb?.score ?? 0;
      const maxPts = fb?.maxScore ?? q.points ?? 1;
      if (earned >= maxPts) {
        correctCount += 1;
      } else if (earned > 0) {
        partialCount += 1;
      } else {
        incorrectCount += 1;
      }
    }

    const segments = [
      { name: "Correct", value: correctCount, color: "#10b981" },
      { name: "Partial Credit", value: partialCount, color: "#f59e0b" },
      { name: "Incorrect", value: incorrectCount, color: "#ef4444" },
    ].filter((s) => s.value > 0);

    return segments.length > 0
      ? segments
      : [{ name: "No Questions", value: 1, color: "#64748b" }];
  }, [exam.questions, attempt.gradingFeedback]);

  const topicChartData = useMemo(
    () =>
      topicStats.map((t) => ({
        name: truncateLabel(t.topic, 18),
        fullTopic: t.topic,
        accuracy: t.accuracyPercent,
        earned: t.earnedPoints,
        max: t.maxPoints,
        questions: t.questionCount,
      })),
    [topicStats]
  );

  const difficultyChartData = useMemo(
    () =>
      difficultyStats.map((d) => ({
        name: d.label,
        accuracy: d.accuracyPercent,
        correct: d.correctCount,
        total: d.questionCount,
        earned: d.earnedPoints,
        max: d.maxPoints,
      })),
    [difficultyStats]
  );

  const progressData = useMemo(() => {
    const completed = folderAttempts
      .filter((a) => a.status === "completed" && a.score !== null && a.maxScore > 0)
      .sort((a, b) => (a.completedAt ?? a.startedAt) - (b.completedAt ?? b.startedAt));

    return completed.map((a, idx) => {
      const pct = Math.round(((a.score ?? 0) / Math.max(1, a.maxScore)) * 100);
      const dateLabel = new Date(a.completedAt ?? a.startedAt).toLocaleDateString(
        undefined,
        { month: "short", day: "numeric" }
      );
      return {
        label: `#${idx + 1} (${dateLabel})`,
        examTitle: examTitlesById[a.examId] ?? "Practice Exam",
        percentage: pct,
        score: a.score ?? 0,
        maxScore: a.maxScore,
        isCurrent: a.id === attempt.id,
      };
    });
  }, [folderAttempts, examTitlesById, attempt.id]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* 1. Score Donut */}
      <GlassCard variant="default" className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Score Distribution
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Breakdown by full, partial, and missed questions
            </p>
          </div>
          <span className="font-mono text-sm font-semibold text-[var(--text-secondary)]">
            {score} / {maxScore} pts
          </span>
        </div>

        <div className="relative h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={donutData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={62}
                outerRadius={90}
                paddingAngle={3}
                stroke="none"
              >
                {donutData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value, name) => [`${value} question(s)`, String(name)]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
              {overallPct}%
            </span>
            <span className="text-xs text-[var(--text-muted)]">Overall</span>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-[var(--text-secondary)]">
          {donutData.map((item) => (
            <div key={item.name} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>
                {item.name}: <strong className="font-mono">{item.value}</strong>
              </span>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* 2. Topic Accuracy Bar */}
      <GlassCard variant="default" className="p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Accuracy by Topic
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Percentage of points earned per topic
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topicChartData}
              margin={{ top: 8, right: 12, left: -16, bottom: 24 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.2)"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval={0}
                angle={-15}
                textAnchor="end"
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [`${value}%`, "Accuracy"]}
                labelFormatter={(_, payload) => {
                  const item = payload?.[0]?.payload as
                    | (typeof topicChartData)[number]
                    | undefined;
                  return item
                    ? `${item.fullTopic} (${item.earned}/${item.max} pts)`
                    : "";
                }}
              />
              <Bar dataKey="accuracy" radius={[8, 8, 0, 0]} maxBarSize={44}>
                {topicChartData.map((entry) => (
                  <Cell
                    key={entry.fullTopic}
                    fill={getAccuracyColor(entry.accuracy)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      {/* 3. Difficulty Breakdown */}
      <GlassCard variant="default" className="p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Difficulty Breakdown
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Performance across Easy, Medium, and Hard questions
          </p>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={difficultyChartData}
              margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.2)"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [`${value}%`, "Accuracy"]}
                labelFormatter={(_, payload) => {
                  const item = payload?.[0]?.payload as
                    | (typeof difficultyChartData)[number]
                    | undefined;
                  return item
                    ? `${item.name}: ${item.correct}/${item.total} full credit (${item.earned}/${item.max} pts)`
                    : "";
                }}
              />
              <Bar dataKey="accuracy" radius={[8, 8, 0, 0]} maxBarSize={56}>
                {difficultyChartData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={getAccuracyColor(entry.accuracy)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      {/* 4. Folder Progress Line */}
      <GlassCard variant="default" className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Folder Progress Over Time
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Score trend across completed exams in this subject
            </p>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {progressData.length} attempt{progressData.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={progressData}
              margin={{ top: 8, right: 16, left: -16, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.2)"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [`${value}%`, "Score"]}
                labelFormatter={(_, payload) => {
                  const item = payload?.[0]?.payload as
                    | (typeof progressData)[number]
                    | undefined;
                  return item
                    ? `${item.examTitle} (${item.score}/${item.maxScore} pts)`
                    : "";
                }}
              />
              <Line
                type="monotone"
                dataKey="percentage"
                stroke="#3b82f6"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#3b82f6", strokeWidth: 2, stroke: "#ffffff" }}
                activeDot={{ r: 6, fill: "#2563eb" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>
    </div>
  );
}
