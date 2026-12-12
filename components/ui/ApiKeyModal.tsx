"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Eye, EyeOff, KeyRound } from "lucide-react";
import { Modal } from "./Modal";
import { GlassButton } from "./GlassButton";

export interface ApiKeyModalProps {
  open: boolean;
  initialValue?: string;
  onClose: () => void;
  onSave: (apiKey: string) => void;
}

export function ApiKeyModal({
  open,
  initialValue = "",
  onClose,
  onSave,
}: ApiKeyModalProps) {
  const [apiKey, setApiKey] = useState(initialValue);
  const [showKey, setShowKey] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setError("Please enter your free Google Gemini API key to continue.");
      return;
    }
    setError(null);
    onSave(trimmed);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enter Free Gemini API Key"
      description="Your key is stored locally in your browser and used only to analyze your PDFs and generate exams."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="gemini-api-key-input"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Google Gemini API Key (Free Tier)
          </label>
          <div className="relative flex items-center">
            <KeyRound
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="gemini-api-key-input"
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                if (error) setError(null);
              }}
              placeholder="AIza..."
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="glass-surface w-full rounded-[14px] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              className="absolute right-3 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {error && (
            <p className="text-xs font-medium text-[var(--status-danger)]" role="alert">
              {error}
            </p>
          )}
        </div>

        {/* Expandable guide */}
        <div className="rounded-[14px] border border-[var(--glass-border-end)] bg-[var(--glass-bg-subtle)] px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            aria-expanded={showGuide}
            className="flex w-full items-center gap-1.5 text-left text-xs font-medium text-[var(--accent-primary)] transition-opacity hover:opacity-80"
          >
            {showGuide ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>How to get a free Gemini API key</span>
          </button>

          {showGuide && (
            <div className="mt-2.5 space-y-1.5 border-t border-[var(--glass-border-end)] pt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  Open{" "}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] underline underline-offset-2"
                  >
                    aistudio.google.com/apikey
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>{" "}
                  and sign in with your Google account.
                </li>
                <li>
                  Click <strong>Create API key</strong> (free tier — no credit
                  card required).
                </li>
                <li>
                  Copy the generated key (starts with <code>AIza</code>) and
                  paste it above.
                </li>
              </ol>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <GlassButton type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </GlassButton>
          <GlassButton type="submit" variant="primary" size="sm">
            Continue
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
}
