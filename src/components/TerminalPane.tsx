import React, { useEffect, useRef, useState } from 'react';
import { Copy, Play, Sparkles, Trash2 } from 'lucide-react';
import type { TerminalLine } from '../types/ide';

interface TerminalPaneProps {
  lines: TerminalLine[];
  cwd: string;
  inputValue: string;
  fontSize: number;
  aiBusy: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onChangeInput: (val: string) => void;
  onSubmitCommand: (cmd: string) => void;
  onTabComplete: () => void;
  onHistoryNav: (dir: -1 | 1) => void;
  onClearTerminal: () => void;
  onFocusSurface: () => void;
  onAskAiCli: (prompt: string) => void;
  onUpdateClipboardBuffer: (text: string) => void;
}

export const TerminalPane: React.FC<TerminalPaneProps> = ({
  lines,
  cwd,
  inputValue,
  fontSize,
  aiBusy,
  inputRef,
  onChangeInput,
  onSubmitCommand,
  onTabComplete,
  onHistoryNav,
  onClearTerminal,
  onFocusSurface,
  onAskAiCli,
  onUpdateClipboardBuffer,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [caretPos, setCaretPos] = useState(0);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines, inputValue, isFocused]);

  useEffect(() => {
    const el = inputRef.current;
    if (el && typeof el.selectionStart === 'number') {
      setCaretPos(Math.min(el.selectionStart, inputValue.length));
    } else {
      setCaretPos(inputValue.length);
    }
  }, [inputValue, inputRef]);

  const focusVirtualKeyboard = () => {
    const selectedText = window.getSelection()?.toString();
    if (selectedText && selectedText.length > 0) return;
    inputRef.current?.focus();
    onFocusSurface();
  };

  const handleCopyOutput = async (id: string, text: string) => {
    onUpdateClipboardBuffer(text);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // internal buffer updated
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const syncCaret = (el: HTMLInputElement) => {
    setCaretPos(el.selectionStart ?? el.value.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      onTabComplete();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onHistoryNav(-1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onHistoryNav(1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onChangeInput('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;
    onSubmitCommand(inputValue);
    setCaretPos(0);
  };

  const promptLabel = cwd ? `opeclax-sandbox/${cwd}` : 'opeclax-sandbox';
  const beforeCaret = inputValue.slice(0, caretPos);
  const atCaret = inputValue.slice(caretPos, caretPos + 1);
  const afterCaret = inputValue.slice(caretPos + 1);

  return (
    <div
      className="flex-1 min-h-0 flex flex-col bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 relative cursor-text"
      onClick={focusVirtualKeyboard}
    >
      {/* Terminal Toolbar Header */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-2 px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#070707] vercel-gloss cursor-default"
      >
        <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 min-w-0">
          <span className="font-medium text-neutral-950 dark:text-neutral-100 whitespace-nowrap">
            Terminal
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-code truncate">{promptLabel}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onAskAiCli(inputValue.trim() || 'Suggest useful commands for this workspace')
            }
            disabled={aiBusy}
            aria-label="Ask AI CLI assistant"
            className="px-2.5 py-1.5 min-h-[36px] rounded-none border bg-white dark:bg-[#0C0C0C] border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-60 flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiBusy ? 'Asking...' : 'Ask AI'}</span>
          </button>

          <button
            type="button"
            onClick={onClearTerminal}
            aria-label="Clear terminal"
            className="min-w-[36px] min-h-[36px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Black Terminal Screen + Direct Inline Prompt */}
      <div
        ref={scrollRef}
        style={{ fontSize: `${Math.max(12, fontSize - 1)}px`, lineHeight: '1.6' }}
        className="flex-1 min-h-0 overflow-y-auto p-4 font-mono-code space-y-2 select-text"
      >
        {lines.map((line) => (
          <div key={line.id} className="group flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">
              {line.kind === 'input' && (
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 font-semibold mr-2">
                    {line.promptPath ?? 'opeclax-sandbox'} $
                  </span>
                  <span className="text-neutral-950 dark:text-white">{line.text}</span>
                </div>
              )}
              {line.kind === 'output' && (
                <div className="text-neutral-800 dark:text-neutral-200">{line.text}</div>
              )}
              {line.kind === 'info' && (
                <div className="text-neutral-500 dark:text-neutral-400">{line.text}</div>
              )}
              {line.kind === 'error' && (
                <div className="text-rose-700 dark:text-rose-400">{line.text}</div>
              )}
              {line.kind === 'ai' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="my-1 p-3 rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#090909] space-y-2 cursor-default"
                >
                  <div className="text-neutral-800 dark:text-neutral-200 font-sans text-xs">
                    {line.text}
                  </div>
                  {line.suggestedCommand && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-none bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                      <code className="text-xs text-neutral-950 dark:text-white truncate">
                        {line.suggestedCommand}
                      </code>
                      <button
                        type="button"
                        onClick={() => onSubmitCommand(line.suggestedCommand!)}
                        className="px-3 py-1.5 text-xs font-sans font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        <span>Run</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {line.kind !== 'ai' && line.text && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopyOutput(line.id, line.text);
                }}
                aria-label="Copy terminal line"
                className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 p-1 rounded-none text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 shrink-0"
              >
                {copiedId === line.id ? (
                  <span className="text-[10px] font-sans text-neutral-900 dark:text-white">
                    Copied
                  </span>
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        ))}

        {/* Live Inline Shell Prompt Line (Tap anywhere on screen to open virtual keyboard) */}
        <form onSubmit={handleSubmit} className="relative pt-1">
          <div className="flex items-baseline flex-wrap whitespace-pre-wrap break-all">
            <span className="text-neutral-500 dark:text-neutral-400 font-semibold mr-2 select-none">
              {promptLabel} $
            </span>
            <span className="text-neutral-950 dark:text-white">{beforeCaret}</span>
            <span
              aria-hidden="true"
              className={`inline-block min-w-[0.55em] min-h-[1.15em] align-middle -mb-[2px] ${
                isFocused
                  ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                  : 'border border-neutral-400 dark:border-neutral-600 text-neutral-950 dark:text-white'
              }`}
            >
              {atCaret || '\u00A0'}
            </span>
            {afterCaret && <span className="text-neutral-950 dark:text-white">{afterCaret}</span>}
            {!inputValue && !isFocused && (
              <span className="ml-2 text-neutral-400 dark:text-neutral-600 text-xs select-none">
                Tap screen to type...
              </span>
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => {
              onChangeInput(e.target.value);
              syncCaret(e.currentTarget);
            }}
            onSelect={(e) => syncCaret(e.currentTarget)}
            onKeyUp={(e) => syncCaret(e.currentTarget)}
            onFocus={() => {
              setIsFocused(true);
              onFocusSurface();
            }}
            onBlur={() => setIsFocused(false)}
            onKeyDown={handleKeyDown}
            enterKeyHint="send"
            aria-label="Terminal command input"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="absolute inset-0 w-full h-8 opacity-0 text-[16px] bg-transparent caret-transparent outline-none"
          />
        </form>
      </div>
    </div>
  );
};
