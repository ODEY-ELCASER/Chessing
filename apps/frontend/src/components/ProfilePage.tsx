import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  isProfaneUsername,
  type GameSummaryDTO,
  type PublicProfileDTO,
  type StatsVisibility,
  type ThemeId,
  type UserProfileDTO,
} from '@chessing/shared';
import {
  AtSign,
  Camera,
  Globe,
  Lock,
  Microscope,
  Settings,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  ApiError,
  fetchUserGames,
  fetchUserProfile,
  followUser,
  unfollowUser,
  updateSettings,
} from '../lib/api.ts';
import {
  BOARD_THEME_LIST,
  PIECE_SETS,
  useBoardStyles,
} from '../lib/board-styles.ts';
import { LANGUAGES, useI18n } from '../lib/i18n.tsx';
import { supabase } from '../lib/supabase.ts';
import { THEME_LIST, type ThemePalette } from '../lib/theme.ts';
import { ChessPieceSvg } from './ChessPieceSvg.tsx';
import { MiniChessBoard2D } from './MiniChessBoard2D.tsx';
import { SetPasswordForm } from './SetPasswordForm.tsx';

const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function resizeAvatarToJpeg(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = bitmapUrl;
    });

    const size = 192;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Center-crop square
    const minDim = Math.min(img.width, img.height);
    const sx = (img.width - minDim) / 2;
    const sy = (img.height - minDim) / 2;
    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Blob encode failed'))),
        'image/jpeg',
        0.84,
      );
    });
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

interface ProfilePageProps {
  viewer: UserProfileDTO;
  targetUsername: string;
  token: string;
  theme: ThemePalette;
  onProfileUpdated: (updated: UserProfileDTO) => void;
  onSelectTheme: (theme: ThemeId) => void;
  onReviewGame: (gameId: string) => void;
}

