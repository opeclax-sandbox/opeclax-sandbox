import type { LanguageColorPalette, LanguageId, LanguageThemesMap, ThemeMode, TokenKind } from '../types/ide';

export interface CodeToken {
  text: string;
  kind: TokenKind;
}

export const SUPPORTED_LANGUAGES: { id: LanguageId; label: string; ext: string }[] = [
  { id: 'typescript', label: 'TypeScript', ext: '.ts' },
  { id: 'javascript', label: 'JavaScript', ext: '.js' },
  { id: 'python', label: 'Python', ext: '.py' },
  { id: 'bash', label: 'Shell / Bash', ext: '.sh' },
  { id: 'json', label: 'JSON', ext: '.json' },
  { id: 'markdown', label: 'Markdown', ext: '.md' },
  { id: 'css', label: 'CSS', ext: '.css' },
  { id: 'html', label: 'HTML', ext: '.html' },
  { id: 'plaintext', label: 'Plain Text', ext: '.txt' },
];

export const DEFAULT_DARK_LANGUAGE_THEMES: LanguageThemesMap = {
  typescript: {
    keyword: '#7DD3FC',
    string: '#86EFAC',
    function: '#C4B5FD',
    comment: '#64748B',
    number: '#FDBA74',
    operator: '#94A3B8',
    type: '#5EEAD4',
    variable: '#E2E8F0',
    foreground: '#F1F5F9',
  },
  javascript: {
    keyword: '#F472B6',
    string: '#A3E635',
    function: '#60A5FA',
    comment: '#64748B',
    number: '#FBBF24',
    operator: '#94A3B8',
    type: '#2DD4BF',
    variable: '#E2E8F0',
    foreground: '#F1F5F9',
  },
  python: {
    keyword: '#93C5FD',
    string: '#FDE047',
    function: '#34D399',
    comment: '#64748B',
    number: '#FB923C',
    operator: '#CBD5E1',
    type: '#C084FC',
    variable: '#E2E8F0',
    foreground: '#F8FAFC',
  },
  bash: {
    keyword: '#38BDF8',
    string: '#4ADE80',
    function: '#FBBF24',
    comment: '#64748B',
    number: '#FB7185',
    operator: '#94A3B8',
    type: '#A78BFA',
    variable: '#67E8F9',
    foreground: '#F1F5F9',
  },
  json: {
    keyword: '#38BDF8',
    string: '#86EFAC',
    function: '#C4B5FD',
    comment: '#64748B',
    number: '#FDBA74',
    operator: '#94A3B8',
    type: '#7DD3FC',
    variable: '#E2E8F0',
    foreground: '#F1F5F9',
  },
  markdown: {
    keyword: '#38BDF8',
    string: '#86EFAC',
    function: '#F472B6',
    comment: '#64748B',
    number: '#FBBF24',
    operator: '#94A3B8',
    type: '#A78BFA',
    variable: '#E2E8F0',
    foreground: '#E2E8F0',
  },
  css: {
    keyword: '#38BDF8',
    string: '#86EFAC',
    function: '#F472B6',
    comment: '#64748B',
    number: '#FDBA74',
    operator: '#94A3B8',
    type: '#5EEAD4',
    variable: '#E2E8F0',
    foreground: '#F1F5F9',
  },
  html: {
    keyword: '#38BDF8',
    string: '#86EFAC',
    function: '#C4B5FD',
    comment: '#64748B',
    number: '#FDBA74',
    operator: '#94A3B8',
    type: '#5EEAD4',
    variable: '#FCA5A5',
    foreground: '#F1F5F9',
  },
  plaintext: {
    keyword: '#94A3B8',
    string: '#94A3B8',
    function: '#E2E8F0',
    comment: '#64748B',
    number: '#CBD5E1',
    operator: '#94A3B8',
    type: '#CBD5E1',
    variable: '#E2E8F0',
    foreground: '#E2E8F0',
  },
};

