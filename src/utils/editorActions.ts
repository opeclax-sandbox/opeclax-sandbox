import type { ToolbarShortcut } from '../types/ide';

export interface TextEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export function insertTextAtSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  insertText: string,
  closeText?: string,
): TextEditResult {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const selected = value.slice(start, end);

  if (closeText) {
    const wrapped = `${insertText}${selected}${closeText}`;
    const nextValue = `${value.slice(0, start)}${wrapped}${value.slice(end)}`;
    if (selected.length > 0) {
      return {
        value: nextValue,
        selectionStart: start + insertText.length,
        selectionEnd: start + insertText.length + selected.length,
      };
    }
    const cursorPos = start + insertText.length;
    return {
      value: nextValue,
      selectionStart: cursorPos,
      selectionEnd: cursorPos,
    };
  }

  const nextValue = `${value.slice(0, start)}${insertText}${value.slice(end)}`;
  const cursorPos = start + insertText.length;
  return {
    value: nextValue,
    selectionStart: cursorPos,
    selectionEnd: cursorPos,
  };
}

export function applyTabIndent(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  indent = '  ',
): TextEditResult {
  if (selectionStart === selectionEnd) {
    return insertTextAtSelection(value, selectionStart, selectionEnd, indent);
  }

  const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const lineEndIdx = value.indexOf('\n', selectionEnd);
  const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split('\n');
  const indented = lines.map((l) => `${indent}${l}`).join('\n');
  const nextValue = `${value.slice(0, lineStart)}${indented}${value.slice(lineEnd)}`;

  return {
    value: nextValue,
    selectionStart: selectionStart + indent.length,
    selectionEnd: selectionEnd + indent.length * lines.length,
  };
}

export function selectCurrentWord(
  value: string,
  cursorPos: number,
): { selectionStart: number; selectionEnd: number } {
  const pos = Math.max(0, Math.min(cursorPos, value.length));
  const isWord = (ch: string) => /[a-zA-Z0-9_$-]/.test(ch);
  let start = pos;
  while (start > 0 && isWord(value[start - 1])) start--;
  let end = pos;
  while (end < value.length && isWord(value[end])) end++;
  return { selectionStart: start, selectionEnd: end };
}

export function selectCurrentLine(
  value: string,
  cursorPos: number,
): { selectionStart: number; selectionEnd: number } {
  const pos = Math.max(0, Math.min(cursorPos, value.length));
  const start = value.lastIndexOf('\n', pos - 1) + 1;
  const nextNewline = value.indexOf('\n', pos);
  const end = nextNewline === -1 ? value.length : nextNewline;
  return { selectionStart: start, selectionEnd: end };
}

export function moveCursorHorizontal(
  value: string,
  cursorPos: number,
  delta: -1 | 1,
): { selectionStart: number; selectionEnd: number } {
  const next = Math.max(0, Math.min(value.length, cursorPos + delta));
  return { selectionStart: next, selectionEnd: next };
}

export function moveCursorByWord(
  value: string,
  cursorPos: number,
  direction: -1 | 1,
): { selectionStart: number; selectionEnd: number } {
  let pos = Math.max(0, Math.min(value.length, cursorPos));
  const isWord = (ch: string) => /[a-zA-Z0-9_$]/.test(ch);

  if (direction === -1) {
    while (pos > 0 && !isWord(value[pos - 1])) pos--;
    while (pos > 0 && isWord(value[pos - 1])) pos--;
  } else {
    while (pos < value.length && isWord(value[pos])) pos++;
    while (pos < value.length && !isWord(value[pos])) pos++;
  }
  return { selectionStart: pos, selectionEnd: pos };
}

