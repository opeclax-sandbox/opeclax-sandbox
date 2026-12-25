import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionEntry,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  isGitHubAppClientId,
  isSafeWorkspaceRelPath,
  parseGitHubRepoInput,
  renderOAuthCallbackHtml,
  saveSessionEntry,
} from './server/oauthHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_SCOPE = 'repo read:user';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

const SKIPPED_IMPORT_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.venv',
  '__pycache__',
]);

const TEXT_OR_CODE_EXTS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'sh',
  'bash',
  'zsh',
  'json',
  'md',
  'mdx',
  'css',
  'scss',
  'html',
  'htm',
  'yml',
  'yaml',
  'toml',
  'txt',
  'env',
  'gitignore',
  'sql',
  'go',
  'rs',
]);

function shouldImportGitHubFile(filePath: string, size?: number): boolean {
  if (!isSafeWorkspaceRelPath(filePath)) return false;
  if (typeof size === 'number' && size > 100_000) return false;
  const parts = filePath.split('/');
  if (parts.some((p) => SKIPPED_IMPORT_DIRS.has(p))) return false;
  const baseName = parts[parts.length - 1] ?? '';
  if (baseName === 'package-lock.json' || baseName === 'yarn.lock' || baseName === 'pnpm-lock.yaml') {
    return false;
  }
  if (!baseName.includes('.')) {
    return ['README', 'LICENSE', 'Dockerfile', 'Makefile'].includes(baseName);
  }
  const ext = baseName.split('.').pop()?.toLowerCase() ?? '';
  return TEXT_OR_CODE_EXTS.has(ext);
}

function getGitHubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'iTermux-IDE',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  // Trust Nginx TLS proxy so Secure + SameSite=None cookies are emitted cleanly inside iframe
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  function getGitHubAppCredentials() {
    const clientId = (
      process.env['GITHUB_CLIENT_ID'] ||
      process.env['GITHUB_APP_CLIENT_ID'] ||
      ''
    ).trim();
    const clientSecret = (
      process.env['GITHUB_CLIENT_SECRET'] ||
      process.env['GITHUB_APP_CLIENT_SECRET'] ||
      ''
    ).trim();
    const appSlug = (process.env['GITHUB_APP_SLUG'] || '').trim();
    return { clientId, clientSecret, appSlug };
  }

  // --- GitHub App / OAuth 2.0 Popup Routes ---
  app.get('/api/auth/url', (_req, res) => {
    const { clientId, appSlug } = getGitHubAppCredentials();
    if (!clientId) {
      res.status(400).json({
        error: 'GITHUB_CLIENT_ID (or GITHUB_APP_CLIENT_ID) is not configured in Settings > Secrets.',
        needsConfig: true,
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      state,
    });
    if (!isGitHubAppClientId(clientId, appSlug)) {
      params.set('response_type', 'code');
      params.set('scope', GITHUB_SCOPE);
    }
    res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
      return;
    }

    try {
      const { clientId, clientSecret } = getGitHubAppCredentials();
      const tokenResp = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const userResp = await fetch('https://api.github.com/user', {
        headers: getGitHubHeaders(tokenData.access_token),
      });
      const userData = (await userResp.json()) as { login?: string; avatar_url?: string };

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionEntry(sessionId, {
        accessToken: tokenData.access_token,
        login: userData.login || 'github-user',
        avatarUrl: userData.avatar_url || '',
      });

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
    }
  });

  app.get('/api/auth/status', (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);
    const { clientId, clientSecret, appSlug } = getGitHubAppCredentials();
    res.json({
      connected: Boolean(session),
      configured: Boolean(clientId && clientSecret),
      appSlug: appSlug || undefined,
      user: session ? { login: session.login, avatarUrl: session.avatarUrl } : null,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionEntry(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  // --- GitHub Repository API Proxy Routes ---
  app.get('/api/github/repos', async (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);
    if (!session) {
      res.status(401).json({ error: 'Connect your GitHub account first.' });
      return;
    }

    try {
      type GitHubApiRepo = {
        id: number;
        full_name: string;
        name: string;
        owner: { login: string };
        description: string | null;
        private: boolean;
        default_branch: string;
        updated_at: string;
        language: string | null;
        html_url: string;
      };

      const repoMap = new Map<number, GitHubApiRepo>();

      const ghResp = await fetch(
        'https://api.github.com/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator,organization_member',
        { headers: getGitHubHeaders(session.accessToken) },
      );
      if (ghResp.ok) {
        const userRepos = (await ghResp.json()) as GitHubApiRepo[];
        for (const r of userRepos) repoMap.set(r.id, r);
      }

      // Also query GitHub App user-accessible installations for fine-grained App repo grants
      const instResp = await fetch('https://api.github.com/user/installations?per_page=10', {
        headers: getGitHubHeaders(session.accessToken),
      });
      if (instResp.ok) {
        const instData = (await instResp.json()) as {
          installations?: Array<{ id: number }>;
        };
        const installations = (instData.installations ?? []).slice(0, 5);
        await Promise.all(
          installations.map(async (inst) => {
            const instReposResp = await fetch(
              `https://api.github.com/user/installations/${inst.id}/repositories?per_page=30`,
              { headers: getGitHubHeaders(session.accessToken) },
            );
            if (!instReposResp.ok) return;
            const instReposJson = (await instReposResp.json()) as {
              repositories?: GitHubApiRepo[];
            };
            for (const r of instReposJson.repositories ?? []) {
              repoMap.set(r.id, r);
            }
          }),
        );
      } else if (!ghResp.ok) {
        const msg = await ghResp.text();
        res.status(ghResp.status).json({ error: `GitHub API error: ${msg.slice(0, 180)}` });
        return;
      }

      const repos = Array.from(repoMap.values()).sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
      );

      res.json({
        repos: repos.map((r) => ({
          id: r.id,
          fullName: r.full_name,
          owner: r.owner.login,
          name: r.name,
          description: r.description || '',
          isPrivate: r.private,
          defaultBranch: r.default_branch,
          updatedAt: r.updated_at,
          language: r.language || 'plaintext',
          htmlUrl: r.html_url,
        })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list GitHub repositories.',
      });
    }
  });

  app.post('/api/github/import', async (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);
    if (session && !isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }

    const { repoInput, branch } = req.body ?? {};
    if (typeof repoInput !== 'string') {
      res.status(400).json({ error: 'Repository URL or owner/repo is required.' });
      return;
    }
    const parsedRepo = parseGitHubRepoInput(repoInput);
    if (!parsedRepo) {
      res.status(400).json({ error: 'Invalid GitHub repository format. Use owner/repo or github.com URL.' });
      return;
    }

    const { owner, repo } = parsedRepo;
    const headers = getGitHubHeaders(session?.accessToken);

    try {
      const repoMetaResp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers,
      });
      if (!repoMetaResp.ok) {
        const errBody = (await repoMetaResp.json().catch(() => ({}))) as { message?: string };
        res.status(repoMetaResp.status).json({
          error:
            errBody.message ||
            `Could not access ${owner}/${repo}. Connect GitHub OAuth for private repositories.`,
        });
        return;
      }

      const repoMeta = (await repoMetaResp.json()) as {
        default_branch: string;
        private: boolean;
        html_url: string;
      };
      const targetBranch =
        typeof branch === 'string' && /^[A-Za-z0-9._/-]+$/.test(branch.trim())
          ? branch.trim()
          : repoMeta.default_branch;

      const treeResp = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
        { headers },
      );
      if (!treeResp.ok) {
        res.status(treeResp.status).json({ error: `Failed to read tree for branch ${targetBranch}.` });
        return;
      }

      const treeData = (await treeResp.json()) as {
        tree: Array<{ path: string; type: string; sha: string; size?: number }>;
      };

      const candidateBlobs = (treeData.tree || [])
        .filter((item) => item.type === 'blob' && shouldImportGitHubFile(item.path, item.size))
        .slice(0, 30);

      const importedFiles: Array<{ path: string; content: string }> = [];
      for (let i = 0; i < candidateBlobs.length; i += 6) {
        const chunk = candidateBlobs.slice(i, i + 6);
        const results = await Promise.all(
          chunk.map(async (item) => {
            const blobResp = await fetch(
              `https://api.github.com/repos/${owner}/${repo}/git/blobs/${item.sha}`,
              { headers },
            );
            if (!blobResp.ok) return null;
            const blobJson = (await blobResp.json()) as { content?: string; encoding?: string };
            if (!blobJson.content) return null;
            const decoded =
              blobJson.encoding === 'base64'
                ? Buffer.from(blobJson.content.replace(/\n/g, ''), 'base64').toString('utf8')
                : blobJson.content;
            if (decoded.includes('\u0000')) return null;
            return { path: item.path, content: decoded };
          }),
        );
        for (const r of results) {
          if (r) importedFiles.push(r);
        }
      }

      res.json({
        repo: {
          owner,
          repo,
          branch: targetBranch,
          defaultBranch: repoMeta.default_branch,
          isPrivate: repoMeta.private,
          htmlUrl: repoMeta.html_url,
        },
        files: importedFiles,
        totalEligible: (treeData.tree || []).filter(
          (item) => item.type === 'blob' && shouldImportGitHubFile(item.path, item.size),
        ).length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to clone repository files.',
      });
    }
  });

  app.post('/api/github/push', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getSessionEntry(sid);
    if (!session) {
      res.status(401).json({ error: 'Connect your GitHub account with OAuth before pushing.' });
      return;
    }

    const { owner, repo, branch, message, files } = req.body ?? {};
    const parsedRepo =
      typeof owner === 'string' && typeof repo === 'string'
        ? parseGitHubRepoInput(`${owner}/${repo}`)
        : null;
    if (
      !parsedRepo ||
      typeof branch !== 'string' ||
      !/^[A-Za-z0-9._/-]+$/.test(branch) ||
      typeof message !== 'string' ||
      !message.trim() ||
      !Array.isArray(files) ||
      files.length === 0
    ) {
      res.status(400).json({ error: 'Valid owner, repo, branch, commit message, and files are required.' });
      return;
    }

    const cleanFiles = files
      .filter(
        (f): f is { path: string; content: string } =>
          Boolean(f) &&
          typeof f.path === 'string' &&
          typeof f.content === 'string' &&
          isSafeWorkspaceRelPath(f.path),
      )
      .slice(0, 60);

    if (cleanFiles.length === 0) {
      res.status(400).json({ error: 'No valid workspace files to commit.' });
      return;
    }

    const headers = getGitHubHeaders(session.accessToken);
    const repoSlug = `${parsedRepo.owner}/${parsedRepo.repo}`;

    try {
      const refResp = await fetch(
        `https://api.github.com/repos/${repoSlug}/git/ref/heads/${encodeURIComponent(branch)}`,
        { headers },
      );
      if (!refResp.ok) {
        const errData = (await refResp.json().catch(() => ({}))) as { message?: string };
        res.status(refResp.status).json({
          error: errData.message || `Branch ${branch} not found on ${repoSlug}.`,
        });
        return;
      }
      const refData = (await refResp.json()) as { object: { sha: string } };
      const parentCommitSha = refData.object.sha;

      const commitResp = await fetch(
        `https://api.github.com/repos/${repoSlug}/git/commits/${parentCommitSha}`,
        { headers },
      );
      if (!commitResp.ok) {
        res.status(commitResp.status).json({ error: 'Failed to read parent commit.' });
        return;
      }
      const commitData = (await commitResp.json()) as { tree: { sha: string } };
      const baseTreeSha = commitData.tree.sha;

      const treeEntries: Array<{ path: string; mode: string; type: string; sha: string }> = [];
      for (const file of cleanFiles) {
        const blobResp = await fetch(`https://api.github.com/repos/${repoSlug}/git/blobs`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: file.content, encoding: 'utf-8' }),
        });
        if (!blobResp.ok) {
          throw new Error(`Failed creating blob for ${file.path}`);
        }
        const blob = (await blobResp.json()) as { sha: string };
        treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
      }

      const newTreeResp = await fetch(`https://api.github.com/repos/${repoSlug}/git/trees`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
      });
      if (!newTreeResp.ok) {
        throw new Error('Failed creating git tree on GitHub.');
      }
      const newTree = (await newTreeResp.json()) as { sha: string };

      const newCommitResp = await fetch(`https://api.github.com/repos/${repoSlug}/git/commits`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: message.trim().slice(0, 200),
          tree: newTree.sha,
          parents: [parentCommitSha],
        }),
      });
      if (!newCommitResp.ok) {
        throw new Error('Failed creating git commit on GitHub.');
      }
      const createdCommit = (await newCommitResp.json()) as { sha: string; html_url: string };

      const updateRefResp = await fetch(
        `https://api.github.com/repos/${repoSlug}/git/refs/heads/${encodeURIComponent(branch)}`,
        {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ sha: createdCommit.sha }),
        },
      );
      if (!updateRefResp.ok) {
        const errData = (await updateRefResp.json().catch(() => ({}))) as { message?: string };
        throw new Error(errData.message || 'Failed updating branch reference.');
      }

      res.json({
        ok: true,
        commitSha: createdCommit.sha,
        htmlUrl: createdCommit.html_url,
        filesCount: cleanFiles.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'GitHub push failed.',
      });
    }
  });

  // --- Background LLM Smart Code Autocomplete ---
  app.post('/api/ai/complete', async (req, res) => {
    try {
      const { prefix, suffix, language, filename, recentCommands, openFilesContext } = req.body ?? {};
      if (typeof prefix !== 'string' || typeof language !== 'string') {
        res.status(400).json({ error: 'Invalid completion payload.' });
        return;
      }

      const trimmedPrefix = prefix.slice(-4500);
      const trimmedSuffix = typeof suffix === 'string' ? suffix.slice(0, 1200) : '';
      const safeFile = typeof filename === 'string' ? filename.slice(0, 120) : 'untitled';
      const cmdHint = Array.isArray(recentCommands)
        ? recentCommands.slice(-5).filter((c) => typeof c === 'string').join('\n')
        : '';
      const workspaceHint = typeof openFilesContext === 'string'
        ? openFilesContext.slice(0, 1500)
        : '';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `File: ${safeFile} (Language: ${language})`,
          workspaceHint ? `Related workspace files:\n${workspaceHint}` : '',
          cmdHint ? `Recent terminal commands:\n${cmdHint}` : '',
          `Code before cursor:\n\`\`\`${language}\n${trimmedPrefix}\n\`\`\``,
          trimmedSuffix ? `Code after cursor:\n\`\`\`${language}\n${trimmedSuffix}\n\`\`\`` : '',
          'Analyze the imports, types, variables, and intent of this file, then provide the exact continuation at the cursor plus up to 2 short alternative completions.',
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an ultra-fast context-aware inline code autocomplete engine for a mobile IDE. Analyze the full surrounding file context (types, imports, naming style, indentation) and return a concise, syntactically valid continuation (1 to 4 lines max) in "completion" without repeating characters already in "Code before cursor" and without markdown fences. Also provide a 3-6 word description in "detail", category in "kind", and up to 2 shorter alternate completions in "alternatives".',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              completion: {
                type: Type.STRING,
                description: 'Exact raw text to insert at the cursor with no markdown fences.',
              },
              detail: {
                type: Type.STRING,
                description: 'Short label describing the completion.',
              },
              kind: {
                type: Type.STRING,
                description: 'Category such as function, statement, block, or command.',
              },
              alternatives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 2 brief alternative completions.',
              },
            },
            required: ['completion', 'detail', 'kind', 'alternatives'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        completion?: string;
        detail?: string;
        kind?: string;
        alternatives?: string[];
      };
      res.json({
        completion: typeof parsed.completion === 'string' ? parsed.completion : '',
        detail: typeof parsed.detail === 'string' ? parsed.detail : 'Suggestion',
        kind: typeof parsed.kind === 'string' ? parsed.kind : 'snippet',
        alternatives: Array.isArray(parsed.alternatives)
          ? parsed.alternatives.filter((a) => typeof a === 'string' && a.trim().length > 0).slice(0, 2)
          : [],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI completion failed.';
      console.error('[AI Complete Error]:', message);
      res.status(500).json({ error: message });
    }
  });

  // --- Smart CLI Assistant Endpoint ---
  app.post('/api/ai/cli', async (req, res) => {
    try {
      const { prompt, cwd, filesList, mode } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      const safeFiles = Array.isArray(filesList)
        ? filesList.slice(0, 40).filter((f) => typeof f === 'string').join(', ')
        : '';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Mode: ${typeof mode === 'string' ? mode : 'command'}`,
          `Current directory: ${typeof cwd === 'string' ? cwd : '/home/dev'}`,
          safeFiles ? `Workspace files: ${safeFiles}` : '',
          `Request: ${prompt.slice(0, 1500)}`,
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an intelligent POSIX/Termux CLI assistant built into a mobile IDE. Respond concisely with a ready-to-run shell command or fix in "suggestedCommand", a brief plain explanation in "explanation" (Vietnamese or English matching the user prompt), and optional code in "codeSnippet".',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedCommand: {
                type: Type.STRING,
                description: 'Runnable shell command or empty string if conceptual.',
              },
              explanation: {
                type: Type.STRING,
                description: 'Concise explanation matching user language.',
              },
              codeSnippet: {
                type: Type.STRING,
                description: 'Optional code snippet if relevant, otherwise empty string.',
              },
            },
            required: ['suggestedCommand', 'explanation', 'codeSnippet'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        suggestedCommand?: string;
        explanation?: string;
        codeSnippet?: string;
      };
      res.json({
        suggestedCommand: typeof parsed.suggestedCommand === 'string' ? parsed.suggestedCommand : '',
        explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
        codeSnippet: typeof parsed.codeSnippet === 'string' ? parsed.codeSnippet : '',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI CLI request failed.';
      console.error('[AI CLI Error]:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env['NODE_ENV'] !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
import "/@vite/env";
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  const noop = () => {};
  return {
    get data() { return data; },
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    decline: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`iTermux IDE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
