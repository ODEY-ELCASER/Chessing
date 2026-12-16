import { useEffect, useMemo, useState } from 'react';
import {
  TIME_CONTROLS,
  type ChallengeDTO,
  type FollowOverviewResponse,
  type InviteRoomDTO,
  type LiveGameSummaryDTO,
  type ThemeId,
  type TimeControlId,
  type UserProfileDTO,
} from '@chessing/shared';
import { Check, Clock, Copy, Eye, EyeOff, Flame, Link2, RefreshCw, Search, Swords, UserPlus, Users, X, Zap } from 'lucide-react';
import {
  acceptChallenge,
  createChallenge,
  createInvite,
  declineChallenge,
  fetchChallenges,
  fetchFollows,
  fetchLiveGames,
  followUser,
  joinInvite,
  searchUsers,
  unfollowUser,
} from '../lib/api.ts';
import { useFocusMode } from '../lib/chess-material.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { TypedClientSocket } from '../lib/socket.ts';
import { THEME_LIST, type ThemePalette } from '../lib/theme.ts';

interface LobbyPageProps {
  profile: UserProfileDTO;
  token: string;
  socket: TypedClientSocket | null;
  theme: ThemePalette;
  searchingTc: TimeControlId | null;
  onSearchingChange: (tc: TimeControlId | null) => void;
  onSelectTheme: (id: ThemeId) => void;
  onOpenProfile: (username: string) => void;
  onGameReady: (gameId: string, color: 'w' | 'b') => void;
  onOpenPractice: () => void;
}

