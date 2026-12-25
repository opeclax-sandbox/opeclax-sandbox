import React, { useState } from 'react';
import { Cloud, CloudOff, LogIn, LogOut, MailCheck, RefreshCw, X } from 'lucide-react';
import type { User } from 'firebase/auth';

interface CloudSyncModalProps {
  isOpen: boolean;
  user: User | null;
  githubLogin?: string | null;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  syncError: string | null;
  lastSyncedAt: string | null;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onForceSync: () => void;
  onResendVerification?: () => Promise<void>;
  onRefreshVerification?: () => Promise<void>;
  onReturnToLogin?: () => void;
  emailVerified?: boolean;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  user,
  githubLogin,
  syncStatus,
  syncError,
  lastSyncedAt,
  onClose,
  onSignIn,
  onSignOut,
  onForceSync,
  onResendVerification,
  onRefreshVerification,
  onReturnToLogin,
  emailVerified,
}) => {
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [checkingVerify, setCheckingVerify] = useState(false);

  if (!isOpen) return null;

  const isVerifiedUser = Boolean(emailVerified ?? user?.emailVerified);

  const handleResend = async () => {
    if (!onResendVerification) return;
    setVerificationNotice(null);
    setCheckingVerify(true);
    try {
      await onResendVerification();
      setVerificationNotice('Verification email sent. Check your inbox and click Refresh.');
    } catch (err) {
      setVerificationNotice(err instanceof Error ? err.message : 'Unable to send email.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshVerification) return;
    setVerificationNotice(null);
    setCheckingVerify(true);
    try {
      await onRefreshVerification();
    } finally {
      setCheckingVerify(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instant Cloud Sync"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-none bg-white dark:bg-[#080808] border border-neutral-200 dark:border-neutral-800 vercel-gloss text-neutral-900 dark:text-neutral-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-2.5">
            {isVerifiedUser ? (
              <Cloud className="w-5 h-5" />
            ) : (
              <CloudOff className="w-5 h-5 text-neutral-400" />
            )}
            <h2 className="text-base font-semibold">Instant Cloud Sync</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cloud sync dialog"
            className="min-w-[40px] min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {user ? (
            <>
              <div className="p-4 rounded-none bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <p className="text-sm font-semibold">{user.displayName || 'Developer Account'}</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">{user.email}</p>
                <div className="pt-1 flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                  <span>
                    Status:{' '}
                    {!isVerifiedUser
                      ? 'Local mode (Email verification required for cloud)'
                      : syncStatus === 'syncing'
                        ? 'Syncing...'
                        : syncStatus === 'error'
                          ? 'Sync Error'
                          : 'Synced'}
                  </span>
                  {isVerifiedUser && lastSyncedAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-code">{lastSyncedAt}</span>
                    </>
                  )}
                </div>
              </div>

              {!isVerifiedUser && (
                <div className="p-3.5 rounded-none border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-black space-y-2.5 text-xs">
                  <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    Verify your email address to activate real-time Firestore cloud sync across devices. Your edits remain saved locally in the meantime.
                  </p>
                  {verificationNotice && (
                    <p className="text-neutral-900 dark:text-neutral-100 font-medium">
                      {verificationNotice}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={checkingVerify}
                      className="px-3 min-h-[38px] rounded-none border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#0D0D0D] hover:bg-neutral-100 dark:hover:bg-neutral-900 text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <MailCheck className="w-3.5 h-3.5" />
                      <span>Resend Email</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={checkingVerify}
                      className="px-3 min-h-[38px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingVerify ? 'animate-spin' : ''}`} />
                      <span>Refresh Status</span>
                    </button>
                  </div>
                </div>
              )}

              {syncError && (
                <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-none px-3 py-2">
                  {syncError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onForceSync}
                  disabled={!isVerifiedUser}
                  className="flex-1 min-h-[44px] px-4 py-2 text-xs font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Sync Workspace Now</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium rounded-none border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {githubLogin
                  ? `Signed in via GitHub App (@${githubLogin}). Connect Google as well if you want real-time cloud sync for editor preferences and files.`
                  : 'Sign in with Google to sync your files, custom quick-command shortcuts, and per-language syntax color themes across all your iOS and desktop devices in real time.'}
              </p>

              {syncError && (
                <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-none px-3 py-2">
                  {syncError}
                </p>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full min-h-[46px] px-4 py-2.5 text-sm font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black hover:opacity-90 flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In with Google</span>
                </button>
                {onReturnToLogin && (
                  <button
                    type="button"
                    onClick={onReturnToLogin}
                    className="w-full min-h-[42px] px-4 py-2 text-xs font-medium rounded-none border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{githubLogin ? 'Đăng xuất & Quay lại Đăng nhập' : 'Mở màn hình Đăng nhập'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
