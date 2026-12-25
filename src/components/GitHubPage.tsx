import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  GitBranch,
  GitCommitHorizontal,
  Link2,
  LogOut,
  RefreshCw,
  Search,
  Unlink2,
} from 'lucide-react';
import type {
  ConnectedGitHubRepo,
  GitHubAuthStatus,
  GitHubRepoSummary,
} from '../types/ide';

interface GitHubPageProps {
  authStatus: GitHubAuthStatus;
  connecting: boolean;
  authError: string | null;
  repos: GitHubRepoSummary[];
  reposLoading: boolean;
  connectedRepo: ConnectedGitHubRepo | null;
  workspaceFilesCount: number;
  onConnectGitHub: () => void;
  onDisconnectGitHub: () => void;
  onRefreshRepos: () => void;
  onImportRepository: (repoInput: string, branch?: string) => Promise<string>;
  onPushRepository: (commitMessage: string) => Promise<string>;
  onUnlinkRepository: () => void;
  onOpenFilesTab: () => void;
}

export const GitHubPage: React.FC<GitHubPageProps> = ({
  authStatus,
  connecting,
  authError,
  repos,
  reposLoading,
  connectedRepo,
  workspaceFilesCount,
  onConnectGitHub,
  onDisconnectGitHub,
  onRefreshRepos,
  onImportRepository,
  onPushRepository,
  onUnlinkRepository,
  onOpenFilesTab,
}) => {
  const [repoSearch, setRepoSearch] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [linkingRepo, setLinkingRepo] = useState<string | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [pushing, setPushing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleLinkRepo = async (targetRepo: string, branch?: string) => {
    const clean = targetRepo.trim();
    if (!clean) return;
    setActionError(null);
    setStatusBanner(null);
    setLinkingRepo(clean);
    try {
      const summary = await onImportRepository(clean, branch?.trim() || undefined);
      setStatusBanner(summary);
      setRepoInput('');
      setBranchInput('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to link repository.');
    } finally {
      setLinkingRepo(null);
    }
  };

  const handlePush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMessage.trim()) return;
    setActionError(null);
    setStatusBanner(null);
    setPushing(true);
    try {
      const resultMsg = await onPushRepository(commitMessage.trim());
      setStatusBanner(resultMsg);
      setCommitMessage('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to push changes.');
    } finally {
      setPushing(false);
    }
  };

  const filteredRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q),
    );
  }, [repos, repoSearch]);

  const callbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-neutral-100 overflow-hidden">
      {/* Page Header */}
      <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#060606] vercel-gloss flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-base font-semibold tracking-tight">GitHub App &amp; Repository</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {authStatus.connected && authStatus.user
              ? `Đã đăng nhập GitHub App · @${authStatus.user.login}`
              : 'Đăng nhập qua GitHub App để mở khóa tính năng Liên kết Repo'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {authStatus.connected ? (
            <>
              <button
                type="button"
                onClick={onRefreshRepos}
                disabled={reposLoading}
                aria-label="Refresh GitHub repositories"
                className="px-3 min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reposLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={onDisconnectGitHub}
                className="px-3.5 min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất GitHub</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnectGitHub}
              disabled={connecting}
              className="px-4 min-h-[40px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium hover:opacity-90 disabled:opacity-60 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{connecting ? 'Đang kết nối...' : 'Đăng nhập GitHub App'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto space-y-5">
          {(authError || actionError) && (
            <div
              role="alert"
              className="p-3.5 rounded-none border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 space-y-1"
            >
              <div>{authError || actionError}</div>
              {!authStatus.configured && authError && (
                <div className="font-mono-code text-[11px] opacity-90 pt-1">
                  Callback URL: {callbackUrl}
                </div>
              )}
            </div>
          )}

          {statusBanner && (
            <div className="p-3.5 rounded-none border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-[#0A0A0A] text-xs text-neutral-900 dark:text-neutral-100 flex flex-wrap items-center justify-between gap-2">
              <span>{statusBanner}</span>
              <button
                type="button"
                onClick={onOpenFilesTab}
                className="px-3 min-h-[34px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium whitespace-nowrap"
              >
                View Files
              </button>
            </div>
          )}

          {/* BEFORE GitHub App login: hide Link Repo controls and show login gate */}
          {!authStatus.connected ? (
            <section
              aria-label="GitHub App sign-in required"
              className="p-6 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-4"
            >
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  Đăng nhập GitHub App trước khi liên kết Repo
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-xl">
                  Nút <span className="font-medium text-neutral-900 dark:text-neutral-200">Liên kết Repo</span> chỉ hiển thị sau khi bạn đăng nhập thành công qua GitHub App.
                </p>
              </div>

              <button
                type="button"
                onClick={onConnectGitHub}
                disabled={connecting}
                className="px-5 min-h-[44px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Link2 className="w-4 h-4" />
                <span>{connecting ? 'Đang mở GitHub App...' : 'Đăng nhập GitHub App'}</span>
              </button>

              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <div className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  GitHub App Authorization Callback URL
                </div>
                <div className="p-2.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black font-mono-code text-[11px] text-neutral-800 dark:text-neutral-200 break-all select-all">
                  {callbackUrl}
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* AFTER GitHub App login: Repo Linking + Push controls are unlocked */}
              {connectedRepo && (
                <section
                  aria-label="Linked GitHub repository"
                  className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold font-mono-code truncate">
                          {connectedRepo.owner}/{connectedRepo.repo}
                        </span>
                        <span className="px-2 py-0.5 border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono-code">
                          {connectedRepo.branch}
                        </span>
                      </div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        {workspaceFilesCount} files in workspace
                        {connectedRepo.lastSyncedAt ? ` · Synced at ${connectedRepo.lastSyncedAt}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleLinkRepo(`${connectedRepo.owner}/${connectedRepo.repo}`, connectedRepo.branch)
                        }
                        disabled={Boolean(linkingRepo)}
                        className="px-3 min-h-[38px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${linkingRepo ? 'animate-spin' : ''}`} />
                        <span>Pull</span>
                      </button>

                      <a
                        href={connectedRepo.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 min-h-[38px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-1.5"
                      >
                        <span>Open</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>

                      <button
                        type="button"
                        onClick={onUnlinkRepository}
                        aria-label="Unlink GitHub repository"
                        className="min-w-[38px] min-h-[38px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-neutral-600 dark:text-neutral-300 hover:text-rose-500 flex items-center justify-center"
                      >
                        <Unlink2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handlePush}
                    className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800"
                  >
                    <input
                      type="text"
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      placeholder={`Commit message to ${connectedRepo.branch} (e.g. feat: mobile update)`}
                      aria-label="Git commit message"
                      className="flex-1 min-w-0 px-3 py-2 min-h-[40px] text-xs font-mono-code rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                    />
                    <button
                      type="submit"
                      disabled={pushing || !commitMessage.trim()}
                      className="px-4 min-h-[40px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <GitCommitHorizontal className="w-4 h-4" />
                      <span>{pushing ? 'Pushing...' : 'Commit & Push'}</span>
                    </button>
                  </form>
                </section>
              )}

              {/* Link Repository by URL or Slug */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLinkRepo(repoInput, branchInput);
                }}
                className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#050505] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Liên kết Repository
                  </h2>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-code">
                    CLI: git clone owner/repo
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="owner/repo hoặc https://github.com/owner/repo"
                    aria-label="GitHub repository URL or owner/repo"
                    className="sm:col-span-2 px-3 py-2 min-h-[40px] text-xs font-mono-code rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                  />
                  <input
                    type="text"
                    value={branchInput}
                    onChange={(e) => setBranchInput(e.target.value)}
                    placeholder="Branch (tùy chọn, vd: main)"
                    aria-label="Repository branch"
                    className="px-3 py-2 min-h-[40px] text-xs font-mono-code rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {authStatus.appSlug ? (
                      <a
                        href={`https://github.com/apps/${encodeURIComponent(authStatus.appSlug)}/installations/new`}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-4 hover:text-black dark:hover:text-white inline-flex items-center gap-1"
                      >
                        <span>Cấp quyền thêm kho GitHub App</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    ) : (
                      <span>Đồng bộ tối đa 30 tệp mã nguồn vào workspace.</span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={Boolean(linkingRepo) || !repoInput.trim()}
                    className="px-4 min-h-[40px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>
                      {linkingRepo === repoInput.trim() && linkingRepo
                        ? 'Đang liên kết...'
                        : 'Liên kết Repo'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Repository Browser */}
              <section aria-label="Your GitHub repositories" className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Kho lưu trữ của bạn ({filteredRepos.length})
                  </h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={repoSearch}
                      onChange={(e) => setRepoSearch(e.target.value)}
                      placeholder="Tìm repository..."
                      aria-label="Filter GitHub repositories"
                      className="w-full pl-8 pr-3 py-2 min-h-[38px] text-xs rounded-none bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                    />
                  </div>
                </div>

                <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-[#050505]">
                  {reposLoading ? (
                    <div className="px-4 py-8 text-center text-xs text-neutral-500">
                      Đang tải danh sách repository từ GitHub App...
                    </div>
                  ) : filteredRepos.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-neutral-500">
                      Không tìm thấy repository phù hợp.
                    </div>
                  ) : (
                    filteredRepos.map((repo) => (
                      <div
                        key={repo.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-[#0B0B0B]"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium font-mono-code truncate">
                              {repo.fullName}
                            </span>
                            <span className="px-1.5 py-0.5 border border-neutral-200 dark:border-neutral-800 text-[10px] text-neutral-500 dark:text-neutral-400">
                              {repo.isPrivate ? 'Private' : 'Public'}
                            </span>
                          </div>
                          {repo.description && (
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                              {repo.description}
                            </p>
                          )}
                          <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                            <span className="flex items-center gap-1 font-mono-code">
                              <GitBranch className="w-3 h-3" />
                              {repo.defaultBranch}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{repo.language}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleLinkRepo(repo.fullName, repo.defaultBranch)}
                          disabled={Boolean(linkingRepo)}
                          className="px-3.5 min-h-[38px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black hover:opacity-90 text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>
                            {linkingRepo === repo.fullName ? 'Đang liên kết...' : 'Liên kết Repo'}
                          </span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