export function LobbyPage({
  profile,
  token,
  socket,
  theme,
  searchingTc,
  onSearchingChange,
  onSelectTheme,
  onOpenProfile,
  onGameReady,
  onOpenPractice,
}: LobbyPageProps) {
  const { t } = useI18n();
  const [focusMode, setFocusMode] = useFocusMode();
  const [selectedTc, setSelectedTc] = useState<TimeControlId>('3+0');
  const [friendMatchRated, setFriendMatchRated] = useState(true);
  const [joiningQueue, setJoiningQueue] = useState(false);
  const [searchStartedAt, setSearchStartedAt] = useState<number | null>(null);
  const [waitSec, setWaitSec] = useState(0);
  const searching = searchingTc !== null;
  const [invite, setInvite] = useState<InviteRoomDTO | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const [follows, setFollows] = useState<FollowOverviewResponse | null>(null);
  const [challenges, setChallenges] = useState<{
    incoming: ChallengeDTO[];
    outgoing: ChallengeDTO[];
  }>({ incoming: [], outgoing: [] });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; username: string; avatarUrl: string | null }>
  >([]);
  const [liveGames, setLiveGames] = useState<LiveGameSummaryDTO[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function refreshSocial() {
    try {
      const [f, ch, live] = await Promise.all([
        fetchFollows(token),
        fetchChallenges(token),
        fetchLiveGames(),
      ]);
      setFollows(f);
      setChallenges(ch);
      setLiveGames(live.games);
    } catch {
      // Ignore offline transient errors
    }
  }

  useEffect(() => {
    void refreshSocial();
  }, [token]);

  useEffect(() => {
    if (!socket) return;
    const onChallenge = () => {
      void refreshSocial();
    };
    const onDeclined = ({ byUsername }: { challengeId: string; byUsername: string }) => {
      setStatusMsg(t('challengeDeclined', { username: byUsername }));
      void refreshSocial();
    };
    socket.on('challenge:received', onChallenge);
    socket.on('challenge:declined', onDeclined);
    return () => {
      socket.off('challenge:received', onChallenge);
      socket.off('challenge:declined', onDeclined);
    };
  }, [socket]);

  useEffect(() => {
    if (!searching) {
      setSearchStartedAt(null);
      setWaitSec(0);
      return;
    }
    const start = searchStartedAt ?? Date.now();
    if (!searchStartedAt) setSearchStartedAt(start);
    const timer = setInterval(() => {
      setWaitSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [searching, searchStartedAt]);

  function handleToggleSearch() {
    if (!socket || !socket.connected) {
      setStatusMsg(t('wsNotReady'));
      return;
    }
    if (joiningQueue) return;
    setStatusMsg(null);
    if (searching) {
      socket.emit('queue:leave', () => {
        onSearchingChange(null);
      });
    } else {
      setJoiningQueue(true);
      const ackTimeout = setTimeout(() => {
        setJoiningQueue(false);
        setStatusMsg(t('wsNotReady'));
      }, 8000);
      socket.emit('queue:join', { timeControl: selectedTc }, (ack) => {
        clearTimeout(ackTimeout);
        setJoiningQueue(false);
        if (ack.ok) {
          setSearchStartedAt(Date.now());
          onSearchingChange(selectedTc);
        } else {
          setStatusMsg(ack.message);
        }
      });
    }
  }

  async function handleCreateInvite() {
    setStatusMsg(null);
    try {
      const created = await createInvite(token, {
        timeControl: selectedTc,
        isRated: friendMatchRated,
      });
      setInvite(created);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t('inviteCreateFailed'));
    }
  }

  async function handleJoinInvite() {
    if (!joinCode.trim()) return;
    setStatusMsg(null);
    try {
      const joined = await joinInvite(token, joinCode.trim());
      onGameReady(joined.gameId, joined.color);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t('inviteJoinFailed'));
    }
  }

  async function handleSearchSubmit() {
    if (!searchQuery.trim()) return;
    try {
      const res = await searchUsers(searchQuery.trim(), token);
      setSearchResults(res.users.filter((u) => u.username !== profile.username));
    } catch {
      setSearchResults([]);
    }
  }

  async function handleFollowToggle(username: string, isFollowing: boolean) {
    try {
      if (isFollowing) await unfollowUser(token, username);
      else await followUser(token, username);
      await refreshSocial();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t('actionFailed'));
    }
  }

  async function handleSendChallenge(targetUsername: string) {
    setStatusMsg(null);
    try {
      await createChallenge(token, {
        targetUsername,
        timeControl: selectedTc,
        isRated: friendMatchRated,
      });
      setStatusMsg(t('challengeSent', { username: targetUsername, tc: selectedTc }));
      await refreshSocial();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t('challengeFailed'));
    }
  }

  async function handleRespondChallenge(challengeId: string, accept: boolean) {
    try {
      if (accept) {
        const joined = await acceptChallenge(token, challengeId);
        onGameReady(joined.gameId, joined.color);
      } else {
        await declineChallenge(token, challengeId);
        await refreshSocial();
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t('actionFailed'));
    }
  }

  const followingSet = new Set(follows?.following.map((u) => u.username) ?? []);

  const groupedTimeControls = useMemo(() => {
    const categories = ['BULLET', 'BLITZ', 'RAPID'] as const;
    return categories.map((cat) => ({
      category: cat,
      rating: profile.ratings.find((r) => r.category === cat)?.rating ?? 1200,
      items: TIME_CONTROLS.filter((tc) => tc.category === cat),
    }));
  }, [profile.ratings]);

  const activeTcDef = TIME_CONTROLS.find((tc) => tc.id === selectedTc) ?? TIME_CONTROLS[2];
  const activeCatRating =
    profile.ratings.find((r) => r.category === activeTcDef.category)?.rating ?? 1200;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1.15fr_0.85fr]">
      {/* Left: Category-Grouped Time Control & Match Search */}
      <section
        className={`flex flex-col justify-between rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-6 shadow-xl`}
      >
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {t('lobbyTitle')}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {t('lobbySubtitle')}
            </p>
          </div>

          <div className="space-y-4">
            {groupedTimeControls.map((group) => (
              <div key={group.category} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-300">
                    {group.category === 'BULLET' ? (
                      <Zap className="h-3.5 w-3.5 text-amber-400" />
                    ) : group.category === 'BLITZ' ? (
                      <Flame className="h-3.5 w-3.5 text-[#10b981]" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    <span>{group.category}</span>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-slate-400">
                    ELO {group.rating}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {group.items.map((tc) => {
                    const active = tc.id === selectedTc;
                    return (
                      <button
                        key={tc.id}
                        type="button"
                        disabled={searching}
                        onClick={() => setSelectedTc(tc.id)}
                        className={`group flex items-center justify-between rounded-2xl border px-5 py-4 text-left transition ${
                          active
                            ? 'border-[#10b981] bg-[#10b981]/15 text-white ring-1 ring-[#10b981]/40'
                            : `${theme.borderClass} ${theme.elevatedClass} text-slate-200 hover:border-slate-500`
                        } disabled:opacity-60`}
                      >
                        <div>
                          <div className="font-mono-tabular text-2xl font-extrabold">{tc.id}</div>
                          <div className="mt-0.5 text-xs text-slate-400">
                            {tc.baseMs / 60_000} {t('minShort')}
                            {tc.incrementMs > 0 ? ` + ${tc.incrementMs / 1000} ${t('secShort')}` : ''}
                          </div>
                        </div>
                        <span
                          className={`h-3 w-3 rounded-full border transition ${
                            active
                              ? 'border-[#10b981] bg-[#10b981] shadow-[0_0_10px_rgba(16,185,129,0.7)]'
                              : 'border-slate-600 bg-transparent'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {statusMsg && (
            <div className="rounded-xl border border-[#10b981]/30 bg-[#10b981]/10 px-4 py-2.5 text-xs text-[#34d399]">
              {statusMsg}
            </div>
          )}
        </div>

        <div className="mt-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-700/80 bg-[#0f172a]/70 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-300">
                {activeTcDef.category} • <span className="font-mono-tabular text-white">{selectedTc}</span>
              </span>
              <span className="font-mono-tabular font-bold text-[#10b981]">ELO {activeCatRating}</span>
            </div>
            <button
              type="button"
              onClick={() => setFocusMode(!focusMode)}
              aria-pressed={focusMode}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition ${
                focusMode
                  ? 'border-[#10b981] bg-[#10b981]/20 text-[#10b981]'
                  : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
              }`}
            >
              {focusMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {focusMode ? t('focusModeActive') : t('focusModeBtn')}
            </button>
          </div>

          <button
            type="button"
            disabled={joiningQueue}
            onClick={handleToggleSearch}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#10b981] px-6 py-4 text-base font-extrabold text-[#05140A] shadow-lg transition hover:bg-[#34d399] disabled:opacity-60"
          >
            <Swords className="h-5 w-5" />
            {searching
              ? t('searchingMatch', { tc: searchingTc ?? selectedTc })
              : t('searchMatch', { tc: selectedTc })}
          </button>

          <button
            type="button"
            onClick={onOpenPractice}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} px-6 py-3 text-sm font-bold text-[#10b981] transition hover:border-[#10b981]`}
          >
            {t('practiceCta')}
          </button>
        </div>
      </section>

      {/* Right Sidebar: Invites + Follow/Friend Challenges + Theme */}
      <aside className="space-y-5">
        {/* Incoming Friend Challenges */}
        {challenges.incoming.length > 0 && (
          <div className="rounded-2xl border border-[#10b981]/40 bg-[#10b981]/10 p-5">
            <h2 className="mb-3 text-sm font-bold text-[#10b981]">{t('incomingChallenges')}</h2>
            <div className="space-y-2.5">
              {challenges.incoming.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3`}
                >
                  <div>
                    <div className="text-sm font-bold text-white">{c.from.username}</div>
                    <div className="text-xs text-slate-400">
                      {c.timeControl} • {c.from.rating} ELO •{' '}
                      <span className={c.isRated ? 'text-[#10b981]' : 'text-slate-300'}>
                        {c.isRated ? t('ratedMatch') : t('unratedMatch')}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespondChallenge(c.id, true)}
                      className="rounded-lg bg-[#10b981] px-3 py-1.5 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
                    >
                      {t('accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRespondChallenge(c.id, false)}
                      className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Private Invite Room */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Link2 className="h-4 w-4 text-[#10b981]" />
            {t('privateInviteRoom')}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {t('privateInviteDesc')}
          </p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              {t('friendMatchTypeLabel')}
            </span>
            <div className={`inline-flex rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-0.5`}>
              <button
                type="button"
                onClick={() => setFriendMatchRated(true)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  friendMatchRated
                    ? 'bg-[#10b981] text-[#05140A]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('ratedMatch')}
              </button>
              <button
                type="button"
                onClick={() => setFriendMatchRated(false)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  !friendMatchRated
                    ? 'bg-[#10b981] text-[#05140A]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('unratedMatch')}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCreateInvite()}
            className="mt-3 w-full rounded-xl bg-[#10b981] py-2.5 text-xs font-bold text-[#05140A] transition hover:bg-[#34d399]"
          >
            {t('createInviteCode', { tc: selectedTc })}
          </button>

          {invite && (
            <div
              className={`mt-3 flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3.5 py-2`}
            >
              <span className="font-mono-tabular text-sm font-bold text-[#10b981]">
                {invite.inviteCode}
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(invite.inviteCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#10b981]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t('copied') : t('copy')}
              </button>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t('invitePlaceholder')}
              className={`min-w-0 flex-1 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2 text-xs text-white outline-none focus:border-[#10b981]`}
            />
            <button
              type="button"
              onClick={() => void handleJoinInvite()}
              className="rounded-xl bg-[#10b981] px-4 py-2 text-xs font-bold text-[#05140A] transition hover:bg-[#34d399]"
            >
              {t('join')}
            </button>
          </div>
        </div>

        {/* Friends & Follow Search */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-4 w-4 text-[#10b981]" />
            {t('friendsAndFollows')}
          </h2>

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSearchSubmit()}
              placeholder={t('searchPlayerPlaceholder')}
              className={`min-w-0 flex-1 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2 text-xs text-white outline-none focus:border-[#10b981]`}
            />
            <button
              type="button"
              onClick={() => void handleSearchSubmit()}
              className="rounded-xl bg-[#10b981] px-3 py-2 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
              aria-label={t('friendsSearchBtn')}
            >
              <Search className="h-4 w-4" />
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="mt-3 space-y-2">
              {searchResults.map((u) => {
                const isFol = followingSet.has(u.username);
                return (
                  <div
                    key={u.id}
                    className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.username)}
                      className="text-xs font-semibold text-white hover:text-[#10b981]"
                    >
                      {u.username}
                    </button>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleFollowToggle(u.username, isFol)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#10b981] px-2.5 py-1 text-[11px] font-bold text-[#05140A] hover:bg-[#34d399]"
                      >
                        <UserPlus className="h-3 w-3" />
                        {isFol ? t('followingBtn') : t('followBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSendChallenge(u.username)}
                        className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-[#10b981] hover:bg-slate-700"
                      >
                        {t('challengeBtn')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t('friendsSummary', {
                friends: follows?.friends.length ?? 0,
                following: follows?.following.length ?? 0,
              })}
            </div>
            {(follows?.following ?? []).slice(0, 5).map((u) => (
              <div
                key={u.userId}
                className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2`}
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.username)}
                  className="text-left"
                >
                  <div className="text-xs font-bold text-white hover:text-[#10b981]">
                    {u.username}{' '}
                    {u.isMutualFriend && (
                      <span className="ml-1 rounded bg-[#10b981]/15 px-1.5 py-0.5 text-[10px] text-[#10b981]">
                        {t('friendBadge')}
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    {t('bestShort', { rating: u.bestRating })}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendChallenge(u.username)}
                  className="rounded-lg bg-[#10b981] px-3 py-1.5 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
                >
                  {t('requestMatch')}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Live Games (Spectate) */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Eye className="h-4 w-4 text-[#10b981]" />
              {t('liveGamesTitle')}
            </h2>
            <button
              type="button"
              onClick={() => void refreshSocial()}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Refresh"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {liveGames.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">{t('noLiveGames')}</p>
          ) : (
            <div className="mt-3 space-y-2">
              {liveGames.slice(0, 5).map((g) => (
                <div
                  key={g.gameId}
                  className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {g.white.username} vs {g.black.username}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {g.timeControl} • {t('movesCount', { count: g.moveCount })} •{' '}
                      {t('spectatorsCount', { count: g.spectatorCount })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGameReady(g.gameId, 'w')}
                    className="rounded-lg bg-[#10b981] px-3 py-1.5 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
                  >
                    {t('watchBtn')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Theme Switcher */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
            {t('backgroundTheme')}
          </div>
          <div className="flex items-center gap-3">
            {THEME_LIST.map((item) => (
              <button
                key={item.id}
                type="button"
                title={t(item.labelKey)}
                onClick={() => onSelectTheme(item.id)}
                className={`h-9 w-9 rounded-full border-2 transition ${
                  theme.id === item.id ? 'scale-110 border-[#10b981]' : 'border-slate-600'
                }`}
                style={{ backgroundColor: item.swatchHex }}
                aria-label={t(item.labelKey)}
              />
            ))}
          </div>
        </div>
      </aside>

      {/* Matchmaking Waiting Screen Modal */}
      {searching && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('matchmakingWaitTitle')}
        >
          <div
            className={`w-full max-w-md rounded-3xl border border-[#10b981]/40 ${theme.surfaceClass} p-8 text-center shadow-2xl`}
          >
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#10b981]/40 bg-[#10b981]/10">
              <Swords className="h-8 w-8 animate-pulse text-[#10b981]" />
            </div>
            <h2 className="text-xl font-extrabold text-white">{t('matchmakingWaitTitle')}</h2>
            <p className="mt-1.5 text-xs text-slate-400">{t('matchmakingWaitSubtitle')}</p>

            <div className="mt-6 grid grid-cols-3 gap-2.5">
              <div className={`rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3`}>
                <div className="text-[10px] font-bold uppercase text-slate-400">TC</div>
                <div className="font-mono-tabular mt-0.5 text-sm font-extrabold text-[#10b981]">
                  {searchingTc}
                </div>
              </div>
              <div className={`rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3`}>
                <div className="text-[10px] font-bold uppercase text-slate-400">{t('durationLabel')}</div>
                <div className="font-mono-tabular mt-0.5 text-sm font-extrabold text-white">
                  {String(Math.floor(waitSec / 60)).padStart(2, '0')}:
                  {String(waitSec % 60).padStart(2, '0')}
                </div>
              </div>
              <div className={`rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3`}>
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  {t('matchmakingEloRange')}
                </div>
                <div className="font-mono-tabular mt-0.5 text-sm font-extrabold text-slate-200">
                  {waitSec < 5
                    ? '±50'
                    : waitSec < 15
                      ? '±100'
                      : waitSec < 30
                        ? '±200'
                        : waitSec < 60
                          ? '±400'
                          : t('matchmakingUnlimited')}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleSearch}
              className="mt-6 w-full rounded-2xl border border-red-500/40 bg-red-500/15 py-3 text-sm font-bold text-red-300 transition hover:bg-red-500/25"
            >
              {t('matchmakingCancelBtn')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
