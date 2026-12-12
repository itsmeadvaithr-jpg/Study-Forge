"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

type Listener = (toasts: ToastItem[]) => void;

let toastQueue: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener([...toastQueue]));
}

export function toast(input: Omit<ToastItem, "id">): string {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: ToastItem = {
    id,
    variant: "info",
    durationMs: 4200,
    ...input,
  };
  toastQueue = [...toastQueue, item];
  emit();

  if (item.durationMs && item.durationMs > 0) {
    setTimeout(() => {
      dismissToast(id);
    }, item.durationMs);
  }
  return id;
}

export function dismissToast(id: string) {
  toastQueue = toastQueue.filter((t) => t.id !== id);
  emit();
}

const variantIcons: Record<ToastVariant, React.ReactNode> = {
  info: <Info className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />,
  success: <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />,
  warning: <AlertTriangle className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />,
  error: <AlertCircle className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />,
};

export function ToastContainer() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-3 bottom-3 left-3 z-50 flex flex-col gap-2.5 sm:left-auto sm:right-6 sm:bottom-6 sm:w-full sm:max-w-sm"
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            role="status"
            className={cn(
              "glass-surface glass-popup pointer-events-auto flex items-start gap-3 rounded-[18px] p-4"
            )}
          >
            <div className="mt-0.5 shrink-0">
              {variantIcons[item.variant ?? "info"]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {item.title}
              </p>
              {item.description && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {item.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
              className="focus-ring rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