export const DEFAULT_LIGHT_LANGUAGE_THEMES: LanguageThemesMap = {
  typescript: {
    keyword: '#0369A1',
    string: '#15803D',
    function: '#6D28D9',
    comment: '#64748B',
    number: '#C2410C',
    operator: '#475569',
    type: '#0F766E',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
  javascript: {
    keyword: '#BE185D',
    string: '#15803D',
    function: '#1D4ED8',
    comment: '#64748B',
    number: '#B45309',
    operator: '#475569',
    type: '#0F766E',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
  python: {
    keyword: '#1D4ED8',
    string: '#B45309',
    function: '#047857',
    comment: '#64748B',
    number: '#C2410C',
    operator: '#475569',
    type: '#7E22CE',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
  bash: {
    keyword: '#0284C7',
    string: '#15803D',
    function: '#B45309',
    comment: '#64748B',
    number: '#BE123C',
    operator: '#475569',
    type: '#6D28D9',
    variable: '#0E7490',
    foreground: '#0F172A',
  },
  json: {
    keyword: '#0369A1',
    string: '#15803D',
    function: '#6D28D9',
    comment: '#64748B',
    number: '#C2410C',
    operator: '#475569',
    type: '#0284C7',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
  markdown: {
    keyword: '#0369A1',
    string: '#15803D',
    function: '#BE185D',
    comment: '#64748B',
    number: '#B45309',
    operator: '#475569',
    type: '#6D28D9',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
  css: {
    keyword: '#0369A1',
    string: '#15803D',
    function: '#BE185D',
    comment: '#64748B',
    number: '#C2410C',
    operator: '#475569',
    type: '#0F766E',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
  html: {
    keyword: '#0369A1',
    string: '#15803D',
    function: '#6D28D9',
    comment: '#64748B',
    number: '#C2410C',
    operator: '#475569',
    type: '#0F766E',
    variable: '#B91C1C',
    foreground: '#0F172A',
  },
  plaintext: {
    keyword: '#334155',
    string: '#334155',
    function: '#0F172A',
    comment: '#64748B',
    number: '#334155',
    operator: '#475569',
    type: '#334155',
    variable: '#0F172A',
    foreground: '#0F172A',
  },
};

export function getDefaultLanguageThemes(mode: ThemeMode): LanguageThemesMap {
  const source = mode === 'dark' ? DEFAULT_DARK_LANGUAGE_THEMES : DEFAULT_LIGHT_LANGUAGE_THEMES;
  return Object.fromEntries(
    Object.entries(source).map(([lang, palette]) => [lang, { ...palette }]),
  ) as LanguageThemesMap;
}

export const PRESET_COLOR_THEMES: {
  id: string;
  name: string;
  mode: ThemeMode;
  palette: Partial<LanguageColorPalette>;
}[] = [
  {
    id: 'nordic-frost',
    name: 'Nordic Frost',
    mode: 'dark',
    palette: {
      keyword: '#88C0D0',
      string: '#A3BE8C',
      function: '#81A1C1',
      comment: '#616E88',
      number: '#B48EAD',
      operator: '#81A1C1',
      type: '#8FBCBB',
      variable: '#ECEFF4',
      foreground: '#ECEFF4',
    },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Slate',
    mode: 'dark',
    palette: {
      keyword: '#7AA2F7',
      string: '#9ECE6A',
      function: '#BB9AF7',
      comment: '#565F89',
      number: '#FF9E64',
      operator: '#89DDFF',
      type: '#2AC3DE',
      variable: '#C0CAF5',
      foreground: '#C0CAF5',
    },
  },
  {
    id: 'solar-amber',
    name: 'Amber Graphite',
    mode: 'dark',
    palette: {
      keyword: '#F59E0B',
      string: '#34D399',
      function: '#60A5FA',
      comment: '#71717A',
      number: '#FB7185',
      operator: '#A1A1AA',
      type: '#38BDF8',
      variable: '#F4F4F5',
      foreground: '#F4F4F5',
    },
  },
  {
    id: 'xcode-clean',
    name: 'Xcode Paper',
    mode: 'light',
    palette: {
      keyword: '#AD3DA4',
      string: '#D12F1B',
      function: '#3E8087',
      comment: '#707F8C',
      number: '#272AD8',
      operator: '#334155',
      type: '#0B4F79',
      variable: '#0F172A',
      foreground: '#0F172A',
    },
  },
  {
    id: 'swiss-ink',
    name: 'Swiss Ink',
    mode: 'light',
    palette: {
      keyword: '#0369A1',
      string: '#15803D',
      function: '#4338CA',
      comment: '#64748B',
      number: '#B45309',
      operator: '#475569',
      type: '#0F766E',
      variable: '#111827',
      foreground: '#111827',
    },
  },
];

export function detectLanguageFromPath(filePath: string): LanguageId {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.sh') || lower.endsWith('.zsh') || lower.endsWith('.bash')) return 'bash';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  return 'plaintext';
}

const KEYWORDS_BY_LANG: Record<LanguageId, Set<string>> = {
  typescript: new Set([
    'import', 'export', 'from', 'const', 'let', 'var', 'function', 'return', 'if', 'else',
    'for', 'while', 'switch', 'case', 'break', 'continue', 'async', 'await', 'try', 'catch',
    'finally', 'throw', 'new', 'class', 'interface', 'type', 'enum', 'extends', 'implements',
    'true', 'false', 'null', 'undefined', 'default', 'as', 'in', 'of', 'typeof',
  ]),
  javascript: new Set([
    'import', 'export', 'from', 'const', 'let', 'var', 'function', 'return', 'if', 'else',
    'for', 'while', 'switch', 'case', 'break', 'continue', 'async', 'await', 'try', 'catch',
    'finally', 'throw', 'new', 'class', 'extends', 'true', 'false', 'null', 'undefined', 'default',
  ]),
  python: new Set([
    'def', 'class', 'import', 'from', 'as', 'return', 'if', 'elif', 'else', 'for', 'while',
    'break', 'continue', 'pass', 'try', 'except', 'finally', 'raise', 'with', 'async', 'await',
    'yield', 'lambda', 'in', 'is', 'not', 'and', 'or', 'True', 'False', 'None', 'print',
  ]),
  bash: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case', 'esac',
    'function', 'return', 'export', 'local', 'echo', 'cd', 'ls', 'mkdir', 'rm', 'cp', 'mv',
    'cat', 'grep', 'chmod', 'curl', 'npm', 'git', 'node', 'python', 'exit', 'set',
  ]),
  json: new Set(['true', 'false', 'null']),
  markdown: new Set([]),
  css: new Set(['import', 'media', 'keyframes', 'from', 'to', 'important']),
  html: new Set(['doctype', 'html', 'head', 'body', 'div', 'span', 'script', 'style', 'meta', 'link', 'button']),
  plaintext: new Set([]),
};

const TYPE_WORDS = new Set([
  'string', 'number', 'boolean', 'void', 'any', 'unknown', 'never', 'Promise', 'Record',
  'Array', 'Object', 'Map', 'Set', 'Date', 'Error', 'int', 'float', 'str', 'bool', 'list', 'dict',
]);

export function tokenizeCodeLine(line: string, language: LanguageId): CodeToken[] {
  if (!line) return [];
  if (language === 'plaintext') {
    return [{ text: line, kind: 'plain' }];
  }

  if (language === 'markdown') {
    if (/^\s*#{1,6}\s/.test(line)) {
      return [{ text: line, kind: 'keyword' }];
    }
    if (/^\s*```/.test(line)) {
      return [{ text: line, kind: 'comment' }];
    }
    if (/^\s*[-*+]\s/.test(line)) {
      const m = line.match(/^(\s*[-*+]\s)(.*)$/);
      if (m) {
        return [
          { text: m[1], kind: 'operator' },
          { text: m[2], kind: 'plain' },
        ];
      }
    }
  }

  const tokens: CodeToken[] = [];
  const keywords = KEYWORDS_BY_LANG[language] ?? new Set<string>();
  const lineCommentPrefix = language === 'python' || language === 'bash' ? '#' : '//';
  let i = 0;

  while (i < line.length) {
    // Line comments
    if (
      (lineCommentPrefix === '//' && line.startsWith('//', i)) ||
      (lineCommentPrefix === '#' && line[i] === '#')
    ) {
      tokens.push({ text: line.slice(i), kind: 'comment' });
      break;
    }

    // CSS /* ... */ inline comment
    if (language === 'css' && line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      const sliceEnd = end === -1 ? line.length : end + 2;
      tokens.push({ text: line.slice(i, sliceEnd), kind: 'comment' });
      i = sliceEnd;
      continue;
    }

    // Strings: ', ", `
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j++;
          break;
        }
        j++;
      }
      const strText = line.slice(i, j);
      // JSON property keys look like strings followed by :
      if (language === 'json' && /^\s*:/.test(line.slice(j))) {
        tokens.push({ text: strText, kind: 'keyword' });
      } else {
        tokens.push({ text: strText, kind: 'string' });
      }
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[0-9._xXa-fA-F]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }

    // Shell / CSS variables ($VAR or --var)
    if ((language === 'bash' && ch === '$') || (language === 'css' && line.startsWith('--', i))) {
      let j = i + (ch === '$' ? 1 : 2);
      if (line[j] === '{') {
        const closeBrace = line.indexOf('}', j);
        j = closeBrace === -1 ? line.length : closeBrace + 1;
      } else {
        while (j < line.length && /[a-zA-Z0-9_-]/.test(line[j])) j++;
      }
      tokens.push({ text: line.slice(i, j), kind: 'variable' });
      i = j;
      continue;
    }

    // Identifiers / keywords / functions / types
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_$-]/.test(line[j])) j++;
      const word = line.slice(i, j);
      let kind: TokenKind = 'plain';
      if (keywords.has(word)) {
        kind = 'keyword';
      } else if (TYPE_WORDS.has(word) || /^[A-Z][a-zA-Z0-9]+$/.test(word)) {
        kind = 'type';
      } else if (line[j] === '(') {
        kind = 'function';
      }
      tokens.push({ text: word, kind });
      i = j;
      continue;
    }

    // Operators and punctuation
    if (/[=+\-*/<>!&|?:;.,{}()[\]]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[=+\-*/<>!&|?:]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'operator' });
      i = j;
      continue;
    }

    // Whitespace or anything else
    let j = i + 1;
    while (j < line.length && /\s/.test(line[j])) j++;
    tokens.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return tokens;
}