export function ProfilePage({
  viewer,
  targetUsername,
  token,
  theme,
  onProfileUpdated,
  onSelectTheme,
  onReviewGame,
}: ProfilePageProps) {
  const { lang, setLang, t } = useI18n();
  const { pieceSet, boardTheme, setPieceSet, setBoardTheme } = useBoardStyles();
  const privacyOptions: Array<{
    value: StatsVisibility;
    title: string;
    desc: string;
  }> = [
    {
      value: 'PUBLIC',
      title: t('privacyPublicTitle'),
      desc: t('privacyPublicDesc'),
    },
    {
      value: 'HIDE_ALL',
      title: t('privacyHideAllTitle'),
      desc: t('privacyHideAllDesc'),
    },
    {
      value: 'HIDE_NON_FOLLOWING',
      title: t('privacyHideNonFollowingTitle'),
      desc: t('privacyHideNonFollowingDesc'),
    },
  ];
  const isOwnProfile = viewer.username === targetUsername;
  const [tab, setTab] = useState<'stats' | 'settings'>('stats');
  const [publicProfile, setPublicProfile] = useState<PublicProfileDTO | null>(null);
  const [games, setGames] = useState<GameSummaryDTO[]>([]);
  const [usernameInput, setUsernameInput] = useState<string>(viewer.username);
  const [visibility, setVisibility] = useState<StatsVisibility>(viewer.statsVisibility);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function loadProfile(usernameToLoad = targetUsername) {
    try {
      const [data, gamesRes] = await Promise.all([
        fetchUserProfile(usernameToLoad, token),
        fetchUserGames(usernameToLoad, 10, token),
      ]);
      setPublicProfile(data);
      setGames(gamesRes.games);
      if (viewer.username === usernameToLoad) {
        setVisibility(data.statsVisibility);
      }
    } catch {
      setPublicProfile(null);
      setGames([]);
    }
  }

  useEffect(() => {
    setUsernameInput(viewer.username);
  }, [viewer.username]);

  useEffect(() => {
    setTab('stats');
    void loadProfile();
  }, [targetUsername, token]);

  async function handleSaveSettings() {
    setSaveMessage(null);
    setSaveError(null);

    const trimmedUsername = usernameInput.trim();
    const usernameChanged = trimmedUsername !== viewer.username;
    if (usernameChanged && !/^[a-zA-Z0-9_]{3,24}$/.test(trimmedUsername)) {
      setSaveError(t('usernameInvalid'));
      return;
    }
    if (usernameChanged && isProfaneUsername(trimmedUsername)) {
      setSaveError(t('usernameProfane'));
      return;
    }

    setSaving(true);
    try {
      const updated = await updateSettings(token, {
        ...(usernameChanged ? { username: trimmedUsername } : {}),
        statsVisibility: visibility,
        theme: theme.id,
      });
      onProfileUpdated(updated);
      await loadProfile(updated.username);
      setSaveMessage(t('settingsSaved'));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'USERNAME_TAKEN') {
        setSaveError(t('usernameTakenError'));
      } else if (err instanceof ApiError && err.code === 'USERNAME_PROFANE') {
        setSaveError(t('usernameProfane'));
      } else {
        setSaveError(err instanceof Error ? err.message : t('saveFailed'));
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleFollow() {
    if (!publicProfile) return;
    if (publicProfile.isFollowing) await unfollowUser(token, publicProfile.username);
    else await followUser(token, publicProfile.username);
    await loadProfile();
  }

  async function handleAvatarSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
      setAvatarNotice(t('avatarInvalidType'));
      return;
    }

    setUploadingAvatar(true);
    setAvatarNotice(null);
    try {
      const { blob, dataUrl } = await resizeAvatarToJpeg(file);
      let nextAvatarUrl = dataUrl;

      if (supabase) {
        const path = `${viewer.id}/avatar-${Date.now()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
        if (!uploadErr) {
          const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
          if (urlData?.publicUrl) {
            nextAvatarUrl = urlData.publicUrl;
          }
        }
      }

      const updated = await updateSettings(token, { avatarUrl: nextAvatarUrl });
      onProfileUpdated(updated);
      setPublicProfile((prev) => (prev ? { ...prev, avatarUrl: updated.avatarUrl } : prev));
      setAvatarNotice(t('avatarUpdated'));
    } catch (err) {
      setAvatarNotice(err instanceof Error ? err.message : t('avatarFailed'));
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    setAvatarNotice(null);
    try {
      const updated = await updateSettings(token, { avatarUrl: null });
      onProfileUpdated(updated);
      setPublicProfile((prev) => (prev ? { ...prev, avatarUrl: null } : prev));
      setAvatarNotice(t('avatarUpdated'));
    } catch (err) {
      setAvatarNotice(err instanceof Error ? err.message : t('avatarFailed'));
    } finally {
      setUploadingAvatar(false);
    }
  }

  const displayName = publicProfile?.username ?? targetUsername;

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <div
        className={`flex flex-col items-center rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-8`}
      >
        {/* Circular glowing ring avatar */}
        <div className="rounded-full border-[3px] border-[#4ADE80] p-1.5 shadow-[0_0_24px_rgba(74,222,128,0.35)]">
          {publicProfile?.avatarUrl ? (
            <img
              src={publicProfile.avatarUrl}
              alt={displayName}
              className="h-24 w-24 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-zinc-800 text-2xl font-bold text-white">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        {isOwnProfile && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => void handleAvatarSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3.5 py-1.5 text-xs font-semibold text-[#10b981] transition hover:border-[#10b981] disabled:opacity-50`}
            >
              <Camera className="h-3.5 w-3.5" />
              {uploadingAvatar ? t('uploadingAvatar') : t('changeAvatarBtn')}
            </button>
            {publicProfile?.avatarUrl && (
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => void handleRemoveAvatar()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-400 transition hover:text-red-400 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('removeAvatarBtn')}
              </button>
            )}
          </div>
        )}

        {avatarNotice && (
          <div className="mt-2 rounded-lg border border-[#10b981]/30 bg-[#10b981]/10 px-3 py-1 text-xs text-[#34d399]">
            {avatarNotice}
          </div>
        )}

        {/* Username right below circular ring */}
        <h1 className="mt-4 text-2xl font-bold text-white">{displayName}</h1>
        <p className="mt-1 text-xs text-slate-400">
          {t('followersCount', {
            followers: publicProfile?.followerCount ?? 0,
            following: publicProfile?.followingCount ?? 0,
          })}
          {publicProfile?.isMutualFriend && (
            <span className="ml-2 rounded-full bg-[#10b981]/15 px-2 py-0.5 text-[#10b981]">
              {t('mutualFriend')}
            </span>
          )}
        </p>

        {!isOwnProfile && publicProfile && (
          <button
            type="button"
            onClick={() => void handleToggleFollow()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#10b981] px-5 py-2 text-xs font-bold text-[#05140A] transition hover:bg-[#34d399]"
          >
            {publicProfile.isFollowing ? (
              <>
                <UserCheck className="h-4 w-4" />
                {t('unfollow')}
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                {t('followBtn')}
              </>
            )}
          </button>
        )}

        {isOwnProfile && (
          <div
            className={`mt-6 flex gap-2 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-1`}
          >
            <button
              type="button"
              onClick={() => setTab('stats')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                tab === 'stats' ? 'bg-[#10b981] text-[#05140A]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('statsTab')}
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                tab === 'settings'
                  ? 'bg-[#10b981] text-[#05140A]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              {t('settingsTab')}
            </button>
          </div>
        )}

        {/* Stats Section */}
        {tab === 'stats' && (
          <div className="mt-7 w-full">
            {publicProfile?.statsHidden ? (
              <div
                className={`flex flex-col items-center rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} p-8 text-center`}
              >
                <Lock className="h-7 w-7 text-[#10b981]" />
                <p className="mt-3 text-sm font-semibold text-white">
                  {t('statsHiddenTitle')}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {publicProfile.statsVisibility === 'HIDE_NON_FOLLOWING'
                    ? t('statsHiddenNonFollowing')
                    : t('statsHiddenAll')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  {(publicProfile?.ratings ?? viewer.ratings).map((r) => (
                    <div
                      key={r.category}
                      className={`rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} p-5 text-center`}
                    >
                      <div className="text-xs font-bold text-[#10b981]">{r.category}</div>
                      <div className="font-mono-tabular mt-1.5 text-3xl font-bold text-white">
                        {r.rating}
                      </div>
                      <div className="mt-2 text-xs text-slate-400">
                        {t('statsRecord', {
                          w: r.wins,
                          l: r.losses,
                          d: r.draws,
                          total: r.gamesPlayed,
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {games.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t('recentGamesTitle')}
                    </div>
                    {games.map((g) => (
                      <div
                        key={g.gameId}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-4 py-2.5`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <MiniChessBoard2D fen={g.finalFen ?? DEFAULT_FEN} sizePx={56} />
                          <div className="min-w-0 text-xs">
                            <div className="truncate font-bold text-white">
                              {g.white.username} vs {g.black.username}
                            </div>
                            <div className="text-slate-400">
                              {g.timeControl} • {g.result ?? g.status}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onReviewGame(g.gameId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#10b981] px-3 py-1.5 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
                        >
                          <Microscope className="h-3.5 w-3.5" />
                          {t('inspectBtn')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Settings Tab (Username + Privacy + Language + Theme) */}
        {isOwnProfile && tab === 'settings' && (
          <div className="mt-7 w-full max-w-xl space-y-6">
            <div className="space-y-2">
              <label
                htmlFor="profile-username-input"
                className="flex items-center gap-2 text-sm font-bold text-white"
              >
                <AtSign className="h-4 w-4 text-[#4ADE80]" />
                {t('usernameLabel')}
              </label>
              <input
                id="profile-username-input"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                maxLength={24}
                className={`w-full rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-4 py-2.5 text-sm font-medium text-white outline-none transition focus:border-[#4ADE80]`}
              />
              <p className="text-xs text-zinc-400">{t('usernameHint')}</p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Shield className="h-4 w-4 text-[#4ADE80]" />
                {t('statsPrivacyTitle')}
              </div>
              {privacyOptions.map((opt) => {
                const active = visibility === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVisibility(opt.value)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      active
                        ? 'border-[#4ADE80] bg-[#1B3B28]/60'
                        : `${theme.borderClass} ${theme.elevatedClass} hover:border-zinc-500`
                    }`}
                  >
                    <div className="text-sm font-bold text-white">{opt.title}</div>
                    <div className="mt-1 text-xs text-zinc-400">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Globe className="h-4 w-4 text-[#4ADE80]" />
                {t('languageSettingsTitle')}
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLang(l.code)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                      lang === l.code
                        ? 'border-[#4ADE80] bg-[#1B3B28]/60 text-white'
                        : `${theme.borderClass} ${theme.elevatedClass} text-zinc-300 hover:border-zinc-500`
                    }`}
                  >
                    <span>{l.label}</span>
                    <span className="font-mono-tabular text-[10px] text-[#4ADE80]">{l.short}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-sm font-bold text-white">{t('backgroundTheme')}</div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {THEME_LIST.map((themeOpt) => (
                  <button
                    key={themeOpt.id}
                    type="button"
                    onClick={() => onSelectTheme(themeOpt.id)}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                      theme.id === themeOpt.id
                        ? 'border-[#4ADE80] bg-[#1B3B28]/50 text-white'
                        : `${theme.borderClass} ${theme.elevatedClass} text-zinc-300`
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-zinc-500"
                      style={{ backgroundColor: themeOpt.swatchHex }}
                    />
                    <span className="truncate">{t(themeOpt.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-sm font-bold text-white">{t('pieceSetLabel')}</div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {PIECE_SETS.map((ps) => (
                  <button
                    key={ps.id}
                    type="button"
                    onClick={() => setPieceSet(ps.id)}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left text-xs font-semibold transition ${
                      pieceSet === ps.id
                        ? 'border-[#10b981] bg-[#10b981]/15 text-white'
                        : `${theme.borderClass} ${theme.elevatedClass} text-zinc-300`
                    }`}
                  >
                    <div
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                      style={{ backgroundColor: boardTheme.lightHex }}
                    >
                      <ChessPieceSvg color="w" type="n" pieceSet={ps.id} className="h-6 w-6" />
                    </div>
                    <span className="truncate">{t(ps.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-sm font-bold text-white">{t('boardThemeLabel')}</div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {BOARD_THEME_LIST.map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => setBoardTheme(bt.id)}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold transition ${
                      boardTheme.id === bt.id
                        ? 'border-[#10b981] bg-[#10b981]/15 text-white'
                        : `${theme.borderClass} ${theme.elevatedClass} text-zinc-300`
                    }`}
                  >
                    <span className="grid h-4 w-4 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded border border-slate-600">
                      <span style={{ backgroundColor: bt.lightHex }} />
                      <span style={{ backgroundColor: bt.darkHex }} />
                      <span style={{ backgroundColor: bt.darkHex }} />
                      <span style={{ backgroundColor: bt.lightHex }} />
                    </span>
                    <span className="truncate">{t(bt.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={`rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-4`}>
              <SetPasswordForm />
            </div>

            {saveError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
                {saveError}
              </div>
            )}

            {saveMessage && (
              <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/10 px-4 py-2 text-xs text-[#86EFAC]">
                {saveMessage}
              </div>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSettings()}
              className="w-full rounded-xl bg-[#4ADE80] py-3 text-sm font-bold text-[#05140A] transition hover:bg-[#86EFAC] disabled:opacity-50"
            >
              {saving ? t('saving') : t('saveSettings')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