export function moveCursorVertical(
  value: string,
  cursorPos: number,
  direction: -1 | 1,
): { selectionStart: number; selectionEnd: number } {
  const pos = Math.max(0, Math.min(cursorPos, value.length));
  const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
  const col = pos - lineStart;

  if (direction === -1) {
    if (lineStart === 0) return { selectionStart: 0, selectionEnd: 0 };
    const prevLineEnd = lineStart - 1;
    const prevLineStart = value.lastIndexOf('\n', prevLineEnd - 1) + 1;
    const prevLineLen = prevLineEnd - prevLineStart;
    const nextPos = prevLineStart + Math.min(col, prevLineLen);
    return { selectionStart: nextPos, selectionEnd: nextPos };
  }

  const nextNewline = value.indexOf('\n', pos);
  if (nextNewline === -1) return { selectionStart: value.length, selectionEnd: value.length };
  const nextLineStart = nextNewline + 1;
  const afterNextNewline = value.indexOf('\n', nextLineStart);
  const nextLineEnd = afterNextNewline === -1 ? value.length : afterNextNewline;
  const nextLineLen = nextLineEnd - nextLineStart;
  const nextPos = nextLineStart + Math.min(col, nextLineLen);
  return { selectionStart: nextPos, selectionEnd: nextPos };
}

export function moveToLineBoundary(
  value: string,
  cursorPos: number,
  boundary: 'start' | 'end',
): { selectionStart: number; selectionEnd: number } {
  const pos = Math.max(0, Math.min(cursorPos, value.length));
  if (boundary === 'start') {
    const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
    return { selectionStart: lineStart, selectionEnd: lineStart };
  }
  const nextNewline = value.indexOf('\n', pos);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;
  return { selectionStart: lineEnd, selectionEnd: lineEnd };
}

export function getPrefixAndSuffix(
  value: string,
  cursorPos: number,
): { prefix: string; suffix: string } {
  const pos = Math.max(0, Math.min(cursorPos, value.length));
  return {
    prefix: value.slice(0, pos),
    suffix: value.slice(pos),
  };
}

export const DEFAULT_TOOLBAR_SHORTCUTS: ToolbarShortcut[] = [
  { id: 'sc_tab', label: 'Tab', type: 'tab', value: '  ', category: 'key' },
  { id: 'sc_esc', label: 'Esc', type: 'esc', value: 'ESC', category: 'key' },
  { id: 'sc_ctrl', label: 'Ctrl', type: 'ctrl', value: 'CTRL', category: 'key' },
  { id: 'sc_alt', label: 'Alt', type: 'alt', value: 'ALT', category: 'key' },
  { id: 'sc_ai', label: 'AI', type: 'ai_complete', value: 'AI', category: 'key' },
  { id: 'sc_braces', label: '{}', type: 'pair', value: '{', closeValue: '}', category: 'symbol' },
  { id: 'sc_brackets', label: '[]', type: 'pair', value: '[', closeValue: ']', category: 'symbol' },
  { id: 'sc_angles', label: '<>', type: 'pair', value: '<', closeValue: '>', category: 'symbol' },
  { id: 'sc_semi', label: ';', type: 'insert', value: ';', category: 'symbol' },
  { id: 'sc_parens', label: '()', type: 'pair', value: '(', closeValue: ')', category: 'symbol' },
  { id: 'sc_quotes', label: '""', type: 'pair', value: '"', closeValue: '"', category: 'symbol' },
  { id: 'sc_arrow', label: '=>', type: 'insert', value: ' => ', category: 'symbol' },
  { id: 'sc_pipe', label: '|', type: 'insert', value: ' | ', category: 'symbol' },
  { id: 'sc_slash', label: '/', type: 'insert', value: '/', category: 'symbol' },
  { id: 'sc_tilde', label: '~', type: 'insert', value: '~', category: 'symbol' },
  { id: 'sc_left', label: '←', type: 'arrow_left', value: '←', category: 'key' },
  { id: 'sc_down', label: '↓', type: 'arrow_down', value: '↓', category: 'key' },
  { id: 'sc_up', label: '↑', type: 'arrow_up', value: '↑', category: 'key' },
  { id: 'sc_right', label: '→', type: 'arrow_right', value: '→', category: 'key' },
  { id: 'sc_ls', label: 'ls -la', type: 'command', value: 'ls -la', category: 'snippet' },
  { id: 'sc_ctrl_c', label: 'Ctrl+C', type: 'ctrl_c', value: '^C', category: 'key' },
];
