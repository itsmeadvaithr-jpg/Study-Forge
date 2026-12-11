import React from "react";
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
} from "lucide-react";
import type { FolderIconKey } from "@/lib/db";

export function FolderIcon({
  icon,
  className,
  style,
}: {
  icon: FolderIconKey;
  className?: string;
  style?: React.CSSProperties;
}) {
  switch (icon) {
    case "book-open":
      return <BookOpen className={className} style={style} aria-hidden="true" />;
    case "atom":
      return <Atom className={className} style={style} aria-hidden="true" />;
    case "code":
      return <Code2 className={className} style={style} aria-hidden="true" />;
    case "calculator":
      return <Calculator className={className} style={style} aria-hidden="true" />;
    case "flask":
      return <FlaskConical className={className} style={style} aria-hidden="true" />;
    case "microscope":
      return <Microscope className={className} style={style} aria-hidden="true" />;
    case "cpu":
      return <Cpu className={className} style={style} aria-hidden="true" />;
    case "globe":
      return <Globe className={className} style={style} aria-hidden="true" />;
    case "scale":
      return <Scale className={className} style={style} aria-hidden="true" />;
    case "palette":
      return <Palette className={className} style={style} aria-hidden="true" />;
    case "graduation-cap":
      return <GraduationCap className={className} style={style} aria-hidden="true" />;
    case "folder":
    default:
      return <Folder className={className} style={style} aria-hidden="true" />;
  }
}
