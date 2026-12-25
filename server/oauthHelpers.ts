import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

export interface SessionEntry {
  accessToken: string;
  login: string;
  avatarUrl: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveSessionEntry(
  sessionId: string,
  data: { accessToken: string; login: string; avatarUrl: string },
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    accessToken: data.accessToken,
    login: data.login,
    avatarUrl: data.avatarUrl,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getSessionEntry(sessionId: string | undefined): SessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteSessionEntry(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'GitHub connected successfully. This window will close automatically.'
    : 'GitHub authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>GitHub OAuth Callback</title></head>
  <body style="background:#000;color:#fff;font-family:sans-serif;padding:24px;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

const VALID_GITHUB_SEGMENT = /^[A-Za-z0-9._-]+$/;

export function parseGitHubRepoInput(
  rawInput: string,
): { owner: string; repo: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let pathPart = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() !== 'github.com') return null;
      pathPart = parsed.pathname.replace(/^\/+/, '');
    } catch {
      return null;
    }
  } else {
    pathPart = pathPart.replace(/^github\.com\//i, '').replace(/^\/+/, '');
  }

  const segments = pathPart.split('/').filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  if (
    !owner ||
    !repo ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..' ||
    !VALID_GITHUB_SEGMENT.test(owner) ||
    !VALID_GITHUB_SEGMENT.test(repo)
  ) {
    return null;
  }

  return { owner, repo };
}

export function isSafeWorkspaceRelPath(filePath: string): boolean {
  if (!filePath || filePath.startsWith('/') || filePath.includes('\\')) return false;
  const parts = filePath.split('/');
  return parts.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..' && seg !== '.git');
}

export function isGitHubAppClientId(clientId: string, appSlug?: string): boolean {
  if (appSlug && appSlug.trim().length > 0) return true;
  return /^Iv/i.test(clientId.trim());
}

