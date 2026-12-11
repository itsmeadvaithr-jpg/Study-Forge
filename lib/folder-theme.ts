import {
  Atom,
  BookOpen,
  Calculator,
  Code2,
  Cpu,
  FlaskConical,
  Folder,
  Globe,
  GraduationCap,
  Microscope,
  Palette,
  Scale,
  type LucideIcon,
} from "lucide-react";
import type { FolderColorKey, FolderIconKey } from "@/lib/db/types";

export interface FolderColorConfig {
  key: FolderColorKey;
  label: string;
  hex: string;
  softBg: string;
  text: string;
  ring: string;
}

export const FOLDER_COLORS: FolderColorConfig[] = [
  {
    key: "blue",
    label: "Cobalt",
    hex: "#3b82f6",
    softBg: "rgba(59, 130, 246, 0.14)",
    text: "#2563eb",
    ring: "rgba(59, 130, 246, 0.45)",
  },
  {
    key: "purple",
    label: "Violet",
    hex: "#8b5cf6",
    softBg: "rgba(139, 92, 246, 0.14)",
    text: "#7c3aed",
    ring: "rgba(139, 92, 246, 0.45)",
  },
  {
    key: "emerald",
    label: "Emerald",
    hex: "#10b981",
    softBg: "rgba(16, 185, 129, 0.14)",
    text: "#059669",
    ring: "rgba(16, 185, 129, 0.45)",
  },
  {
    key: "amber",
    label: "Amber",
    hex: "#f59e0b",
    softBg: "rgba(245, 158, 11, 0.14)",
    text: "#d97706",
    ring: "rgba(245, 158, 11, 0.45)",
  },
  {
    key: "rose",
    label: "Rose",
    hex: "#f43f5e",
    softBg: "rgba(244, 63, 94, 0.14)",
    text: "#e11d48",
    ring: "rgba(244, 63, 94, 0.45)",
  },
  {
    key: "cyan",
    label: "Cyan",
    hex: "#06b6d4",
    softBg: "rgba(6, 182, 212, 0.14)",
    text: "#0891b2",
    ring: "rgba(6, 182, 212, 0.45)",
  },
  {
    key: "indigo",
    label: "Indigo",
    hex: "#6366f1",
    softBg: "rgba(99, 102, 241, 0.14)",
    text: "#4f46e5",
    ring: "rgba(99, 102, 241, 0.45)",
  },
  {
    key: "slate",
    label: "Slate",
    hex: "#64748b",
    softBg: "rgba(100, 116, 139, 0.14)",
    text: "#475569",
    ring: "rgba(100, 116, 139, 0.45)",
  },
];

export interface FolderIconConfig {
  key: FolderIconKey;
  label: string;
  Icon: LucideIcon;
}

export const FOLDER_ICONS: FolderIconConfig[] = [
  { key: "folder", label: "Folder", Icon: Folder },
  { key: "book-open", label: "Literature", Icon: BookOpen },
  { key: "atom", label: "Physics", Icon: Atom },
  { key: "code", label: "Computer Science", Icon: Code2 },
  { key: "calculator", label: "Mathematics", Icon: Calculator },
  { key: "flask", label: "Chemistry", Icon: FlaskConical },
  { key: "microscope", label: "Biology", Icon: Microscope },
  { key: "cpu", label: "Engineering", Icon: Cpu },
  { key: "globe", label: "Geography", Icon: Globe },
  { key: "scale", label: "Law & Policy", Icon: Scale },
  { key: "palette", label: "Design & Arts", Icon: Palette },
  { key: "graduation-cap", label: "General Study", Icon: GraduationCap },
];

export function getFolderColorConfig(key: FolderColorKey): FolderColorConfig {
  return FOLDER_COLORS.find((c) => c.key === key) ?? FOLDER_COLORS[0];
}

export function getFolderIconComponent(key: FolderIconKey): LucideIcon {
  return FOLDER_ICONS.find((i) => i.key === key)?.Icon ?? Folder;
}
