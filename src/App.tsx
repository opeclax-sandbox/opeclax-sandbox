import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Analytics } from '@vercel/analytics/react';
import {
  Cloud,
  Code2,
  FolderOpen,
  GitBranch,
  Keyboard,
  Moon,
  Palette,
  Sun,
  Terminal as TerminalIcon,
  X,
} from 'lucide-react';
import { auth, testConnection } from './firebase';
import {
  deleteCloudFile,
  ensureCloudWorkspace,
  formatFirebaseAuthError,
  refreshCurrentUser,
  registerWithEmailCloud,
  resendVerificationEmail,
  saveCloudPreferences,
  signInWithEmailCloud,
  signInWithGoogleCloud,
  signOutCloud,
  subscribeToCloudWorkspace,
  upsertCloudFile,
} from './services/cloudSync';
import type {
  AiCompletionResult,
  ConnectedGitHubRepo,
  GitHubAuthStatus,
  GitHubRepoSummary,
  LanguageColorPalette,
  LanguageId,
  LanguageThemesMap,
  TerminalLine,
  ThemeMode,
  ToolbarShortcut,
  VirtualNode,
  WorkspacePreferences,
} from './types/ide';
import { getDefaultLanguageThemes } from './utils/languages';
import {
  createVirtualNode,
  DEFAULT_STARTER_FILES,
  deleteNodeRecursive,
  findNodeByPath,
  renameVirtualNode,
} from './utils/vfs';
import { autocompleteCliInput, executeShellCommand } from './utils/cliEngine';
import {
  applyTabIndent,
  DEFAULT_TOOLBAR_SHORTCUTS,
  getPrefixAndSuffix,
  insertTextAtSelection,
  moveCursorByWord,
  moveCursorHorizontal,
  moveCursorVertical,
  moveToLineBoundary,
} from './utils/editorActions';
import { CodeEditor } from './components/CodeEditor';
import { TerminalPane } from './components/TerminalPane';
import { QuickToolbar } from './components/QuickToolbar';
import { FilesPage } from './components/FilesPage';
import { GitHubPage } from './components/GitHubPage';
import { ThemesPage } from './components/ThemesPage';
import { ShortcutsPage } from './components/ShortcutsPage';
import { CloudSyncModal } from './components/CloudSyncModal';
import { LoginScreen } from './components/LoginScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SpeedInsights } from '@vercel/speed-insights/react';

const LS_FILES_KEY = 'itermux_ide_files_v1';
const LS_PREFS_KEY = 'itermux_ide_prefs_v2';
const LS_GITHUB_REPO_KEY = 'itermux_ide_github_repo_v1';

type AppPage = 'terminal' | 'editor' | 'files' | 'github' | 'themes' | 'shortcuts';

