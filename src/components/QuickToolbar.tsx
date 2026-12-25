import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { ToolbarShortcut } from '../types/ide';

interface QuickToolbarProps {
  shortcuts: ToolbarShortcut[];
  activeSurface: 'editor' | 'terminal';
  ctrlActive: boolean;
  altActive: boolean;
  keyboardOffsetPx: number;
  onPressShortcut: (shortcut: ToolbarShortcut) => void;
  onOpenCustomizer: () => void;
}

export const QuickToolbar: React.FC<QuickToolbarProps> = ({
  shortcuts,
  activeSurface,
  ctrlActive,
  altActive,
  keyboardOffsetPx,
  onPressShortcut,
  onOpenCustomizer,
}) => {
  return (
    <div
      role="toolbar"
      aria-label={`Quick command and symbol bar targeting ${activeSurface}`}
      style={keyboardOffsetPx > 0 ? { marginBottom: `${keyboardOffsetPx}px` } : undefined}
      className="flex items-center gap-1 px-2 py-1.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black vercel-gloss shrink-0"
    >
      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {shortcuts.map((shortcut) => {
          const isModifierActive =
            (shortcut.type === 'ctrl' && ctrlActive) ||
            (shortcut.type === 'alt' && altActive);
          const isPrimaryAction = shortcut.type === 'ai_complete';
          const isSpecialKey =
            shortcut.type === 'tab' ||
            shortcut.type === 'esc' ||
            shortcut.type === 'ctrl' ||
            shortcut.type === 'alt';

          return (
            <button
              key={shortcut.id}
              type="button"
              onMouseDown={(e) => {
                // Keep soft keyboard open and focus on editor/terminal when tapping keys
                e.preventDefault();
              }}
              onClick={() => onPressShortcut(shortcut)}
              aria-pressed={shortcut.type === 'ctrl' || shortcut.type === 'alt' ? isModifierActive : undefined}
              aria-label={`Shortcut ${shortcut.label}`}
              className={`min-w-[44px] min-h-[42px] px-2.5 rounded-none border font-mono-code text-xs font-medium transition-colors active:opacity-75 whitespace-nowrap shrink-0 flex items-center justify-center ${
                isModifierActive || isPrimaryAction
                  ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                  : isSpecialKey
                    ? 'bg-neutral-100 dark:bg-[#0D0D0D] text-neutral-900 dark:text-neutral-100 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-900'
                    : 'bg-white dark:bg-[#060606] text-neutral-900 dark:text-neutral-200 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              {shortcut.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenCustomizer}
        aria-label="Customize quick toolbar shortcuts"
        className="min-w-[44px] min-h-[42px] px-3 rounded-none bg-white dark:bg-[#080808] border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Customize</span>
      </button>
    </div>
  );
};
