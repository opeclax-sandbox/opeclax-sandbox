import React, { useMemo, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type {
  LanguageColorPalette,
  LanguageId,
  LanguageThemesMap,
  ThemeMode,
} from '../types/ide';
import {
  getDefaultLanguageThemes,
  PRESET_COLOR_THEMES,
  SUPPORTED_LANGUAGES,
  tokenizeCodeLine,
} from '../utils/languages';

interface ThemesPageProps {
  themeMode: ThemeMode;
  fontSize: number;
  aiAutoCompleteEnabled: boolean;
  languageThemes: LanguageThemesMap;
  initialLanguage: LanguageId;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeFontSize: (size: number) => void;
  onToggleAiAutoComplete: (enabled: boolean) => void;
  onUpdateLanguagePalette: (lang: LanguageId, palette: LanguageColorPalette) => void;
  onApplyPresetToAll: (mode: ThemeMode, partialPalette: Partial<LanguageColorPalette>) => void;
  onResetAllThemes: (mode: ThemeMode) => void;
}

const SAMPLE_SNIPPETS: Record<LanguageId, string> = {
  typescript: `const port: number = 3000; // dev\nexport async function boot(name: string) {\n  return \`Ready: \${name}\`;\n}`,
  javascript: `const items = [1, 2, 3]; // list\nfunction sum(arr) {\n  return arr.reduce((a, b) => a + b, 0);\n}`,
  python: `# Fast analyzer\ndef greet(user: str) -> str:\n    count = 42\n    return f"Hi {user} ({count})"`,
  bash: `#!/bin/bash\nPORT=3000\necho "Starting on $PORT" # ready`,
  json: `{\n  "ide": "iTermux",\n  "port": 3000,\n  "cloudSync": true\n}`,
  markdown: `# iTermux Guide\n- Fast mobile terminal\n- Custom colors`,
  css: `.editor-shell {\n  --accent: #ffffff;\n  padding: 16px;\n}`,
  html: `<div class="shell">\n  <h1>iTermux IDE</h1>\n</div>`,
  plaintext: `Plain text buffer\nLine 2: 12345`,
};

const TOKEN_FIELDS: { key: keyof LanguageColorPalette; label: string }[] = [
  { key: 'keyword', label: 'Keywords' },
  { key: 'string', label: 'Strings' },
  { key: 'function', label: 'Functions' },
  { key: 'type', label: 'Types' },
  { key: 'number', label: 'Numbers' },
  { key: 'variable', label: 'Variables' },
  { key: 'operator', label: 'Operators' },
  { key: 'comment', label: 'Comments' },
  { key: 'foreground', label: 'Base Text' },
];

export const ThemesPage: React.FC<ThemesPageProps> = ({
  themeMode,
  fontSize,
  aiAutoCompleteEnabled,
  languageThemes,
  initialLanguage,
  onChangeThemeMode,
  onChangeFontSize,
  onToggleAiAutoComplete,
  onUpdateLanguagePalette,
  onApplyPresetToAll,
  onResetAllThemes,
}) => {
  const [selectedLang, setSelectedLang] = useState<LanguageId>(initialLanguage);

  const activePalette = useMemo(() => {
    const defaults = getDefaultLanguageThemes(themeMode);
    return languageThemes[selectedLang] ?? defaults[selectedLang];
  }, [languageThemes, selectedLang, themeMode]);

  const previewLines = useMemo(() => {
    const snippet = SAMPLE_SNIPPETS[selectedLang] ?? SAMPLE_SNIPPETS.typescript;
    return snippet.split('\n').map((line) => tokenizeCodeLine(line, selectedLang));
  }, [selectedLang]);

  const handleColorChange = (key: keyof LanguageColorPalette, value: string) => {
    onUpdateLanguagePalette(selectedLang, {
      ...activePalette,
      [key]: value,
    });
  };

  const handleResetCurrentLanguage = () => {
    const defaults = getDefaultLanguageThemes(themeMode);
    onUpdateLanguagePalette(selectedLang, { ...defaults[selectedLang] });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-neutral-100 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#060606] vercel-gloss flex items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-base font-semibold tracking-tight">Theme &amp; Language Colors</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Configure Light/Dark mode, font scale, and syntax colors per language
          </p>
        </div>
        <button
          type="button"
          onClick={() => onResetAllThemes(themeMode)}
          className="px-3 min-h-[38px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset All</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Core Workspace Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-2.5">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Color Mode
              </span>
              <div className="grid grid-cols-2 p-1 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => onChangeThemeMode('light')}
                  className={`py-2 text-xs font-medium rounded-none transition-colors ${
                    themeMode === 'light'
                      ? 'bg-black text-white'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => onChangeThemeMode('dark')}
                  className={`py-2 text-xs font-medium rounded-none transition-colors ${
                    themeMode === 'dark'
                      ? 'bg-white text-black'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Dark
                </button>
              </div>
            </div>

            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-2.5">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Editor Font Size
              </span>
              <div className="flex items-center justify-between px-2 py-1 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => onChangeFontSize(Math.max(11, fontSize - 1))}
                  aria-label="Decrease font size"
                  className="min-w-[38px] min-h-[38px] rounded-none border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700 flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-mono-code text-xs font-semibold tabular-nums">
                  {fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() => onChangeFontSize(Math.min(22, fontSize + 1))}
                  aria-label="Increase font size"
                  className="min-w-[38px] min-h-[38px] rounded-none border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700 flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-2.5">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Background AI Autocomplete
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={aiAutoCompleteEnabled}
                onClick={() => onToggleAiAutoComplete(!aiAutoCompleteEnabled)}
                className={`w-full min-h-[46px] px-3.5 rounded-none border text-xs font-medium flex items-center justify-between transition-colors ${
                  aiAutoCompleteEnabled
                    ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                    : 'bg-white dark:bg-black text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <span>Auto-suggest</span>
                <span>{aiAutoCompleteEnabled ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          {/* Preset Palettes */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Curated Palette Presets
            </span>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {PRESET_COLOR_THEMES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPresetToAll(preset.mode, preset.palette)}
                  className="px-3.5 py-2 min-h-[42px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#080808] hover:border-black dark:hover:border-white text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span
                    className="w-3 h-3 shrink-0"
                    style={{ backgroundColor: preset.palette.keyword }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Per-Language Color Customization */}
          <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="lang-theme-select"
                  className="text-xs font-medium text-neutral-600 dark:text-neutral-400"
                >
                  Language:
                </label>
                <select
                  id="lang-theme-select"
                  value={selectedLang}
                  onChange={(e) => setSelectedLang(e.target.value as LanguageId)}
                  className="px-3 py-2 min-h-[40px] text-xs font-medium rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-white outline-none focus:border-black dark:focus:border-white"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} ({l.ext})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleResetCurrentLanguage}
                className="px-3 min-h-[40px] text-xs font-medium rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                Reset {selectedLang}
              </button>
            </div>

            <pre
              className="p-4 rounded-none font-mono-code text-xs overflow-x-auto border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black"
              style={{ color: activePalette.foreground, lineHeight: '1.6' }}
            >
              {previewLines.map((lineTokens, idx) => (
                <div key={idx}>
                  {lineTokens.map((tok, tIdx) => (
                    <span
                      key={tIdx}
                      style={{
                        color:
                          tok.kind === 'plain'
                            ? activePalette.foreground
                            : activePalette[tok.kind],
                      }}
                    >
                      {tok.text}
                    </span>
                  ))}
                </div>
              ))}
            </pre>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TOKEN_FIELDS.map(({ key, label }) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800"
                >
                  <label
                    htmlFor={`color-${selectedLang}-${key}`}
                    className="text-xs font-medium text-neutral-700 dark:text-neutral-300 truncate"
                  >
                    {label}
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      id={`color-${selectedLang}-${key}`}
                      type="color"
                      value={activePalette[key]}
                      onChange={(e) => handleColorChange(key, e.target.value)}
                      className="w-7 h-7 rounded-none border border-neutral-300 dark:border-neutral-700 bg-transparent cursor-pointer p-0"
                    />
                    <input
                      type="text"
                      value={activePalette[key]}
                      onChange={(e) => handleColorChange(key, e.target.value)}
                      aria-label={`${label} hex color for ${selectedLang}`}
                      className="w-[70px] font-mono-code text-[11px] px-1.5 py-1 rounded-none bg-neutral-50 dark:bg-[#0B0B0B] border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
