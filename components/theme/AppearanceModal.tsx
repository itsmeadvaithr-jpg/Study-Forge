"use client";

import React, { useRef, useState } from "react";
import { Check, ImagePlus, Palette, Trash2, Upload } from "lucide-react";
import { GlassButton, Modal, SegmentedControl, Toggle, toast } from "@/components/ui";
import {
  CUSTOM_BACKGROUND_ID,
  DARK_BACKGROUND_PRESETS,
  LIGHT_BACKGROUND_PRESETS,
} from "@/lib/appearance/presets";
import { cn } from "@/lib/utils";
import { type Theme, useTheme } from "./ThemeProvider";

export interface AppearanceModalProps {
  open: boolean;
  onClose: () => void;
}

export function AppearanceModal({ open, onClose }: AppearanceModalProps) {
  const {
    theme,
    setTheme,
    lightBg,
    darkBg,
    setBackgroundPreset,
    customBgUrls,
    customBgNames,
    uploadCustomBackground,
    clearCustomBackground,
    reduceGraphics,
    setReduceGraphics,
  } = useTheme();

  const [editingTheme, setEditingTheme] = useState<Theme>(theme);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const presets =
    editingTheme === "dark" ? DARK_BACKGROUND_PRESETS : LIGHT_BACKGROUND_PRESETS;
  const selectedBgId = editingTheme === "dark" ? darkBg : lightBg;
  const customUrl = customBgUrls[editingTheme];
  const customName = customBgNames[editingTheme];

  const handleThemeTabChange = (next: Theme) => {
    setEditingTheme(next);
    setTheme(next);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      await uploadCustomBackground(editingTheme, file);
      toast({
        title: "Custom background applied",
        description: `Set "${file.name}" as your ${editingTheme} theme background.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Could not set background",
        description:
          err instanceof Error
            ? err.message
            : "Please choose a valid image or .gif file under 25 MB.",
        variant: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveCustom = async () => {
    await clearCustomBackground(editingTheme);
    toast({
      title: "Custom background removed",
      description: `Restored preset background for ${editingTheme} mode.`,
      variant: "info",
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Appearance & Performance"
      description="Customize backgrounds for light and dark themes or reduce graphics for low-end devices."
      className="max-w-xl"
    >
      <div className="space-y-6">
        {/* Theme Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Editing Theme
          </span>
          <SegmentedControl
            ariaLabel="Choose theme to customize"
            value={editingTheme}
            onChange={handleThemeTabChange}
            options={[
              { value: "light", label: "Light Theme" },
              { value: "dark", label: "Dark Theme" },
            ]}
          />
        </div>

        {/* 5 Presets Grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {editingTheme === "dark" ? "Dark" : "Light"} Background Presets
            </h3>
            <span className="text-xs text-[var(--text-muted)]">5 presets</span>
          </div>

          <div
            role="radiogroup"
            aria-label={`${editingTheme} background presets`}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {presets.map((preset) => {
              const isSelected = selectedBgId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setBackgroundPreset(editingTheme, preset.id)}
                  className={cn(
                    "focus-ring flex items-center gap-3 rounded-[14px] p-3 text-left transition-all cursor-pointer border",
                    isSelected
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                      : "border-[var(--glass-border-end)] glass-surface-subtle hover:border-[var(--accent-primary)]/50"
                  )}
                >
                  {/* Color Swatch */}
                  <div
                    aria-hidden="true"
                    className="relative h-10 w-10 shrink-0 overflow-hidden rounded-[10px] border border-white/20 shadow-inner"
                    style={{ background: preset.staticGradient }}
                  >
                    <div className="absolute bottom-1 right-1 flex -space-x-1">
                      {preset.swatches.slice(1).map((color, i) => (
                        <span
                          key={i}
                          className="h-2.5 w-2.5 rounded-full border border-white/40"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {preset.name}
                    </p>
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {preset.description}
                    </p>
                  </div>

                  {isSelected && (
                    <Check
                      className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Upload (Image / GIF) */}
        <div className="space-y-2.5 rounded-[16px] border border-[var(--glass-border-end)] glass-surface-subtle p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImagePlus
                className="h-4 w-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Upload Your Background
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Supports any image or animated .gif for {editingTheme} mode
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.gif"
              onChange={handleFileChange}
              aria-label={`Upload custom background image or GIF for ${editingTheme} theme`}
              className="sr-only"
            />

            <GlassButton
              variant="secondary"
              size="sm"
              loading={uploading}
              leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {customUrl ? "Replace Image" : "Upload Image / GIF"}
            </GlassButton>
          </div>

          {customUrl && (
            <div className="mt-2 flex items-center justify-between gap-3 rounded-[12px] border border-[var(--glass-border-end)] bg-[var(--glass-bg)] p-2.5">
              <button
                type="button"
                onClick={() =>
                  setBackgroundPreset(editingTheme, CUSTOM_BACKGROUND_ID)
                }
                className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-[8px] text-left cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={customUrl}
                  alt="Custom background preview"
                  className="h-10 w-14 shrink-0 rounded-[8px] object-cover border border-white/20"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {customName || "Custom Background"}
                  </p>
                  <p className="text-[11px] text-[var(--accent-primary)]">
                    {selectedBgId === CUSTOM_BACKGROUND_ID
                      ? "Active on this theme"
                      : "Click to activate"}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleRemoveCustom()}
                aria-label="Remove custom background"
                title="Remove custom background"
                className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[var(--text-muted)] hover:bg-[var(--status-danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Reduce Animations & Custom Graphics Toggle */}
        <div className="rounded-[16px] border border-[var(--glass-border-end)] glass-surface-subtle p-4">
          <Toggle
            checked={reduceGraphics}
            onChange={setReduceGraphics}
            label="Reduce animations & custom graphics"
            description="Disables backdrop blur, drifting mesh graphics, and motion for smoother performance on mobile or low-end devices."
          />
        </div>

        <div className="flex justify-end">
          <GlassButton variant="primary" size="sm" onClick={onClose}>
            Done
          </GlassButton>
        </div>
      </div>
    </Modal>
  );
}

export function AppearanceButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Customize appearance, backgrounds, and performance"
        title="Appearance & Performance"
        className="glass-surface focus-ring relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer"
      >
        <Palette className="h-4 w-4" aria-hidden="true" />
      </button>

      <AppearanceModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
