import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Moon, Sun, Terminal, X } from 'lucide-react';
import type { ThemeMode } from '../types/ide';

interface LoginScreenProps {
  themeMode: ThemeMode;
  githubConfigured: boolean;
  githubConnecting: boolean;
  googleLoading: boolean;
  emailLoading: boolean;
  authError: string | null;
  onToggleTheme: () => void;
  onEmailSignIn: (email: string, password: string, mode: 'signin' | 'signup') => Promise<void>;
  onGitHubLogin: () => void;
  onGoogleLogin: () => void;
  onContinueLocal: () => void;
}

const GitHubMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const GoogleMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path
      fill="#EA4335"
      d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.21-3.21C17.54 1.69 14.99.6 12 .6 7.36.6 3.35 3.26 1.4 7.15l3.74 2.9C6.02 7.21 8.76 5.04 12 5.04z"
    />
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-1.99 3.72-4.92 3.72-8.69z"
    />
    <path
      fill="#FBBC05"
      d="M5.14 14.95A6.96 6.96 0 014.77 12c0-1.02.18-2.01.49-2.95L1.4 7.15A11.35 11.35 0 00.6 12c0 1.84.44 3.58 1.22 5.12l3.32-2.17z"
    />
    <path
      fill="#34A853"
      d="M12 23.4c3.24 0 5.96-1.07 7.95-2.9l-3.7-2.87c-1.07.72-2.44 1.15-4.25 1.15-3.24 0-5.98-2.17-6.86-5.08l-3.32 2.17C3.35 20.74 7.36 23.4 12 23.4z"
    />
  </svg>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({
  themeMode,
  githubConfigured,
  githubConnecting,
  googleLoading,
  emailLoading,
  authError,
  onToggleTheme,
  onEmailSignIn,
  onGitHubLogin,
  onGoogleLogin,
  onContinueLocal,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const busy = githubConnecting || googleLoading || emailLoading;
  const displayError = validationError || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setValidationError('Vui lòng nhập tài khoản Gmail hợp lệ.');
      return;
    }
    if (password.length < 6) {
      setValidationError('Mật khẩu cần ít nhất 6 ký tự.');
      return;
    }
    setValidationError(null);
    await onEmailSignIn(cleanEmail, password, authMode);
  };

  return (
    <div className="h-full w-full flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-neutral-100 overflow-y-auto">
      {/* Minimal 1-row top bar */}
      <header className="h-12 px-4 sm:px-6 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#060606] vercel-gloss flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4" aria-hidden="true" />
          <span className="text-base font-bold tracking-tight whitespace-nowrap">iTermux</span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-w-[40px] min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900"
        >
          {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#050505]">
          {/* Desktop Architectural Column */}
          <section className="hidden lg:flex lg:col-span-6 flex-col justify-between p-8 border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
            <div className="space-y-4">
              <div className="text-xs font-mono-code text-neutral-500 dark:text-neutral-400">
                opeclax-sandbox $
              </div>
              <h1 className="text-3xl font-semibold tracking-tight leading-tight text-balance">
                Mobile Terminal &amp; Smart Code Studio
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Minimalist iOS coding workspace with virtual-keyboard quick toolbar, context-aware code completion, cloud sync, and GitHub App repository linking.
              </p>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-2.5 text-xs text-neutral-600 dark:text-neutral-400">
              <div className="flex items-center justify-between">
                <span>Shell Environment</span>
                <span className="font-mono-code text-neutral-900 dark:text-neutral-200">opeclax-sandbox</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Repository Integration</span>
                <span className="font-mono-code text-neutral-900 dark:text-neutral-200">GitHub App OAuth</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Workspace Sync</span>
                <span className="font-mono-code text-neutral-900 dark:text-neutral-200">Cloud + Local</span>
              </div>
            </div>
          </section>

          {/* Login Form Column */}
          <section aria-label="Sign in" className="lg:col-span-6 p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-xl font-semibold tracking-tight">Đăng nhập iTermux</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Đăng nhập bằng tài khoản Gmail hoặc qua GitHub App / Google
                </p>
              </div>
              <button
                type="button"
                onClick={onContinueLocal}
                disabled={busy}
                aria-label="Đóng màn hình đăng nhập"
                title="Đóng và vào workspace"
                className="min-w-[40px] min-h-[40px] shrink-0 rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] flex items-center justify-center text-neutral-500 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-60 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sign In / Sign Up Mode Toggle */}
            <div className="grid grid-cols-2 border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setValidationError(null);
                }}
                className={`min-h-[40px] text-xs font-medium rounded-none transition-colors ${
                  authMode === 'signin'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setValidationError(null);
                }}
                className={`min-h-[40px] text-xs font-medium rounded-none border-l border-neutral-200 dark:border-neutral-800 transition-colors ${
                  authMode === 'signup'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                Đăng ký mới
              </button>
            </div>

            {displayError && (
              <div
                role="alert"
                className="p-3 rounded-none border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 leading-relaxed"
              >
                {displayError}
              </div>
            )}

            {/* Gmail + Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Tài khoản Gmail
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    disabled={busy}
                    className="w-full pl-9 pr-3 min-h-[44px] text-sm rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                    disabled={busy}
                    className="w-full pl-9 pr-11 min-h-[44px] text-sm rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-0 top-0 bottom-0 w-10 flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] px-4 rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                {emailLoading
                  ? 'Đang xác thực...'
                  : authMode === 'signin'
                    ? 'Đăng nhập'
                    : 'Tạo tài khoản'}
              </button>
            </form>

            {/* Divider */}
            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-neutral-200 dark:border-neutral-800" />
              <span className="px-3 text-[11px] text-neutral-500 dark:text-neutral-400">
                hoặc tiếp tục với
              </span>
              <div className="flex-1 border-t border-neutral-200 dark:border-neutral-800" />
            </div>

            {/* 2 Buttons below: 1. GitHub, 2. Google */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onGitHubLogin}
                disabled={busy}
                aria-label="Đăng nhập với GitHub"
                className="min-h-[46px] px-3 rounded-none border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D0D0D] hover:border-black dark:hover:border-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                <GitHubMark className="w-4 h-4 shrink-0" />
                <span>{githubConnecting ? 'Đang kết nối...' : 'GitHub'}</span>
              </button>

              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={busy}
                aria-label="Đăng nhập với Google"
                className="min-h-[46px] px-3 rounded-none border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D0D0D] hover:border-black dark:hover:border-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                <GoogleMark className="w-4 h-4 shrink-0" />
                <span>{googleLoading ? 'Đang mở...' : 'Google'}</span>
              </button>
            </div>

            {!githubConfigured && (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 text-center">
                GitHub App callback:{' '}
                <span className="font-mono-code">
                  {typeof window !== 'undefined'
                    ? `${window.location.origin}/auth/callback`
                    : '/auth/callback'}
                </span>
              </p>
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={onContinueLocal}
                disabled={busy}
                className="text-xs text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white underline underline-offset-4 py-2"
              >
                Tiếp tục chế độ cục bộ (Offline)
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
