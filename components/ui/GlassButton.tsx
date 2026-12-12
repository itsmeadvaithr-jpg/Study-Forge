"use client";

import React from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GlassButtonProps
  extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  children: React.ReactNode;
}

const variantClasses: Record<NonNullable<GlassButtonProps["variant"]>, string> = {
  primary:
    "bg-[var(--accent-primary)] text-white shadow-[0_8px_24px_-6px_var(--accent-shadow,rgba(37,99,235,0.45))] hover:bg-[var(--accent-primary-hover)] border border-white/25",
  secondary:
    "glass-surface text-[var(--text-primary)] hover:brightness-105",
  ghost:
    "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--glass-bg-subtle)] hover:text-[var(--text-primary)]",
  danger:
    "bg-[var(--status-danger)] text-white shadow-[0_8px_24px_-6px_rgba(220,38,38,0.4)] hover:brightness-110 border border-white/20",
};

const sizeClasses: Record<NonNullable<GlassButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-sm rounded-[12px] gap-1.5",
  md: "h-11 px-5 text-sm rounded-[14px] gap-2",
  lg: "h-12 px-6 text-base rounded-[16px] gap-2.5",
};

export function GlassButton({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  className,
  children,
  type = "button",
  ...props
}: GlassButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 32 }}
      className={cn(
        "focus-ring inline-flex items-center justify-center font-medium transition-colors duration-200 select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!loading && rightIcon}
    </motion.button>
  );
}
