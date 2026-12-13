import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ClipboardPaste, Copy, Play, Scissors, Sparkles, X } from 'lucide-react';
import type {
  AiCompletionResult,
  LanguageColorPalette,
  TokenKind,
  VirtualNode,
} from '../types/ide';
import { tokenizeCodeLine } from '../utils/languages';
import {
  applyTabIndent,
  insertTextAtSelection,
  selectCurrentLine,
  selectCurrentWord,
} from '../utils/editorActions';

interface CodeEditorProps {
  file: VirtualNode | undefined;
  palette: LanguageColorPalette;
  fontSize: number;
  aiSuggestion: AiCompletionResult | null;
  aiLoading: boolean;
  aiError: string | null;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  clipboardBuffer: string;
  onUpdateClipboardBuffer: (text: string) => void;
  onChangeContent: (fileId: string, nextContent: string) => void;
  onFocusSurface: () => void;
  onTriggerAiComplete: () => void;
  onAcceptAiSuggestion: (textOverride?: string) => void;
  onDismissAiSuggestion: () => void;
  onRunActiveFile: () => void;
  onSelectionChange: (start: number, end: number) => void;
}

function getColorForKind(kind: TokenKind, palette: LanguageColorPalette): string {
  switch (kind) {
    case 'keyword':
      return palette.keyword;
    case 'string':
      return palette.string;
    case 'function':
      return palette.function;
    case 'comment':
      return palette.comment;
    case 'number':
      return palette.number;
    case 'operator':
      return palette.operator;
    case 'type':
      return palette.type;
    case 'variable':
      return palette.variable;
    default:
      return palette.foreground;
  }
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  file,
  palette,
  fontSize,
  aiSuggestion,
  aiLoading,
  aiError,
  textareaRef,
  clipboardBuffer,
  onUpdateClipboardBuffer,
  onChangeContent,
  onFocusSurface,
  onTriggerAiComplete,
  onAcceptAiSuggestion,
  onDismissAiSuggestion,
  onRunActiveFile,
  onSelectionChange,
}) => {
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const [selRange, setSelRange] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [showSelectionTools, setShowSelectionTools] = useState(false);

  const lines = useMemo(() => (file?.content ?? '').split('\n'), [file?.content]);

  const tokenizedLines = useMemo(() => {
    const lang = file?.language ?? 'plaintext';
    return lines.map((line) => tokenizeCodeLine(line, lang));
  }, [lines, file?.language]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const t = setTimeout(() => setFeedbackMsg(null), 1600);
    return () => clearTimeout(t);
  }, [feedbackMsg]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const trackSelection = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    setSelRange({ start, end });
    onSelectionChange(start, end);
  };

  const applySelectionToTextarea = (start: number, end: number) => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    ta.setSelectionRange(start, end);
    setSelRange({ start, end });
    onSelectionChange(start, end);
  };

  const handleSelectWord = () => {
    if (!file || !textareaRef.current) return;
    const pos = textareaRef.current.selectionStart ?? 0;
    const res = selectCurrentWord(file.content, pos);
    applySelectionToTextarea(res.selectionStart, res.selectionEnd);
  };

  const handleSelectLine = () => {
    if (!file || !textareaRef.current) return;
    const pos = textareaRef.current.selectionStart ?? 0;
    const res = selectCurrentLine(file.content, pos);
    applySelectionToTextarea(res.selectionStart, res.selectionEnd);
  };

  const handleSelectAll = () => {
    if (!file) return;
    applySelectionToTextarea(0, file.content.length);
  };

  const handleCopy = async () => {
    if (!file || !textareaRef.current) return;
    const start = textareaRef.current.selectionStart ?? 0;
    const end = textareaRef.current.selectionEnd ?? 0;
    const targetText =
      end > start
        ? file.content.slice(start, end)
        : file.content.slice(
            selectCurrentLine(file.content, start).selectionStart,
            selectCurrentLine(file.content, start).selectionEnd,
          );
    if (!targetText) return;
    onUpdateClipboardBuffer(targetText);
    try {
      await navigator.clipboard.writeText(targetText);
    } catch {
      // Fallback buffer already updated
    }
    setFeedbackMsg('Copied');
  };

  const handleCut = async () => {
    if (!file || !textareaRef.current) return;
    let start = textareaRef.current.selectionStart ?? 0;
    let end = textareaRef.current.selectionEnd ?? 0;
    if (start === end) {
      const lineSel = selectCurrentLine(file.content, start);
      start = lineSel.selectionStart;
      end = lineSel.selectionEnd;
    }
    const cutText = file.content.slice(start, end);
    if (!cutText) return;
    onUpdateClipboardBuffer(cutText);
    try {
      await navigator.clipboard.writeText(cutText);
    } catch {
      // Fallback buffer already updated
    }
    const nextContent = `${file.content.slice(0, start)}${file.content.slice(end)}`;
    onChangeContent(file.id, nextContent);
    requestAnimationFrame(() => applySelectionToTextarea(start, start));
    setFeedbackMsg('Cut');
  };

  const handlePaste = async () => {
    if (!file || !textareaRef.current) return;
    let textToPaste = clipboardBuffer;
    try {
      const systemClip = await navigator.clipboard.readText();
      if (systemClip) textToPaste = systemClip;
    } catch {
      // Use internal mobile clipboard buffer
    }
    if (!textToPaste) return;
    const start = textareaRef.current.selectionStart ?? 0;
    const end = textareaRef.current.selectionEnd ?? 0;
    const edited = insertTextAtSelection(file.content, start, end, textToPaste);
    onChangeContent(file.id, edited.value);
    requestAnimationFrame(() =>
      applySelectionToTextarea(edited.selectionStart, edited.selectionEnd),
    );
    setFeedbackMsg('Pasted');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!file) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (aiSuggestion && aiSuggestion.completion) {
        onAcceptAiSuggestion();
        return;
      }
      const start = e.currentTarget.selectionStart ?? 0;
      const end = e.currentTarget.selectionEnd ?? 0;
      const result = applyTabIndent(file.content, start, end, '  ');
      onChangeContent(file.id, result.value);
      requestAnimationFrame(() =>
        applySelectionToTextarea(result.selectionStart, result.selectionEnd),
      );
    } else if (e.key === 'Escape') {
      if (aiSuggestion) {
        e.preventDefault();
        onDismissAiSuggestion();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key === ' ') {
      e.preventDefault();
      onTriggerAiComplete();
    }
  };

  if (!file) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white dark:bg-black text-neutral-500 dark:text-neutral-400">
        <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
          No file open
        </p>
        <p className="text-xs mt-1 max-w-xs">
          Select a file from the explorer or create one in CLI (`touch app.ts`).
        </p>
      </div>
    );
  }

  const hasSelection = selRange.end > selRange.start;
  const cursorLineNum = file.content.slice(0, selRange.start).split('\n').length;
  const isAtLineEnd =
    selRange.start === selRange.end &&
    (selRange.start === file.content.length || file.content[selRange.start] === '\n');
  const firstGhostLine = aiSuggestion?.completion?.split('\n')[0] ?? '';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-black relative">
      {/* Compact Editor Action Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#070707] vercel-gloss">
        <div className="flex items-center gap-2 min-w-0 flex-1 text-xs text-neutral-600 dark:text-neutral-400">
          <span className="font-medium text-neutral-950 dark:text-neutral-100 truncate">
            {file.path}
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline font-mono-code shrink-0">{file.language}</span>
          <span aria-hidden="true" className="hidden md:inline">·</span>
          <span className="hidden md:inline font-mono-code shrink-0">Ln {cursorLineNum}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowSelectionTools((v) => !v)}
            aria-pressed={showSelectionTools || hasSelection}
            className={`px-2.5 py-1.5 min-h-[36px] rounded-none border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showSelectionTools || hasSelection
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : 'bg-white dark:bg-[#0C0C0C] border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
          >
            <span className="sm:hidden">Select</span>
            <span className="hidden sm:inline">Select &amp; Copy</span>
          </button>

          <button
            type="button"
            onClick={onTriggerAiComplete}
            disabled={aiLoading}
            aria-label="Trigger AI code completion"
            className="px-2.5 py-1.5 min-h-[36px] rounded-none border bg-white dark:bg-[#0C0C0C] border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-60 flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiLoading ? 'Analyzing...' : 'Complete'}</span>
          </button>

          <button
            type="button"
            onClick={onRunActiveFile}
            aria-label={`Run ${file.name}`}
            className="px-3 py-1.5 min-h-[36px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black hover:opacity-90 flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run</span>
          </button>
        </div>
      </div>

      {/* Mobile-Optimized Selection & Clipboard Bar */}
      {(showSelectionTools || hasSelection || feedbackMsg) && (
        <div
          role="toolbar"
          aria-label="Text selection and clipboard actions"
          className="flex items-center gap-1.5 px-4 py-1.5 overflow-x-auto no-scrollbar border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-[#090909]"
        >
          <button
            type="button"
            onClick={handleSelectWord}
            className="px-2.5 min-h-[36px] rounded-none text-xs font-medium bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 whitespace-nowrap shrink-0"
          >
            Word
          </button>
          <button
            type="button"
            onClick={handleSelectLine}
            className="px-2.5 min-h-[36px] rounded-none text-xs font-medium bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 whitespace-nowrap shrink-0"
          >
            Line
          </button>
          <button
            type="button"
            onClick={handleSelectAll}
            className="px-2.5 min-h-[36px] rounded-none text-xs font-medium bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 whitespace-nowrap shrink-0"
          >
            All
          </button>
          <span className="w-px h-4 bg-neutral-300 dark:bg-neutral-700 mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={handleCopy}
            className="px-2.5 min-h-[36px] rounded-none text-xs font-medium bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={handleCut}
            className="px-2.5 min-h-[36px] rounded-none text-xs font-medium bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Cut</span>
          </button>
          <button
            type="button"
            onClick={handlePaste}
            className="px-2.5 min-h-[36px] rounded-none text-xs font-medium bg-white dark:bg-[#0E0E0E] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Paste</span>
          </button>
          {hasSelection && (
            <button
              type="button"
              onClick={() => applySelectionToTextarea(selRange.end, selRange.end)}
              className="px-2.5 min-h-[36px] rounded-none border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
            >
              Deselect
            </button>
          )}
          {feedbackMsg && (
            <span className="ml-auto text-xs font-medium text-neutral-900 dark:text-white whitespace-nowrap shrink-0">
              {feedbackMsg}
            </span>
          )}
        </div>
      )}

      {/* Layered Code Canvas: Gutter + Tokenized Pre + Inline Ghost + Transparent Textarea */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div
          ref={gutterRef}
          aria-hidden="true"
          style={{ fontSize: `${fontSize}px`, lineHeight: '1.65' }}
          className="w-12 py-4 pr-2.5 pl-1 text-right font-mono-code text-neutral-400 dark:text-neutral-600 bg-neutral-50 dark:bg-[#050505] border-r border-neutral-200 dark:border-neutral-800 overflow-hidden select-none shrink-0"
        >
          {lines.map((_, idx) => (
            <div
              key={idx}
              className={
                idx + 1 === cursorLineNum
                  ? 'text-neutral-950 dark:text-neutral-200 font-medium'
                  : ''
              }
            >
              {idx + 1}
            </div>
          ))}
        </div>

        <div className="flex-1 min-w-0 relative overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            style={{
              fontSize: `${fontSize}px`,
              lineHeight: '1.65',
              color: palette.foreground,
            }}
            className="absolute inset-0 m-0 p-4 font-mono-code whitespace-pre overflow-hidden pointer-events-none"
          >
            {tokenizedLines.map((lineTokens, lineIdx) => {
              const showInlineGhost =
                isAtLineEnd &&
                lineIdx + 1 === cursorLineNum &&
                Boolean(firstGhostLine);

              return (
                <div key={lineIdx} className="min-h-[1.65em]">
                  {lineTokens.length === 0 ? (
                    showInlineGhost ? null : '\n'
                  ) : (
                    lineTokens.map((tok, tokIdx) => (
                      <span key={tokIdx} style={{ color: getColorForKind(tok.kind, palette) }}>
                        {tok.text}
                      </span>
                    ))
                  )}
                  {showInlineGhost && (
                    <span className="opacity-45 italic">{firstGhostLine}</span>
                  )}
                </div>
              );
            })}
          </pre>

          <textarea
            ref={textareaRef}
            value={file.content}
            onChange={(e) => {
              onChangeContent(file.id, e.target.value);
              trackSelection();
            }}
            onFocus={onFocusSurface}
            onScroll={syncScroll}
            onClick={trackSelection}
            onKeyUp={trackSelection}
            onSelect={trackSelection}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            aria-label={`Code editor for ${file.path}`}
            style={{
              fontSize: `${fontSize}px`,
              lineHeight: '1.65',
              caretColor: palette.keyword,
            }}
            className="absolute inset-0 w-full h-full m-0 p-4 font-mono-code whitespace-pre overflow-auto bg-transparent text-transparent selection:bg-neutral-500/30 resize-none outline-none"
          />
        </div>
      </div>

      {/* 1-Tap Context-Aware LLM Autocomplete Dock */}
      {(aiSuggestion || aiError) && (
        <div
          role="region"
          aria-label="Smart code completion suggestion"
          className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#080808] vercel-gloss px-4 py-2.5 flex flex-col gap-2"
        >
          {aiError ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="text-xs text-rose-700 dark:text-rose-400 truncate">
                {aiError}
              </span>
              <button
                type="button"
                onClick={onDismissAiSuggestion}
                aria-label="Dismiss AI error"
                className="min-w-[36px] min-h-[36px] rounded-none border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            aiSuggestion && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <span className="font-semibold text-neutral-950 dark:text-white">
                        AI Context Suggestion
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{aiSuggestion.detail}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAcceptAiSuggestion()}
                      className="w-full text-left font-mono-code text-xs text-neutral-900 dark:text-neutral-100 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-none px-3 py-2 overflow-x-auto max-h-20 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
                    >
                      {aiSuggestion.completion}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAcceptAiSuggestion()}
                      className="px-3.5 min-h-[40px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept (Tab)</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDismissAiSuggestion}
                      aria-label="Dismiss AI suggestion"
                      className="px-3 min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] text-neutral-700 dark:text-neutral-300 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>

                {aiSuggestion.alternatives && aiSuggestion.alternatives.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                      More:
                    </span>
                    {aiSuggestion.alternatives.map((alt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onAcceptAiSuggestion(alt)}
                        className="px-2.5 min-h-[34px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black font-mono-code text-[11px] text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap shrink-0 max-w-[240px] truncate"
                      >
                        {alt.split('\n')[0]}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}
    </div>
  );
};
