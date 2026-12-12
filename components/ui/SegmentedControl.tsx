"use client";

import React, { useId } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const layoutGroupId = useId();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (disabled) return;
    const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
    const isPrev = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!isNext && !isPrev) return;

    e.preventDefault();
    const dir = isNext ? 1 : -1;
    for (let step = 1; step <= options.length; step++) {
      const candidateIdx = (index + dir * step + options.length) % options.length;
      const candidate = options[candidateIdx];
      if (!candidate.disabled) {
        onChange(candidate.value);
        const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
        buttons?.[candidateIdx]?.focus();
        break;
      }
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "glass-surface-subtle glass-surface inline-flex flex-wrap items-center gap-1 rounded-[16px] p-1",
        disabled && "opacity-60 pointer-events-none",
        className
      )}
    >
      {options.map((option, index) => {
        const isSelected = option.value === value;
        const isDisabled = disabled || option.disabled;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            disabled={isDisabled}
            onClick={() => !isDisabled && onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              "focus-ring relative rounded-[12px] px-3.5 py-2 text-sm font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed",
              isSelected
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            )}
          >
            {isSelected && (
              <motion.span
                layoutId={`segmented-pill-${layoutGroupId}`}
                transition={{ type: "spring", stiffness: 450, damping: 34 }}
                className="glass-surface-elevated glass-surface absolute inset-0 rounded-[12px]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
