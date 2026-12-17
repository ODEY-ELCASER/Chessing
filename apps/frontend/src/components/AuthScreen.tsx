import { useState, type FormEvent } from 'react';
import { isProfaneUsername } from '@chessing/shared';
import { Eye, EyeOff } from 'lucide-react';
import { LanguageSelector, useI18n } from '../lib/i18n.tsx';
import { CrossedPawnsLogo } from './CrossedPawnsLogo.tsx';
import { MiniChessBoard2D } from './MiniChessBoard2D.tsx';
import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';

interface AuthScreenProps {
  initialError?: string | null;
  onSuccess?: () => void;
}

/**
 * Pure-black Auth page with black input fields and light-green (#4ADE80) action buttons.
 */
export function AuthScreen({ initialError = null, onSuccess }: AuthScreenProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setError(t('supabaseMissing'));
      return;
    }

    setLoading(true);
    setError(null);
    setInfo(null);

    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        onSuccess?.();
      } else {
        if (password !== confirmPassword) {
          setError(t('passwordMismatch'));
          return;
        }
        const cleanUsername = username.trim();
        if (cleanUsername && isProfaneUsername(cleanUsername)) {
          setError(t('usernameProfane'));
          return;
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: cleanUsername ? { username: cleanUsername } : undefined,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          await supabase.auth.signOut();
        }
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        setInfo(t('registerCheckEmail'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('authFailed'));
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    if (!supabase) {
      setError(t('supabaseMissing'));
      return;
    }
    if (!email.trim()) {
      setError(t('forgotPasswordNeedEmail'));
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (resetError) throw resetError;
      setInfo(t('resetEmailSent'));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('authFailed'));
    } finally {
      setLoading(false);
    }
  }

  async function handleOAuth(provider: 'google') {
    if (!supabase) {
      setError(t('supabaseMissing'));
      return;
    }
    setError(null);
    setInfo(null);
    setOauthLoading(provider);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
          ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
        },
      });
      if (oauthError) {
        const msg = oauthError.message.toLowerCase().includes('not enabled')
          ? t('oauthNotEnabled', { provider: provider === 'google' ? 'Google' : 'GitHub' })
          : oauthError.message;
        setError(msg);
      }
    } finally {
      setOauthLoading(null);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0f172a] px-4 py-10 text-slate-100">
      {/* Subtle ambient chess emerald glow */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full opacity-15 blur-[130px]"
        style={{ background: '#10b981' }}
      />

      <div className="absolute top-4 right-4 z-10 sm:top-6 sm:right-6">
        <LanguageSelector />
      </div>

      <div className="relative z-10 grid w-full max-w-4xl items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Left showcase: Chessing brand + classic 2D board preview */}
        <div className="hidden flex-col items-center rounded-3xl border border-slate-800 bg-[#1e293b]/75 p-8 text-center shadow-2xl backdrop-blur lg:flex">
          <div className="flex items-center gap-3">
            <CrossedPawnsLogo size={48} glow />
            <span className="font-signature text-5xl text-white">Chessing</span>
          </div>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-400">
            {t('welcomeEmptyDesc')}
          </p>
          <div className="mt-6 rounded-2xl border border-slate-700 bg-[#0f172a] p-3 shadow-inner">
            <MiniChessBoard2D
              fen="r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"
              sizePx={220}
            />
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] font-semibold text-slate-300">
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">
              2D / 3D
            </span>
            <span className="rounded-full border border-[#10b981]/30 bg-[#10b981]/10 px-3 py-1 text-[#10b981]">
              Stockfish 18
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">
              Glicko-2
            </span>
          </div>
        </div>

        {/* Right: Auth Card */}
        <div className="w-full rounded-3xl border border-slate-800 bg-[#1e293b] p-7 shadow-2xl">
          <div className="mb-5 flex items-center justify-center gap-2.5 lg:hidden">
            <CrossedPawnsLogo size={42} glow />
            <span className="font-signature text-4xl text-white">Chessing</span>
          </div>

          <div className="mb-6 flex gap-2 rounded-xl border border-slate-700 bg-[#0f172a] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition ${
                mode === 'login'
                  ? 'bg-[#10b981] text-[#05140A]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('loginTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition ${
                mode === 'register'
                  ? 'bg-[#10b981] text-[#05140A]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('registerTab')}
            </button>
          </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                {t('usernameOptional')}
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="kasparov_99"
                minLength={3}
                maxLength={24}
                pattern="^[a-zA-Z0-9_]+$"
                className="w-full rounded-xl border border-[#1E2026] bg-[#050507] px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#4ADE80]"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              {t('emailLabel')}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="oyuncu@chessing.dev"
              className="w-full rounded-xl border border-[#1E2026] bg-[#050507] px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#4ADE80]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              {t('passwordLabel')}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#1E2026] bg-[#050507] py-3 pr-11 pl-4 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#10b981]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="toggle-squash absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                {t('registerConfirmPassword')}
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#1E2026] bg-[#050507] py-3 pr-11 pl-4 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#10b981]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="toggle-squash absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-white"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {!isSupabaseConfigured && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
              {t('supabaseMissing')}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          {info && (
            <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/10 px-3.5 py-2.5 text-xs text-[#86EFAC]">
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="toggle-squash relative w-full overflow-hidden rounded-xl bg-[#10b981] py-3 text-sm font-extrabold text-[#05140A] transition hover:bg-[#34d399] disabled:opacity-80"
          >
            {loading && (
              <span
                aria-hidden="true"
                className="animate-btn-progress pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-2">
              {loading && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#05140A] border-t-transparent" />
              )}
              {loading ? t('processing') : mode === 'login' ? t('loginTab') : t('createAccount')}
            </span>
          </button>

          {mode === 'login' && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleForgotPassword()}
              className="w-full text-center text-xs font-medium text-[#4ADE80] hover:underline disabled:opacity-50"
            >
              {t('forgotPassword')}
            </button>
          )}
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
          <div className="h-px flex-1 bg-slate-700" />
          <span>{t('orQuickLogin')}</span>
          <div className="h-px flex-1 bg-slate-700" />
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading || oauthLoading !== null}
            onClick={() => handleOAuth('google')}
            className="toggle-squash w-full max-w-xs rounded-xl border border-slate-700 bg-[#0f172a] py-2.5 text-xs font-bold text-slate-100 transition hover:border-[#10b981] hover:text-[#10b981] disabled:opacity-50"
          >
            {oauthLoading === 'google' ? t('redirecting') : t('googleLogin')}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
