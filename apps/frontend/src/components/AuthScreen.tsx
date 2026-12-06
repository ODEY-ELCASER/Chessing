import { useState, type FormEvent } from 'react';
import { isProfaneUsername } from '@chessing/shared';
import { LanguageSelector, useI18n } from '../lib/i18n.tsx';
import { CrossedPawnsLogo } from './CrossedPawnsLogo.tsx';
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
          onSuccess?.();
        } else {
          setInfo(t('registerCheckEmail'));
        }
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

  async function handleOAuth(provider: 'google' | 'github') {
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
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#050507] px-4 py-10 text-zinc-100">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <LanguageSelector />
      </div>

      <div className="mb-6 flex items-center gap-3">
        <CrossedPawnsLogo size={54} glow />
        <span className="font-signature text-5xl text-white">Chessing</span>
      </div>

      <div className="w-full max-w-md rounded-2xl border border-[#1E2026] bg-[#0A0B0E] p-7 shadow-2xl">
        <div className="mb-6 flex gap-2 rounded-xl border border-[#1E2026] bg-[#050507] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setInfo(null);
            }}
            className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition ${
              mode === 'login'
                ? 'bg-[#4ADE80] text-[#05140A]'
                : 'bg-[#050507] text-zinc-400 hover:text-white'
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
                ? 'bg-[#4ADE80] text-[#05140A]'
                : 'bg-[#050507] text-zinc-400 hover:text-white'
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
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#1E2026] bg-[#050507] px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#4ADE80]"
            />
          </div>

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
            className="w-full rounded-xl bg-[#4ADE80] py-3 text-sm font-bold text-[#05140A] transition hover:bg-[#86EFAC] disabled:opacity-50"
          >
            {loading ? t('processing') : mode === 'login' ? t('loginTab') : t('createAccount')}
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

        <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
          <div className="h-px flex-1 bg-[#1E2026]" />
          <span>{t('orQuickLogin')}</span>
          <div className="h-px flex-1 bg-[#1E2026]" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={loading || oauthLoading !== null}
            onClick={() => handleOAuth('google')}
            className="rounded-xl bg-[#4ADE80] py-2.5 text-xs font-bold text-[#05140A] transition hover:bg-[#86EFAC] disabled:opacity-50"
          >
            {oauthLoading === 'google' ? t('redirecting') : t('googleLogin')}
          </button>
          <button
            type="button"
            disabled={loading || oauthLoading !== null}
            onClick={() => handleOAuth('github')}
            className="rounded-xl bg-[#4ADE80] py-2.5 text-xs font-bold text-[#05140A] transition hover:bg-[#86EFAC] disabled:opacity-50"
          >
            {oauthLoading === 'github' ? t('redirecting') : t('githubLogin')}
          </button>
        </div>
      </div>
    </div>
  );
}
