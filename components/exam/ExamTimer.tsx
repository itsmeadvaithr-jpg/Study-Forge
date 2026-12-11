"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ExamTimerProps {
  timerMinutes: number | null;
  startedAt: number;
  onExpire: () => void;
  disabled?: boolean;
  className?: string;
}

export function formatDurationMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatElapsedMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function ExamTimer({
  timerMinutes,
  startedAt,
  onExpire,
  disabled = false,
  className,
}: ExamTimerProps) {
  const [now, setNow] = useState<number>(() => Date.now());
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (disabled) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [disabled, startedAt]);

  const isTimed = timerMinutes !== null && timerMinutes > 0;
  const totalMs = isTimed ? timerMinutes * 60 * 1000 : 0;
  const remainingMs = isTimed ? Math.max(0, startedAt + totalMs - now) : 0;

  useEffect(() => {
    if (!isTimed || disabled) return;
    if (remainingMs <= 0 && !expiredRef.current) {
      expiredRef.current = true;
      onExpireRef.current();
    }
  }, [isTimed, disabled, remainingMs]);

  if (!isTimed) {
    const elapsedMs = Math.max(0, now - startedAt);
    return (
      <div
        className={cn(
          "glass-surface-subtle inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm",
          className
        )}
        aria-label={`Elapsed time ${formatElapsedMs(elapsedMs)}`}
      >
        <Clock className="h-4 w-4 text-[var(--text-muted)]" />
        <span className="font-mono font-medium tabular-nums text-[var(--text-primary)]">
          {formatElapsedMs(elapsedMs)}
        </span>
        <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
          Elapsed
        </span>
      </div>
    );
  }

  const ratio = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0;
  const urgency: "normal" | "warning" | "danger" =
    ratio <= 0.05 ? "danger" : ratio <= 0.2 ? "warning" : "normal";

  const size = 40;
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  const ringColor =
    urgency === "danger"
      ? "var(--status-danger)"
      : urgency === "warning"
        ? "var(--status-warning)"
        : "var(--accent-primary)";

  const pillBorder =
    urgency === "danger"
      ? "border-[var(--status-danger)]/45 bg-[var(--status-danger-soft)]"
      : urgency === "warning"
        ? "border-[var(--status-warning)]/45 bg-[var(--status-warning-soft)]"
        : "";

  const textColor =
    urgency === "danger"
      ? "text-[var(--status-danger)]"
      : urgency === "warning"
        ? "text-[var(--status-warning)]"
        : "text-[var(--text-primary)]";

  return (
    <div
      className={cn(
        "glass-surface-subtle inline-flex items-center gap-2.5 rounded-full border border-transparent py-1 pl-1.5 pr-3.5 transition-colors",
        pillBorder,
        urgency === "danger" && !disabled && "animate-pulse",
        className
      )}
      role="timer"
      aria-live="off"
      aria-label={`Time remaining ${formatDurationMs(remainingMs)}`}
    >
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-400/25 dark:text-slate-500/25"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset,stroke] duration-200 ease-linear"
          />
        </svg>
        <Clock
          className={cn("absolute h-3.5 w-3.5", textColor)}
          aria-hidden="true"
        />
      </div>
      <div className="flex flex-col leading-tight">
        <span className={cn("font-mono text-sm font-semibold tabular-nums", textColor)}>
          {formatDurationMs(remainingMs)}
        </span>
        <span className="text-[11px] text-[var(--text-muted)]">
          {urgency === "danger"
            ? "Almost up"
            : urgency === "warning"
              ? "Low time"
              : "Remaining"}
        </span>
      </div>
    </div>
  );
}
