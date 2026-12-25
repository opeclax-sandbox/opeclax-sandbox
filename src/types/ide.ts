export type LanguageId =
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'bash'
  | 'json'
  | 'markdown'
  | 'css'
  | 'html'
  | 'plaintext';

export type ThemeMode = 'dark' | 'light';

export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'function'
  | 'comment'
  | 'number'
  | 'operator'
  | 'type'
  | 'variable';

export interface LanguageColorPalette {
  keyword: string;
  string: string;
  function: string;
  comment: string;
  number: string;
  operator: string;
  type: string;
  variable: string;
  foreground: string;
}

export type LanguageThemesMap = Record<LanguageId, LanguageColorPalette>;

export type ShortcutActionType =
  | 'insert'
  | 'pair'
  | 'tab'
  | 'esc'
  | 'ctrl'
  | 'alt'
  | 'arrow_left'
  | 'arrow_right'
  | 'arrow_up'
  | 'arrow_down'
  | 'ctrl_c'
  | 'ai_complete'
  | 'command';

export interface ToolbarShortcut {
  id: string;
  label: string;
  type: ShortcutActionType;
  value: string;
  closeValue?: string;
  category: 'key' | 'symbol' | 'snippet';
}

export interface VirtualNode {
  id: string;
  path: string;
  name: string;
  parentPath: string;
  type: 'file' | 'folder';
  language: LanguageId;
  content: string;
  updatedAtMs: number;
}

export interface TreeNode extends VirtualNode {
  children: TreeNode[];
}

export interface TerminalLine {
  id: string;
  kind: 'input' | 'output' | 'error' | 'info' | 'ai';
  text: string;
  promptPath?: string;
  suggestedCommand?: string;
}

export interface AiCompletionResult {
  completion: string;
  detail: string;
  kind: string;
  alternatives?: string[];
}

export interface WorkspacePreferences {
  themeMode: ThemeMode;
  fontSize: number;
  aiAutoCompleteEnabled: boolean;
  activeFileId: string;
  toolbarShortcuts: ToolbarShortcut[];
  languageThemes: LanguageThemesMap;
}

export interface ConnectedGitHubRepo {
  owner: string;
  repo: string;
  branch: string;
  htmlUrl: string;
  isPrivate: boolean;
  lastSyncedAt?: string;
}

export interface GitHubAuthStatus {
  connected: boolean;
  configured: boolean;
  appSlug?: string;
  user: {
    login: string;
    avatarUrl: string;
  } | null;
}

export interface GitHubRepoSummary {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  updatedAt: string;
  language: string;
  htmlUrl: string;
}

