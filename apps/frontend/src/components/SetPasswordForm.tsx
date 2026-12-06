import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';
import { supabase } from '../lib/supabase.ts';

interface SetPasswordFormProps {
  onDone?: () => void;
}

/**
 * Lets a signed-in user (e.g. registered via Google) set or change an email/password login.
 */
export function SetPasswordForm({ onDone }: SetPasswordFormProps) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setSuccess(false);

    if (password.length < 6) {
      setError(t('passwordTooShort'));
      return;
    }
    if (password !== confirm) {
      setError(t('passwordMismatch'));
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSuccess(true);
      setPassword('');
      setConfirm('');
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authFailed'));
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    'w-full rounded-xl border border-[#1E2026] bg-[#050507] px-4 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-[#4ADE80]';

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-bold text-white">
        <KeyRound className="h-4 w-4 text-[#4ADE80]" />
        {t('setPasswordTitle')}
      </div>
      <p className="text-xs text-zinc-400">{t('setPasswordHint')}</p>
      <input
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={t('newPasswordLabel')}
        className={inputClass}
      />
      <input
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        placeholder={t('confirmPasswordLabel')}
        className={inputClass}
      />
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/10 px-3 py-2 text-xs text-[#86EFAC]">
          {t('passwordUpdated')}
        </div>
      )}
      <button
        type="submit"
        disabled={loading || !password}
        className="w-full rounded-xl bg-[#4ADE80] py-2.5 text-sm font-bold text-[#05140A] transition hover:bg-[#86EFAC] disabled:opacity-50"
      >
        {loading ? t('processing') : t('setPasswordBtn')}
      </button>
    </form>
  );
}
