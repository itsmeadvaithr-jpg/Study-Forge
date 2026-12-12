"use client";

import { AppearanceButton } from "./AppearanceModal";
import { ThemeToggle } from "./ThemeToggle";

export function HeaderControls() {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <AppearanceButton />
      <ThemeToggle />
    </div>
  );
}
