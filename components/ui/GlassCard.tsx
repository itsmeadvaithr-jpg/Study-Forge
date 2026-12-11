"use client";

import React, { useRef, useState } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends HTMLMotionProps<"div"> {
  variant?: "default" | "elevated" | "subtle";
  /** Adds pointer-reactive radial highlight on hover */
  interactive?: boolean;
  /** Adds subtle SVG liquid refraction edge on supported browsers */
  liquidEdge?: boolean;
  children: React.ReactNode;
}

export function GlassCard({
  variant = "default",
  interactive = true,
  liquidEdge = false,
  className,
  children,
  onMouseMove,
  onMouseLeave,
  ...props
}: GlassCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive && cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      setPointer({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      });
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive) {
      setPointer((prev) => ({ ...prev, active: false }));
    }
    onMouseLeave?.(e);
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        "glass-surface rounded-[22px] transition-shadow duration-300",
        variant === "elevated" && "glass-surface-elevated",
        variant === "subtle" && "glass-surface-subtle",
        liquidEdge && "liquid-refract-edge",
        interactive && "overflow-hidden",
        className
      )}
      {...props}
    >
      {interactive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: pointer.active ? 1 : 0,
            background: `radial-gradient(380px circle at ${pointer.x}px ${pointer.y}px, var(--glass-spotlight), transparent 65%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}
