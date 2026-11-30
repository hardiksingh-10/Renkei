/**
 * Status bar component that displays editor information.
 * Features:
 * - Current language display
 * - Cursor position tracking
 * - Selection feedback
 *
 * By Kunal Das
 */

import type { Monaco } from "@monaco-editor/react";
import { Languages } from "lucide-react";
import type * as monaco from "monaco-editor";
import { memo } from "react";

import { cn } from "@/lib/utils";

import { LanguageSelection } from "./components/language-select";

interface StatusBarCursorPosition {
  readonly column: number;
  readonly line: number;
  readonly selected?: number;
}

interface StatusBarProps {
  className?: string;
  readonly cursorPosition: StatusBarCursorPosition;
  editor: monaco.editor.IStandaloneCodeEditor | null;
  monaco: Monaco | null;
}

const MemoizedLanguageLabel = memo(function MemoizedLanguagesIcon() {
  return (
    <span className="flex items-center gap-x-1">
      <Languages aria-hidden="true" className="size-4" />
      <span className="sr-only">Current language:</span>
      Language:
    </span>
  );
});

function formatCursorPosition({
  line,
  column,
  selected,
}: StatusBarCursorPosition): string {
  const basePosition = `Ln ${line}, Col ${column}`;
  return selected ? `${basePosition} (${selected} selected)` : basePosition;
}

const StatusBar = memo(function StatusBar({
  monaco,
  editor,
  cursorPosition,
  className,
}: StatusBarProps) {
  if (!(monaco && editor)) {
    return null;
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: status bar is both a section and live status region
    <section
      aria-label="Editor status bar"
      className={cn(
        "fixed inset-x-0 bottom-0 h-6 animate-fade-in bg-[#0B0D12] border-t border-[#D4AF37]/30 py-0.5 z-40 select-none",
        className,
      )}
      role="status"
    >
      <div
        className={
          "flex items-center justify-between gap-x-2 px-3 text-[#D4AF37] text-xs font-mono"
        }
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[#F0CE68] font-['Cinzel',serif] tracking-wider">
            ✦ OLYMPIAN SANCTUM ENGINE
          </span>
        </div>
        <div className="flex items-center gap-x-3">
          <div className="flex items-center">
            <MemoizedLanguageLabel />
            <LanguageSelection
              className="hover:bg-[#D4AF37]/15 text-[#F0CE68]"
              editor={editor}
              monaco={monaco}
            />
          </div>
          <div
            aria-atomic="true"
            aria-live="polite"
            className="flex items-center text-[#F4EFE6]/80 text-[11px]"
          >
            {formatCursorPosition(cursorPosition)}
          </div>
        </div>
      </div>
    </section>
  );
});

StatusBar.displayName = "StatusBar";

export { StatusBar, type StatusBarCursorPosition };