function loadInitialConnectedRepo(): ConnectedGitHubRepo | null {
  try {
    const raw = localStorage.getItem(LS_GITHUB_REPO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ConnectedGitHubRepo;
      if (parsed && parsed.owner && parsed.repo && parsed.branch) return parsed;
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

function loadInitialFiles(): VirtualNode[] {
  try {
    const raw = localStorage.getItem(LS_FILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VirtualNode[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to starter workspace
  }
  return DEFAULT_STARTER_FILES;
}

function loadInitialPrefs(): WorkspacePreferences {
  try {
    const raw = localStorage.getItem(LS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspacePreferences>;
      const mode: ThemeMode = parsed.themeMode === 'light' ? 'light' : 'dark';
      return {
        themeMode: mode,
        fontSize: typeof parsed.fontSize === 'number' ? parsed.fontSize : 14,
        aiAutoCompleteEnabled:
          typeof parsed.aiAutoCompleteEnabled === 'boolean' ? parsed.aiAutoCompleteEnabled : true,
        activeFileId:
          typeof parsed.activeFileId === 'string' && parsed.activeFileId
            ? parsed.activeFileId
            : 'file_src_main_ts',
        toolbarShortcuts:
          Array.isArray(parsed.toolbarShortcuts) && parsed.toolbarShortcuts.length > 0
            ? parsed.toolbarShortcuts
            : DEFAULT_TOOLBAR_SHORTCUTS,
        languageThemes: parsed.languageThemes ?? getDefaultLanguageThemes(mode),
      };
    }
  } catch {
    // Fallback defaults
  }
  return {
    themeMode: 'dark',
    fontSize: 14,
    aiAutoCompleteEnabled: true,
    activeFileId: 'file_src_main_ts',
    toolbarShortcuts: DEFAULT_TOOLBAR_SHORTCUTS,
    languageThemes: getDefaultLanguageThemes('dark'),
  };
}

function IdeWorkspace() {
  const [files, setFiles] = useState<VirtualNode[]>(loadInitialFiles);
  const [prefs, setPrefs] = useState<WorkspacePreferences>(loadInitialPrefs);
  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    const initial = loadInitialFiles();
    const firstFile = initial.find((n) => n.type === 'file');
    return firstFile ? [firstFile.id] : [];
  });
  const [activePage, setActivePage] = useState<AppPage>('editor');

  // Sticky iOS virtual keyboard modifiers & visualViewport offset
  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);
  const [keyboardOffsetPx, setKeyboardOffsetPx] = useState(0);

  // Cloud Sync Modal & GitHub Repo state
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [connectedRepo, setConnectedRepo] = useState<ConnectedGitHubRepo | null>(
    loadInitialConnectedRepo,
  );

  // Terminal state
  const [cwd, setCwd] = useState('');
  const [cliInput, setCliInput] = useState('');
  const [cliHistory, setCliHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState(-1);
  const [aiCliBusy, setAiCliBusy] = useState(false);
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([
    {
      id: 'boot_1',
      kind: 'info',
      text: "opeclax-sandbox ready. Type 'help' for commands or 'ai <task>' for smart CLI.",
    },
  ]);

  // Editor & AI background autocomplete state
  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const terminalInputRef = useRef<HTMLInputElement | null>(null);
  const [editorSelection, setEditorSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [clipboardBuffer, setClipboardBuffer] = useState('');
  const [aiSuggestion, setAiSuggestion] = useState<AiCompletionResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Entry Login & GitHub App OAuth state
  const [workspaceEntered, setWorkspaceEntered] = useState(false);
  const [loginEmailLoading, setLoginEmailLoading] = useState(false);
  const [loginGoogleLoading, setLoginGoogleLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [githubAuth, setGithubAuth] = useState<GitHubAuthStatus>({
    connected: false,
    configured: false,
    user: null,
  });
  const [githubRepos, setGithubRepos] = useState<GitHubRepoSummary[]>([]);
  const [githubReposLoading, setGithubReposLoading] = useState(false);
  const [githubConnecting, setGithubConnecting] = useState(false);
  const [githubAuthError, setGithubAuthError] = useState<string | null>(null);
  const githubPopupRef = useRef<Window | null>(null);
  const githubPollTimerRef = useRef<number | null>(null);

  // Firebase Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const prefsSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileSaveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const skipNextRemotePrefsRef = useRef(false);

  const canCloudSync = Boolean(user && (user.emailVerified || emailVerified));
  const activeSurface: 'editor' | 'terminal' = activePage === 'terminal' ? 'terminal' : 'editor';

  // Track iOS visualViewport so QuickToolbar hugs virtual keyboard top edge
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleViewportResize = () => {
      const keyboardHeight = Math.max(
        0,
        Math.round((window.innerHeight - vv.height - vv.offsetTop) / 0.75),
      );
      setKeyboardOffsetPx(keyboardHeight > 80 ? keyboardHeight : 0);
    };
    vv.addEventListener('resize', handleViewportResize);
    vv.addEventListener('scroll', handleViewportResize);
    return () => {
      vv.removeEventListener('resize', handleViewportResize);
      vv.removeEventListener('scroll', handleViewportResize);
    };
  }, []);

  // Apply .dark class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [prefs.themeMode]);

  // Persist localStorage automatically
  useEffect(() => {
    try {
      localStorage.setItem(LS_FILES_KEY, JSON.stringify(files));
    } catch {
      // Ignore storage quota issues
    }
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [prefs]);

  useEffect(() => {
    try {
      if (connectedRepo) {
        localStorage.setItem(LS_GITHUB_REPO_KEY, JSON.stringify(connectedRepo));
      } else {
        localStorage.removeItem(LS_GITHUB_REPO_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [connectedRepo]);

  const stopGitHubPolling = useCallback(() => {
    if (githubPollTimerRef.current !== null) {
      window.clearInterval(githubPollTimerRef.current);
      githubPollTimerRef.current = null;
    }
  }, []);

  const loadGitHubAuthAndRepos = useCallback(async (enterGitHubTabOnConnect = false) => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) return;
      const status = (await res.json()) as GitHubAuthStatus;
      setGithubAuth(status);
      if (status.connected) {
        if (enterGitHubTabOnConnect) {
          setWorkspaceEntered(true);
          setActivePage('github');
        }
        setGithubReposLoading(true);
        try {
          const reposRes = await fetch('/api/github/repos', { credentials: 'include' });
          if (reposRes.ok) {
            const data = (await reposRes.json()) as { repos?: GitHubRepoSummary[] };
            setGithubRepos(data.repos ?? []);
          }
        } finally {
          setGithubReposLoading(false);
        }
      } else {
        setGithubRepos([]);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  // Startup Firestore connection check, Firebase auth listener & GitHub session check
  useEffect(() => {
    testConnection();
    loadGitHubAuthAndRepos(false);
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (nextUser) {
        setWorkspaceEntered(true);
      } else {
        setSyncStatus('local');
      }
    });
    return unsub;
  }, [loadGitHubAuthAndRepos]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!githubPopupRef.current || event.source !== githubPopupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopGitHubPolling();
        githubPopupRef.current = null;
        setGithubConnecting(false);
        setGithubAuthError(null);
        setLoginError(null);
        loadGitHubAuthAndRepos(true);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopGitHubPolling();
        githubPopupRef.current = null;
        setGithubConnecting(false);
        const errMsg = event.data.error || 'GitHub App authentication failed.';
        setGithubAuthError(errMsg);
        setLoginError(errMsg);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopGitHubPolling();
    };
  }, [loadGitHubAuthAndRepos, stopGitHubPolling]);

  const handleConnectGitHub = useCallback(async () => {
    setGithubAuthError(null);
    setLoginError(null);
    setGithubConnecting(true);

    try {
      const response = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        const msg = data.error || 'Unable to start GitHub App sign-in flow.';
        setGithubConnecting(false);
        setGithubAuthError(msg);
        setLoginError(msg);
        return;
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        const msg = 'Popup bị chặn. Hãy cho phép popup và thử lại.';
        setGithubConnecting(false);
        setGithubAuthError(msg);
        setLoginError(msg);
        return;
      }

      githubPopupRef.current = popup;
      stopGitHubPolling();
      githubPollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopGitHubPolling();
        githubPopupRef.current = null;
        setGithubConnecting(false);
        await loadGitHubAuthAndRepos(true);
      }, 500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub connection error.';
      setGithubConnecting(false);
      setGithubAuthError(msg);
      setLoginError(msg);
    }
  }, [loadGitHubAuthAndRepos, stopGitHubPolling]);

  const handleDisconnectGitHub = useCallback(async () => {
    setGithubAuthError(null);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
      setGithubAuth((prev) => ({ ...prev, connected: false, user: null }));
      setGithubRepos([]);
    } catch {
      // ignore
    }
  }, []);

  const handleEmailLogin = async (email: string, password: string, mode: 'signin' | 'signup') => {
    setLoginError(null);
    setLoginEmailLoading(true);
    try {
      if (mode === 'signup') {
        await registerWithEmailCloud(email, password);
      } else {
        await signInWithEmailCloud(email, password);
      }
      setWorkspaceEntered(true);
    } catch (err) {
      setLoginError(formatFirebaseAuthError(err));
    } finally {
      setLoginEmailLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoginError(null);
    setLoginGoogleLoading(true);
    try {
      await signInWithGoogleCloud();
      setWorkspaceEntered(true);
    } catch (err) {
      setLoginError(formatFirebaseAuthError(err));
    } finally {
      setLoginGoogleLoading(false);
    }
  };

  const handleSignOutAll = async () => {
    setCloudModalOpen(false);
    try {
      if (user) {
        await signOutCloud();
      }
      if (githubAuth.connected) {
        await handleDisconnectGitHub();
      }
    } catch {
      // ignore sign-out cleanup errors
    } finally {
      setWorkspaceEntered(false);
    }
  };

  // Cloud workspace subscription when authenticated with verified email
  useEffect(() => {
    if (!authReady || !canCloudSync || !user) return;
    let active = true;
    let unsubscribeSnapshot: (() => void) | undefined;

    (async () => {
      try {
        setSyncStatus('syncing');
        setSyncError(null);
        await ensureCloudWorkspace(user.uid, prefs, files);
        if (!active) return;

        unsubscribeSnapshot = subscribeToCloudWorkspace(
          user.uid,
          (remotePrefs) => {
            if (skipNextRemotePrefsRef.current) {
              skipNextRemotePrefsRef.current = false;
              return;
            }
            setPrefs((prev) => ({
              ...prev,
              ...remotePrefs,
              toolbarShortcuts: remotePrefs.toolbarShortcuts ?? prev.toolbarShortcuts,
              languageThemes: remotePrefs.languageThemes ?? prev.languageThemes,
            }));
            setSyncStatus('synced');
            setLastSyncedAt(new Date().toLocaleTimeString());
          },
          (remoteFiles) => {
            if (remoteFiles.length > 0) {
              setFiles(remoteFiles);
            }
            setSyncStatus('synced');
            setLastSyncedAt(new Date().toLocaleTimeString());
          },
          (err) => {
            setSyncStatus('error');
            setSyncError(err.message);
          },
        );
      } catch (err) {
        if (!active) return;
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      active = false;
      unsubscribeSnapshot?.();
    };
  }, [authReady, user?.uid, canCloudSync]);

  const activeFile = useMemo(
    () =>
      files.find((f) => f.id === prefs.activeFileId && f.type === 'file') ??
      files.find((f) => f.type === 'file'),
    [files, prefs.activeFileId],
  );

  const activePalette = useMemo(() => {
    const lang: LanguageId = activeFile?.language ?? 'typescript';
    return prefs.languageThemes[lang] ?? getDefaultLanguageThemes(prefs.themeMode)[lang];
  }, [activeFile?.language, prefs.languageThemes, prefs.themeMode]);

  const scheduleCloudPrefsSave = useCallback(
    (nextPrefs: WorkspacePreferences) => {
      if (!canCloudSync || !user) return;
      if (prefsSaveTimerRef.current) clearTimeout(prefsSaveTimerRef.current);
      setSyncStatus('syncing');
      prefsSaveTimerRef.current = setTimeout(async () => {
        try {
          skipNextRemotePrefsRef.current = true;
          await saveCloudPreferences(user.uid, nextPrefs);
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toLocaleTimeString());
        } catch (err) {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : String(err));
        }
      }, 1000);
    },
    [canCloudSync, user],
  );

  const updatePrefs = useCallback(
    (updater: (prev: WorkspacePreferences) => WorkspacePreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        scheduleCloudPrefsSave(next);
        return next;
      });
    },
    [scheduleCloudPrefsSave],
  );

  const scheduleCloudFileUpsert = useCallback(
    (node: VirtualNode) => {
      if (!canCloudSync || !user) return;
      if (fileSaveTimersRef.current[node.id]) {
        clearTimeout(fileSaveTimersRef.current[node.id]);
      }
      setSyncStatus('syncing');
      fileSaveTimersRef.current[node.id] = setTimeout(async () => {
        try {
          await upsertCloudFile(user.uid, node);
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toLocaleTimeString());
        } catch (err) {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : String(err));
        }
      }, 1100);
    },
    [canCloudSync, user],
  );

  const handleOpenFileInEditor = (fileId: string) => {
    const found = files.find((f) => f.id === fileId && f.type === 'file');
    if (!found) return;
    setOpenTabs((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
    updatePrefs((prev) => ({ ...prev, activeFileId: fileId }));
    setAiSuggestion(null);
    setAiError(null);
    setActivePage('editor');
  };

  const handleCloseTab = (fileId: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((id) => id !== fileId);
      if (prefs.activeFileId === fileId && next.length > 0) {
        updatePrefs((p) => ({ ...p, activeFileId: next[next.length - 1] }));
      }
      return next;
    });
  };

  const handleCreateNode = (rawPath: string, type: 'file' | 'folder') => {
    const nextNodes = createVirtualNode(files, rawPath, type, '');
    setFiles(nextNodes);
    const created = findNodeByPath(nextNodes, rawPath);
    if (created) {
      if (created.type === 'file') {
        setOpenTabs((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
        updatePrefs((p) => ({ ...p, activeFileId: created.id }));
      }
      if (canCloudSync && user) {
        nextNodes
          .filter((n) => !files.some((old) => old.id === n.id))
          .forEach((n) => upsertCloudFile(user.uid, n).catch(() => {}));
      }
    }
  };

  const handleRenameNode = (oldPath: string, newName: string) => {
    const nextNodes = renameVirtualNode(files, oldPath, newName);
    setFiles(nextNodes);
    if (canCloudSync && user) {
      nextNodes.forEach((n) => {
        const old = files.find((o) => o.id === n.id);
        if (old && old.path !== n.path) {
          upsertCloudFile(user.uid, n).catch(() => {});
        }
      });
    }
  };

  const handleDeleteNode = (targetPath: string) => {
    const deletedNodes = files.filter(
      (n) => n.path === targetPath || n.path.startsWith(`${targetPath}/`),
    );
    const nextNodes = deleteNodeRecursive(files, targetPath);
    setFiles(nextNodes);
    setOpenTabs((prev) => prev.filter((id) => nextNodes.some((n) => n.id === id)));
    if (canCloudSync && user) {
      deletedNodes.forEach((n) => deleteCloudFile(user.uid, n.id).catch(() => {}));
    }
  };

  const handleChangeFileContent = (fileId: string, nextContent: string) => {
    setFiles((prev) =>
      prev.map((n) => {
        if (n.id !== fileId) return n;
        const updated: VirtualNode = { ...n, content: nextContent, updatedAtMs: Date.now() };
        scheduleCloudFileUpsert(updated);
        return updated;
      }),
    );
  };

  // Context-aware Background LLM Code Autocomplete
  const requestAiCompletion = useCallback(
    async (explicit = false) => {
      if (!activeFile || !editorTextareaRef.current) return;
      const cursor = editorTextareaRef.current.selectionStart ?? activeFile.content.length;
      const { prefix, suffix } = getPrefixAndSuffix(activeFile.content, cursor);
      if (!explicit && prefix.trim().length < 8) return;

      const openFilesContext = files
        .filter((f) => f.type === 'file' && f.id !== activeFile.id)
        .slice(0, 4)
        .map((f) => `// ${f.path}\n${f.content.slice(0, 320)}`)
        .join('\n\n');

      setAiLoading(true);
      setAiError(null);
      try {
        const res = await fetch('/api/ai/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prefix,
            suffix,
            language: activeFile.language,
            filename: activeFile.path,
            recentCommands: cliHistory.slice(-4),
            openFilesContext,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Autocomplete failed');
        }
        if (data.completion) {
          setAiSuggestion(data as AiCompletionResult);
        } else if (explicit) {
          setAiError('No completion available at cursor.');
        }
      } catch (err) {
        if (explicit) {
          setAiError(err instanceof Error ? err.message : 'Autocomplete failed');
        }
      } finally {
        setAiLoading(false);
      }
    },
    [activeFile, cliHistory, files],
  );

  // Automatic background debounce completion while typing on Editor page
  useEffect(() => {
    if (!prefs.aiAutoCompleteEnabled || !activeFile || activePage !== 'editor') return;
    if (!activeFile.content.trim()) return;
    const timer = setTimeout(() => {
      requestAiCompletion(false);
    }, 950);
    return () => clearTimeout(timer);
  }, [activeFile?.content, activeFile?.id, prefs.aiAutoCompleteEnabled, activePage]);

  const handleAcceptAiSuggestion = (textOverride?: string) => {
    const chosenText = textOverride ?? aiSuggestion?.completion;
    if (!chosenText || !activeFile || !editorTextareaRef.current) return;
    const ta = editorTextareaRef.current;
    const start = ta.selectionStart ?? activeFile.content.length;
    const end = ta.selectionEnd ?? start;
    const result = insertTextAtSelection(activeFile.content, start, end, chosenText);
    handleChangeFileContent(activeFile.id, result.value);
    setAiSuggestion(null);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(result.selectionStart, result.selectionEnd);
    });
  };

  // Smart AI CLI query
  const handleAskAiCli = async (prompt: string) => {
    setAiCliBusy(true);
    try {
      const res = await fetch('/api/ai/cli', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          cwd: cwd ? `/home/dev/${cwd}` : '/home/dev',
          filesList: files.map((f) => f.path),
          mode: 'command',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI CLI error');
      }
      setTerminalLines((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          kind: 'ai',
          text: data.explanation || 'Suggested command:',
          suggestedCommand: data.suggestedCommand || '',
        },
      ]);
    } catch (err) {
      setTerminalLines((prev) => [
        ...prev,
        {
          id: `ai_err_${Date.now()}`,
          kind: 'error',
          text: err instanceof Error ? err.message : 'AI CLI failed',
        },
      ]);
    } finally {
      setAiCliBusy(false);
    }
  };

  const handleImportGitHubRepository = async (
    repoInput: string,
    branch?: string,
  ): Promise<string> => {
    const res = await fetch('/api/github/import', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoInput, branch }),
    });
    const data = (await res.json()) as {
      error?: string;
      repo?: {
        owner: string;
        repo: string;
        branch: string;
        isPrivate: boolean;
        htmlUrl: string;
      };
      files?: Array<{ path: string; content: string }>;
      totalEligible?: number;
    };
    if (!res.ok || !data.repo || !Array.isArray(data.files)) {
      throw new Error(data.error || 'Failed to clone GitHub repository.');
    }

    let nextNodes: VirtualNode[] = [];
    for (const entry of data.files) {
      nextNodes = createVirtualNode(nextNodes, entry.path, 'file', entry.content);
    }
    if (nextNodes.length === 0) {
      nextNodes = createVirtualNode([], 'README.md', 'file', `# ${data.repo.owner}/${data.repo.repo}\n`);
    }

    const previousIds = files.map((f) => f.id);
    setFiles(nextNodes);
    setCwd('');
    const firstFile =
      nextNodes.find((n) => n.type === 'file' && /readme|index|main|app/i.test(n.name)) ??
      nextNodes.find((n) => n.type === 'file');
    setOpenTabs(firstFile ? [firstFile.id] : []);
    if (firstFile) {
      updatePrefs((prev) => ({ ...prev, activeFileId: firstFile.id }));
    }

    const nextRepoState: ConnectedGitHubRepo = {
      owner: data.repo.owner,
      repo: data.repo.repo,
      branch: data.repo.branch,
      htmlUrl: data.repo.htmlUrl,
      isPrivate: data.repo.isPrivate,
      lastSyncedAt: new Date().toLocaleTimeString(),
    };
    setConnectedRepo(nextRepoState);

    if (canCloudSync && user) {
      previousIds.forEach((id) => deleteCloudFile(user.uid, id).catch(() => {}));
      nextNodes.forEach((n) => upsertCloudFile(user.uid, n).catch(() => {}));
    }

    const totalMsg =
      data.totalEligible && data.totalEligible > data.files.length
        ? ` (imported ${data.files.length} of ${data.totalEligible} files)`
        : ` (${data.files.length} files)`;
    return `Cloned ${data.repo.owner}/${data.repo.repo} @ ${data.repo.branch}${totalMsg}`;
  };

  const handlePushGitHubRepository = async (commitMessage: string): Promise<string> => {
    if (!connectedRepo) {
      throw new Error('No GitHub repository linked. Clone or select a repository first.');
    }
    const workspaceFiles = files
      .filter((f) => f.type === 'file')
      .map((f) => ({ path: f.path, content: f.content }));
    const res = await fetch('/api/github/push', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: connectedRepo.owner,
        repo: connectedRepo.repo,
        branch: connectedRepo.branch,
        message: commitMessage,
        files: workspaceFiles,
      }),
    });
    const data = (await res.json()) as {
      error?: string;
      commitSha?: string;
      filesCount?: number;
    };
    if (!res.ok || !data.commitSha) {
      throw new Error(data.error || 'GitHub push failed.');
    }
    setConnectedRepo((prev) =>
      prev ? { ...prev, lastSyncedAt: new Date().toLocaleTimeString() } : prev,
    );
    return `Pushed ${data.filesCount ?? workspaceFiles.length} files to ${connectedRepo.owner}/${connectedRepo.repo} (${data.commitSha.slice(0, 7)})`;
  };

  const handleSubmitCommand = (rawCmd: string) => {
    const promptPath = cwd ? `opeclax-sandbox/${cwd}` : 'opeclax-sandbox';
    const result = executeShellCommand(rawCmd, cwd, files);

    setCliHistory((prev) => [...prev.slice(-49), rawCmd]);
    setHistoryCursor(-1);
    setCliInput('');

    if (result.clearTerminal) {
      setTerminalLines([]);
      return;
    }

    const inputEntry: TerminalLine = {
      id: `in_${Date.now()}_${Math.random()}`,
      kind: 'input',
      text: rawCmd,
      promptPath,
    };

    const outputEntries: TerminalLine[] = result.outputs.map((out, idx) => ({
      id: `out_${Date.now()}_${idx}`,
      kind: out.kind,
      text: out.text,
    }));

    setTerminalLines((prev) => [...prev, inputEntry, ...outputEntries]);
    setCwd(result.nextCwd);

    if (result.nextNodes !== files) {
      setFiles(result.nextNodes);
      if (canCloudSync && user) {
        result.nextNodes.forEach((n) => {
          const old = files.find((o) => o.id === n.id);
          if (!old || old.content !== n.content || old.path !== n.path) {
            upsertCloudFile(user.uid, n).catch(() => {});
          }
        });
        files.forEach((old) => {
          if (!result.nextNodes.some((n) => n.id === old.id)) {
            deleteCloudFile(user.uid, old.id).catch(() => {});
          }
        });
      }
    }

    if (result.openFileId) {
      handleOpenFileInEditor(result.openFileId);
    }
    if (result.setThemeMode) {
      updatePrefs((prev) => ({
        ...prev,
        themeMode: result.setThemeMode!,
        languageThemes: getDefaultLanguageThemes(result.setThemeMode!),
      }));
    }
    if (result.triggerSync && canCloudSync && user) {
      Promise.all(files.map((f) => upsertCloudFile(user.uid, f)))
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toLocaleTimeString());
        })
        .catch(() => {});
    }
    if (result.gitAction) {
      const action = result.gitAction;
      if (action.type === 'status') {
        setTerminalLines((prev) => [
          ...prev,
          {
            id: `git_st_${Date.now()}`,
            kind: 'info',
            text: connectedRepo
              ? `Linked remote: ${connectedRepo.owner}/${connectedRepo.repo} (branch ${connectedRepo.branch})`
              : "No GitHub repository linked. Run 'git clone owner/repo' or open the GitHub tab.",
          },
        ]);
      } else if (action.type === 'clone') {
        handleImportGitHubRepository(action.target, action.branch)
          .then((msg) =>
            setTerminalLines((prev) => [
              ...prev,
              { id: `git_ok_${Date.now()}`, kind: 'output', text: msg },
            ]),
          )
          .catch((err) =>
            setTerminalLines((prev) => [
              ...prev,
              {
                id: `git_err_${Date.now()}`,
                kind: 'error',
                text: err instanceof Error ? err.message : 'Git clone failed',
              },
            ]),
          );
      } else if (action.type === 'pull') {
        if (!connectedRepo) {
          setTerminalLines((prev) => [
            ...prev,
            {
              id: `git_pull_err_${Date.now()}`,
              kind: 'error',
              text: "No GitHub repo linked. Run 'git clone owner/repo' first.",
            },
          ]);
        } else {
          handleImportGitHubRepository(
            `${connectedRepo.owner}/${connectedRepo.repo}`,
            connectedRepo.branch,
          )
            .then((msg) =>
              setTerminalLines((prev) => [
                ...prev,
                { id: `git_pull_ok_${Date.now()}`, kind: 'output', text: msg },
              ]),
            )
            .catch((err) =>
              setTerminalLines((prev) => [
                ...prev,
                {
                  id: `git_pull_e_${Date.now()}`,
                  kind: 'error',
                  text: err instanceof Error ? err.message : 'Git pull failed',
                },
              ]),
            );
        }
      } else if (action.type === 'push') {
        handlePushGitHubRepository(action.message)
          .then((msg) =>
            setTerminalLines((prev) => [
              ...prev,
              { id: `git_push_ok_${Date.now()}`, kind: 'output', text: msg },
            ]),
          )
          .catch((err) =>
            setTerminalLines((prev) => [
              ...prev,
              {
                id: `git_push_err_${Date.now()}`,
                kind: 'error',
                text: err instanceof Error ? err.message : 'Git push failed',
              },
            ]),
          );
      }
    }
    if (result.aiPrompt) {
      handleAskAiCli(result.aiPrompt);
    }
  };

  const handleRunFile = (fileId: string) => {
    const target = files.find((f) => f.id === fileId && f.type === 'file');
    if (!target) return;
    setActivePage('terminal');
    if (target.language === 'python') {
      handleSubmitCommand(`python ${target.path}`);
    } else if (target.language === 'typescript' || target.language === 'javascript') {
      handleSubmitCommand(`node ${target.path}`);
    } else {
      handleSubmitCommand(`cat ${target.path}`);
    }
  };

  const handleShortcutPress = (shortcut: ToolbarShortcut) => {
    if (shortcut.type === 'ctrl') {
      setCtrlActive((prev) => !prev);
      setAltActive(false);
      return;
    }
    if (shortcut.type === 'alt') {
      setAltActive((prev) => !prev);
      setCtrlActive(false);
      return;
    }

    const wasCtrl = ctrlActive;
    const wasAlt = altActive;
    if (ctrlActive) setCtrlActive(false);
    if (altActive) setAltActive(false);

    if (shortcut.type === 'command') {
      setActivePage('terminal');
      handleSubmitCommand(shortcut.value);
      return;
    }

    if (shortcut.type === 'ai_complete') {
      if (activeSurface === 'terminal') {
        handleAskAiCli(cliInput.trim() || 'Suggest next command');
      } else {
        requestAiCompletion(true);
      }
      return;
    }

    if (activeSurface === 'terminal') {
      const input = terminalInputRef.current;
      if (shortcut.type === 'tab') {
        setCliInput((prev) => autocompleteCliInput(prev, cwd, files));
        input?.focus();
        return;
      }
      if (
        shortcut.type === 'esc' ||
        shortcut.type === 'ctrl_c' ||
        (wasCtrl && shortcut.label.toLowerCase() === 'c')
      ) {
        if ((shortcut.type === 'ctrl_c' || wasCtrl) && cliInput) {
          setTerminalLines((prev) => [
            ...prev,
            { id: `cc_${Date.now()}`, kind: 'info', text: `${cliInput}^C` },
          ]);
        }
        setCliInput('');
        input?.focus();
        return;
      }
      if (shortcut.type === 'arrow_up') {
        const nextIdx =
          historyCursor === -1 ? cliHistory.length - 1 : Math.max(0, historyCursor - 1);
        if (cliHistory[nextIdx] !== undefined) {
          setHistoryCursor(nextIdx);
          setCliInput(cliHistory[nextIdx]);
        }
        return;
      }
      if (shortcut.type === 'arrow_down') {
        if (historyCursor === -1) return;
        const nextIdx = historyCursor + 1;
        if (nextIdx >= cliHistory.length) {
          setHistoryCursor(-1);
          setCliInput('');
        } else {
          setHistoryCursor(nextIdx);
          setCliInput(cliHistory[nextIdx]);
        }
        return;
      }
      if (shortcut.type === 'arrow_left' || shortcut.type === 'arrow_right') {
        const cur = input?.selectionStart ?? cliInput.length;
        const nextPos =
          shortcut.type === 'arrow_left'
            ? Math.max(0, cur - 1)
            : Math.min(cliInput.length, cur + 1);
        requestAnimationFrame(() => {
          input?.focus();
          input?.setSelectionRange(nextPos, nextPos);
        });
        return;
      }
      if (shortcut.type === 'insert' || shortcut.type === 'pair') {
        const start = input?.selectionStart ?? cliInput.length;
        const end = input?.selectionEnd ?? cliInput.length;
        const edited = insertTextAtSelection(
          cliInput,
          start,
          end,
          shortcut.value,
          shortcut.closeValue,
        );
        setCliInput(edited.value);
        requestAnimationFrame(() => {
          input?.focus();
          input?.setSelectionRange(edited.selectionStart, edited.selectionEnd);
        });
      }
      return;
    }

    // Active surface: Editor
    if (!activeFile || !editorTextareaRef.current) return;
    const ta = editorTextareaRef.current;
    const start = ta.selectionStart ?? editorSelection.start;
    const end = ta.selectionEnd ?? editorSelection.end;

    if (shortcut.type === 'esc') {
      if (aiSuggestion) {
        setAiSuggestion(null);
      } else {
        ta.setSelectionRange(end, end);
      }
      ta.focus();
      return;
    }

    if (shortcut.type === 'tab') {
      if (aiSuggestion) {
        handleAcceptAiSuggestion();
        return;
      }
      const res = applyTabIndent(activeFile.content, start, end, '  ');
      handleChangeFileContent(activeFile.id, res.value);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(res.selectionStart, res.selectionEnd);
      });
      return;
    }

    if (shortcut.type === 'arrow_left' || shortcut.type === 'arrow_right') {
      const dir = shortcut.type === 'arrow_left' ? -1 : 1;
      const moved = wasCtrl
        ? moveToLineBoundary(activeFile.content, start, dir === -1 ? 'start' : 'end')
        : wasAlt
          ? moveCursorByWord(activeFile.content, start, dir)
          : moveCursorHorizontal(activeFile.content, start, dir);
      ta.focus();
      ta.setSelectionRange(moved.selectionStart, moved.selectionEnd);
      return;
    }

    if (shortcut.type === 'arrow_up' || shortcut.type === 'arrow_down') {
      const moved = moveCursorVertical(
        activeFile.content,
        start,
        shortcut.type === 'arrow_up' ? -1 : 1,
      );
      ta.focus();
      ta.setSelectionRange(moved.selectionStart, moved.selectionEnd);
      return;
    }

    if (shortcut.type === 'insert' || shortcut.type === 'pair') {
      const edited = insertTextAtSelection(
        activeFile.content,
        start,
        end,
        shortcut.value,
        shortcut.closeValue,
      );
      handleChangeFileContent(activeFile.id, edited.value);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(edited.selectionStart, edited.selectionEnd);
      });
    }
  };

  const handleToggleThemeMode = () => {
    const nextMode: ThemeMode = prefs.themeMode === 'dark' ? 'light' : 'dark';
    updatePrefs((prev) => ({
      ...prev,
      themeMode: nextMode,
      languageThemes: getDefaultLanguageThemes(nextMode),
    }));
  };

  const handleUpdateLanguagePalette = (lang: LanguageId, palette: LanguageColorPalette) => {
    updatePrefs((prev) => ({
      ...prev,
      languageThemes: {
        ...prev.languageThemes,
        [lang]: palette,
      },
    }));
  };

  const handleApplyPresetToAll = (mode: ThemeMode, partialPalette: Partial<LanguageColorPalette>) => {
    const base = getDefaultLanguageThemes(mode);
    const merged = Object.fromEntries(
      Object.entries(base).map(([lang, pal]) => [lang, { ...pal, ...partialPalette }]),
    ) as LanguageThemesMap;
    updatePrefs((prev) => ({
      ...prev,
      themeMode: mode,
      languageThemes: merged,
    }));
  };

  const handleForceSync = async () => {
    if (!canCloudSync || !user) return;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await saveCloudPreferences(user.uid, prefs);
      await Promise.all(files.map((f) => upsertCloudFile(user.uid, f)));
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const navPages: { id: AppPage; label: string }[] = [
    { id: 'terminal', label: 'Terminal' },
    { id: 'editor', label: 'Editor' },
    { id: 'files', label: 'Files' },
    { id: 'github', label: 'GitHub' },
    { id: 'themes', label: 'Themes' },
    { id: 'shortcuts', label: 'Shortcuts' },
  ];

  const isAuthenticated = Boolean(user || githubAuth.connected);

  if (!workspaceEntered && !isAuthenticated) {
    return (
      <LoginScreen
        themeMode={prefs.themeMode}
        githubConfigured={githubAuth.configured}
        githubConnecting={githubConnecting}
        googleLoading={loginGoogleLoading}
        emailLoading={loginEmailLoading}
        authError={loginError}
        onToggleTheme={handleToggleThemeMode}
        onEmailSignIn={handleEmailLogin}
        onGitHubLogin={handleConnectGitHub}
        onGoogleLogin={handleGoogleLogin}
        onContinueLocal={() => {
          setLoginError(null);
          setWorkspaceEntered(true);
        }}
      />
    );
  }

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-white dark:bg-black text-neutral-950 dark:text-neutral-100">
      {/* Top Bar Contract: 3 clean zones with 100% sharp square borders */}
      <header className="h-12 px-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#060606] vercel-gloss flex items-center justify-between gap-4 shrink-0">
        {/* Zone 1: Brand Wordmark */}
        <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
          iTermux
        </span>

        {/* Zone 2: Standalone App Page Links */}
        <nav
          aria-label="App pages"
          className="hidden md:flex items-center gap-6 text-xs font-medium text-neutral-500 dark:text-neutral-400"
        >
          {navPages.map((page) => {
            const isActive = activePage === page.id;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => setActivePage(page.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-black dark:text-white underline underline-offset-4'
                    : 'hover:text-black dark:hover:text-white'
                }`}
              >
                {page.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + 1 Primary Cloud Sync Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleThemeMode}
            aria-label={prefs.themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-w-[38px] min-h-[38px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            {prefs.themeMode === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setCloudModalOpen(true)}
            className="px-3.5 min-h-[38px] text-xs font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>
              {canCloudSync
                ? 'Synced'
                : user
                  ? 'Verify Email'
                  : githubAuth.user
                    ? `@${githubAuth.user.login}`
                    : 'Cloud Sync'}
            </span>
          </button>
        </div>
      </header>

      {/* Active Standalone Page Content */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {activePage === 'editor' && (
          <>
            {openTabs.length > 0 && (
              <div
                role="tablist"
                aria-label="Open files"
                className="flex items-center border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] overflow-x-auto no-scrollbar shrink-0"
              >
                {openTabs.map((tabId) => {
                  const f = files.find((n) => n.id === tabId);
                  if (!f) return null;
                  const isSelected = f.id === activeFile?.id;
                  return (
                    <div
                      key={f.id}
                      className={`flex items-center gap-1 pl-3.5 pr-1.5 py-1.5 border-r border-neutral-200 dark:border-neutral-800 text-xs shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-white dark:bg-black text-black dark:text-white font-medium'
                          : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleOpenFileInEditor(f.id)}
                        className="whitespace-nowrap py-0.5"
                      >
                        {f.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloseTab(f.id)}
                        aria-label={`Close ${f.name}`}
                        className="p-1 rounded-none hover:bg-neutral-200 dark:hover:bg-neutral-800"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <section aria-label="Code editor page" className="flex-1 min-w-0 min-h-0 flex flex-col">
              <CodeEditor
                file={activeFile}
                palette={activePalette}
                fontSize={prefs.fontSize}
                aiSuggestion={aiSuggestion}
                aiLoading={aiLoading}
                aiError={aiError}
                textareaRef={editorTextareaRef}
                clipboardBuffer={clipboardBuffer}
                onUpdateClipboardBuffer={setClipboardBuffer}
                onChangeContent={handleChangeFileContent}
                onFocusSurface={() => {}}
                onTriggerAiComplete={() => requestAiCompletion(true)}
                onAcceptAiSuggestion={handleAcceptAiSuggestion}
                onDismissAiSuggestion={() => {
                  setAiSuggestion(null);
                  setAiError(null);
                }}
                onRunActiveFile={() => activeFile && handleRunFile(activeFile.id)}
                onSelectionChange={(start, end) => setEditorSelection({ start, end })}
              />
            </section>
          </>
        )}

        {activePage === 'terminal' && (
          <section aria-label="Terminal app page" className="flex-1 min-w-0 min-h-0 flex flex-col">
            <TerminalPane
              lines={terminalLines}
              cwd={cwd}
              inputValue={cliInput}
              fontSize={prefs.fontSize}
              aiBusy={aiCliBusy}
              inputRef={terminalInputRef}
              onChangeInput={setCliInput}
              onSubmitCommand={handleSubmitCommand}
              onTabComplete={() => setCliInput((prev) => autocompleteCliInput(prev, cwd, files))}
              onHistoryNav={(dir) => {
                if (dir === -1) {
                  const nextIdx =
                    historyCursor === -1 ? cliHistory.length - 1 : Math.max(0, historyCursor - 1);
                  if (cliHistory[nextIdx] !== undefined) {
                    setHistoryCursor(nextIdx);
                    setCliInput(cliHistory[nextIdx]);
                  }
                } else if (historyCursor !== -1) {
                  const nextIdx = historyCursor + 1;
                  if (nextIdx >= cliHistory.length) {
                    setHistoryCursor(-1);
                    setCliInput('');
                  } else {
                    setHistoryCursor(nextIdx);
                    setCliInput(cliHistory[nextIdx]);
                  }
                }
              }}
              onClearTerminal={() => setTerminalLines([])}
              onFocusSurface={() => {}}
              onAskAiCli={handleAskAiCli}
              onUpdateClipboardBuffer={setClipboardBuffer}
            />
          </section>
        )}

        {activePage === 'files' && (
          <FilesPage
            nodes={files}
            activeFileId={activeFile?.id ?? ''}
            onOpenFile={handleOpenFileInEditor}
            onRunFile={handleRunFile}
            onCreateNode={handleCreateNode}
            onRenameNode={handleRenameNode}
            onDeleteNode={handleDeleteNode}
          />
        )}

        {activePage === 'github' && (
          <GitHubPage
            authStatus={githubAuth}
            connecting={githubConnecting}
            authError={githubAuthError}
            repos={githubRepos}
            reposLoading={githubReposLoading}
            connectedRepo={connectedRepo}
            workspaceFilesCount={files.filter((f) => f.type === 'file').length}
            onConnectGitHub={handleConnectGitHub}
            onDisconnectGitHub={handleDisconnectGitHub}
            onRefreshRepos={() => loadGitHubAuthAndRepos(false)}
            onImportRepository={handleImportGitHubRepository}
            onPushRepository={handlePushGitHubRepository}
            onUnlinkRepository={() => setConnectedRepo(null)}
            onOpenFilesTab={() => setActivePage('files')}
          />
        )}

        {activePage === 'themes' && (
          <ThemesPage
            themeMode={prefs.themeMode}
            fontSize={prefs.fontSize}
            aiAutoCompleteEnabled={prefs.aiAutoCompleteEnabled}
            languageThemes={prefs.languageThemes}
            initialLanguage={activeFile?.language ?? 'typescript'}
            onChangeThemeMode={(mode) =>
              updatePrefs((prev) => ({
                ...prev,
                themeMode: mode,
                languageThemes: getDefaultLanguageThemes(mode),
              }))
            }
            onChangeFontSize={(size) => updatePrefs((prev) => ({ ...prev, fontSize: size }))}
            onToggleAiAutoComplete={(enabled) =>
              updatePrefs((prev) => ({ ...prev, aiAutoCompleteEnabled: enabled }))
            }
            onUpdateLanguagePalette={handleUpdateLanguagePalette}
            onApplyPresetToAll={handleApplyPresetToAll}
            onResetAllThemes={(mode) =>
              updatePrefs((prev) => ({
                ...prev,
                languageThemes: getDefaultLanguageThemes(mode),
              }))
            }
          />
        )}

        {activePage === 'shortcuts' && (
          <ShortcutsPage
            shortcuts={prefs.toolbarShortcuts}
            onUpdateShortcuts={(next) =>
              updatePrefs((prev) => ({ ...prev, toolbarShortcuts: next }))
            }
          />
        )}

        {/* Custom iOS Virtual-Keyboard Toolbar (active on Terminal & Editor pages) */}
        {(activePage === 'editor' || activePage === 'terminal') && (
          <QuickToolbar
            shortcuts={prefs.toolbarShortcuts}
            activeSurface={activeSurface}
            ctrlActive={ctrlActive}
            altActive={altActive}
            keyboardOffsetPx={keyboardOffsetPx}
            onPressShortcut={handleShortcutPress}
            onOpenCustomizer={() => setActivePage('shortcuts')}
          />
        )}
      </main>

      {/* Mobile Portrait Thumb Bar across standalone pages (hidden when virtual keyboard is active) */}
      {keyboardOffsetPx === 0 && (
        <nav
          aria-label="Mobile page navigation"
          className="md:hidden h-14 pb-safe border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#060606] grid grid-cols-6 shrink-0"
        >
          <button
            type="button"
            onClick={() => setActivePage('terminal')}
            aria-current={activePage === 'terminal' ? 'page' : undefined}
            className={`rounded-none border-r border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              activePage === 'terminal'
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <TerminalIcon className="w-4 h-4" />
            <span>Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('editor')}
            aria-current={activePage === 'editor' ? 'page' : undefined}
            className={`rounded-none border-r border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              activePage === 'editor'
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>Editor</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('files')}
            aria-current={activePage === 'files' ? 'page' : undefined}
            className={`rounded-none border-r border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              activePage === 'files'
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>Files</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('github')}
            aria-current={activePage === 'github' ? 'page' : undefined}
            className={`rounded-none border-r border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              activePage === 'github'
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>GitHub</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('themes')}
            aria-current={activePage === 'themes' ? 'page' : undefined}
            className={`rounded-none border-r border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              activePage === 'themes'
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>Themes</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('shortcuts')}
            aria-current={activePage === 'shortcuts' ? 'page' : undefined}
            className={`rounded-none flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              activePage === 'shortcuts'
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            <span>Keys</span>
          </button>
        </nav>
      )}

      <CloudSyncModal
        isOpen={cloudModalOpen}
        user={user}
        emailVerified={canCloudSync}
        githubLogin={githubAuth.user?.login ?? null}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setCloudModalOpen(false)}
        onSignIn={() => {
          setSyncError(null);
          signInWithGoogleCloud().catch((err) =>
            setSyncError(formatFirebaseAuthError(err)),
          );
        }}
        onSignOut={() => {
          handleSignOutAll();
        }}
        onForceSync={handleForceSync}
        onResendVerification={resendVerificationEmail}
        onRefreshVerification={async () => {
          const verified = await refreshCurrentUser();
          setEmailVerified(verified);
        }}
        onReturnToLogin={() => {
          handleSignOutAll();
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <IdeWorkspace />
      <SpeedInsights />
      <Analytics />
    </ErrorBoundary>
  );
}
