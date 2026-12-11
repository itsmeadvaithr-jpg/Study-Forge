"use client";

import React, { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Modal, GlassButton, toast } from "@/components/ui";
import type { Folder, FolderColorKey, FolderIconKey } from "@/lib/db";
import {
  FOLDER_COLORS,
  FOLDER_ICONS,
  getFolderColorConfig,
} from "@/lib/folder-theme";
import { FolderIcon } from "./FolderIcon";
import { isDescendantOrSelf } from "@/lib/folder-tree";
import { useLibraryStore } from "@/lib/store/useLibraryStore";
import { cn } from "@/lib/utils";

export interface FolderModalProps {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  folder?: Folder | null;
  defaultParentId?: string | null;
}

export function FolderModal({
  open,
  onClose,
  mode,
  folder,
  defaultParentId = null,
}: FolderModalProps) {
  const formKey = `${mode}-${folder?.id ?? "new"}-${defaultParentId ?? "root"}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === "create" ? "New Subject Folder" : "Customize Folder"}
      description={
        mode === "create"
          ? "Organize lecture slides, textbooks, and exams by subject."
          : "Update the folder name, location, color accent, or icon."
      }
    >
      {open && (
        <FolderModalForm
          key={formKey}
          onClose={onClose}
          mode={mode}
          folder={folder}
          defaultParentId={defaultParentId}
        />
      )}
    </Modal>
  );
}

function FolderModalForm({
  onClose,
  mode,
  folder,
  defaultParentId,
}: Omit<FolderModalProps, "open">) {
  const { folders, createFolder, updateFolder } = useLibraryStore();

  const [name, setName] = useState(
    mode === "edit" && folder ? folder.name : ""
  );
  const [parentId, setParentId] = useState<string | null>(
    mode === "edit" && folder ? folder.parentId : defaultParentId ?? null
  );
  const [color, setColor] = useState<FolderColorKey>(
    mode === "edit" && folder ? folder.color : "blue"
  );
  const [icon, setIcon] = useState<FolderIconKey>(
    mode === "edit" && folder ? folder.icon : "folder"
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validParentOptions = useMemo(() => {
    if (mode === "create" || !folder) return folders;
    return folders.filter((f) => !isDescendantOrSelf(folders, f.id, folder.id));
  }, [folders, mode, folder]);

  const selectedColor = getFolderColorConfig(color);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Please enter a folder name.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (mode === "create") {
        const created = await createFolder({
          name: trimmed,
          parentId,
          color,
          icon,
        });
        toast({
          title: "Folder created",
          description: `"${created.name}" has been added to your library.`,
          variant: "success",
        });
      } else if (folder) {
        const updated = await updateFolder(folder.id, {
          name: trimmed,
          parentId,
          color,
          icon,
        });
        toast({
          title: "Folder updated",
          description: `"${updated.name}" changes saved.`,
          variant: "success",
        });
      }
      onClose();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save folder.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Live Preview */}
      <div className="glass-surface glass-surface-subtle flex items-center gap-3.5 rounded-[16px] p-3.5">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] transition-colors"
          style={{
            backgroundColor: selectedColor.softBg,
            color: selectedColor.text,
            boxShadow: `inset 0 0 0 1px ${selectedColor.ring}`,
          }}
        >
          <FolderIcon icon={icon} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            {name.trim() || "Untitled Subject"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {parentId
              ? `Inside ${folders.find((f) => f.id === parentId)?.name ?? "Folder"}`
              : "Library Root"}
          </p>
        </div>
      </div>

      {/* Name Input */}
      <div className="space-y-1.5">
        <label
          htmlFor="folder-name-input"
          className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
        >
          Folder Name
        </label>
        <input
          id="folder-name-input"
          type="text"
          autoFocus
          maxLength={80}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          placeholder="e.g., Organic Chemistry"
          className="focus-ring glass-surface glass-surface-subtle w-full rounded-[12px] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        {error && (
          <p className="text-xs font-medium text-[var(--status-danger)]" role="alert">
            {error}
          </p>
        )}
      </div>

      {/* Parent Folder */}
      <div className="space-y-1.5">
        <label
          htmlFor="folder-parent-select"
          className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
        >
          Parent Location
        </label>
        <select
          id="folder-parent-select"
          value={parentId ?? ""}
          onChange={(e) =>
            setParentId(e.target.value === "" ? null : e.target.value)
          }
          className="focus-ring glass-surface glass-surface-subtle w-full rounded-[12px] px-3.5 py-2.5 text-sm text-[var(--text-primary)] bg-transparent"
        >
          <option value="" className="bg-[var(--bg-canvas)] text-[var(--text-primary)]">
            Library Root (Top Level)
          </option>
          {validParentOptions.map((opt) => (
            <option
              key={opt.id}
              value={opt.id}
              className="bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            >
              {opt.name}
            </option>
          ))}
        </select>
      </div>

      {/* Color Swatches */}
      <div className="space-y-2">
        <span className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Color Accent
        </span>
        <div
          className="flex flex-wrap gap-2.5"
          role="radiogroup"
          aria-label="Folder color accent"
        >
          {FOLDER_COLORS.map((c) => {
            const active = color === c.key;
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={c.label}
                onClick={() => setColor(c.key)}
                className={cn(
                  "focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-transform cursor-pointer",
                  active ? "scale-110" : "hover:scale-105 opacity-85 hover:opacity-100"
                )}
                style={{
                  backgroundColor: c.hex,
                  boxShadow: active
                    ? `0 0 0 2px var(--bg-canvas), 0 0 0 4px ${c.hex}`
                    : undefined,
                }}
              >
                {active && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Icon Picker */}
      <div className="space-y-2">
        <span className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Subject Icon
        </span>
        <div
          className="grid grid-cols-6 gap-2"
          role="radiogroup"
          aria-label="Folder icon"
        >
          {FOLDER_ICONS.map((item) => {
            const active = icon === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={item.label}
                title={item.label}
                onClick={() => setIcon(item.key)}
                className={cn(
                  "focus-ring flex h-10 items-center justify-center rounded-[12px] border transition-all cursor-pointer",
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "border-transparent glass-surface-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <FolderIcon icon={item.key} className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2.5 pt-2">
        <GlassButton variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </GlassButton>
        <GlassButton
          type="submit"
          variant="primary"
          size="sm"
          loading={submitting}
        >
          {mode === "create" ? "Create Folder" : "Save Changes"}
        </GlassButton>
      </div>
    </form>
  );
}
