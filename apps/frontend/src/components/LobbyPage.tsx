import { useEffect, useState } from 'react';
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
import { Check, Copy, Eye, Link2, RefreshCw, Search, Swords, UserPlus, Users, X } from 'lucide-react';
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
import type { TypedClientSocket } from '../lib/socket.ts';
import { THEME_LIST, type ThemePalette } from '../lib/theme.ts';

interface LobbyPageProps {
  profile: UserProfileDTO;
  token: string;
  socket: TypedClientSocket | null;
  theme: ThemePalette;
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
  onSelectTheme,
  onOpenProfile,
  onGameReady,
  onOpenPractice,
}: LobbyPageProps) {
  const [selectedTc, setSelectedTc] = useState<TimeControlId>('3+0');
  const [searching, setSearching] = useState(false);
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
      setStatusMsg(`${byUsername} meydan okumanı reddetti.`);
      void refreshSocial();
    };
    socket.on('challenge:received', onChallenge);
    socket.on('challenge:declined', onDeclined);
    return () => {
      socket.off('challenge:received', onChallenge);
      socket.off('challenge:declined', onDeclined);
    };
  }, [socket]);

  function handleToggleSearch() {
    if (!socket) {
      setStatusMsg('WebSocket bağlantısı henüz kurulmadı.');
      return;
    }
    setStatusMsg(null);
    if (searching) {
      socket.emit('queue:leave', () => setSearching(false));
    } else {
      socket.emit('queue:join', { timeControl: selectedTc }, (ack) => {
        if (ack.ok) {
          setSearching(true);
        } else {
          setStatusMsg(ack.message);
        }
      });
    }
  }

  async function handleCreateInvite() {
    setStatusMsg(null);
    try {
      const created = await createInvite(token, { timeControl: selectedTc, isRated: false });
      setInvite(created);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Davet oluşturulamadı');
    }
  }

  async function handleJoinInvite() {
    if (!joinCode.trim()) return;
    setStatusMsg(null);
    try {
      const joined = await joinInvite(token, joinCode.trim());
      onGameReady(joined.gameId, joined.color);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Davete katılınamadı');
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
      setStatusMsg(err instanceof Error ? err.message : 'İşlem başarısız');
    }
  }

  async function handleSendChallenge(targetUsername: string) {
    setStatusMsg(null);
    try {
      await createChallenge(token, { targetUsername, timeControl: selectedTc, isRated: true });
      setStatusMsg(`${targetUsername} oyuncusuna ${selectedTc} maç daveti gönderildi.`);
      await refreshSocial();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Davet gönderilemedi');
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
      setStatusMsg(err instanceof Error ? err.message : 'İşlem başarısız');
    }
  }

  const followingSet = new Set(follows?.following.map((u) => u.username) ?? []);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[1.2fr_0.8fr]">
      {/* Left: Single-Page Time Control & Match Search */}
      <section
        className={`flex flex-col justify-between rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-6`}
      >
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              Süre Belirleme ve Maç Arama
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Zaman kontrolünü seç ve tek tıkla sana yakın ELO rakip ara.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TIME_CONTROLS.map((tc) => {
              const active = tc.id === selectedTc;
              return (
                <button
                  key={tc.id}
                  type="button"
                  disabled={searching}
                  onClick={() => setSelectedTc(tc.id)}
                  className={`rounded-2xl border p-5 text-left transition ${
                    active
                      ? 'border-[#4ADE80] bg-[#1B3B28]/70 text-white'
                      : `${theme.borderClass} ${theme.elevatedClass} text-zinc-300 hover:border-zinc-500`
                  } disabled:opacity-60`}
                >
                  <div
                    className={`text-[11px] font-bold ${
                      active ? 'text-[#4ADE80]' : 'text-zinc-400'
                    }`}
                  >
                    {tc.category}
                  </div>
                  <div className="font-mono-tabular mt-1 text-2xl font-bold">{tc.id}</div>
                  <div className="mt-1 text-xs text-zinc-400">
                    {tc.baseMs / 60_000} dk
                    {tc.incrementMs > 0 ? ` + ${tc.incrementMs / 1000} sn` : ''}
                  </div>
                </button>
              );
            })}
          </div>

          {statusMsg && (
            <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/10 px-4 py-2.5 text-xs text-[#86EFAC]">
              {statusMsg}
            </div>
          )}
        </div>

        <div className="mt-8 space-y-3">
          <button
            type="button"
            onClick={handleToggleSearch}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#4ADE80] px-6 py-4 text-base font-extrabold text-[#05140A] transition hover:bg-[#86EFAC]"
          >
            <Swords className="h-5 w-5" />
            {searching
              ? `Rakip Aranıyor (${selectedTc}) — İptal Et`
              : `MAÇ ARA (${selectedTc})`}
          </button>

          <button
            type="button"
            onClick={onOpenPractice}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} px-6 py-3 text-sm font-bold text-[#4ADE80] transition hover:border-[#4ADE80]`}
          >
            3D Yapay Zekaya Karşı Antrenman Yap (PvE)
          </button>
        </div>
      </section>

      {/* Right Sidebar: Invites + Follow/Friend Challenges + Theme */}
      <aside className="space-y-5">
        {/* Incoming Friend Challenges */}
        {challenges.incoming.length > 0 && (
          <div className="rounded-2xl border border-[#4ADE80]/50 bg-[#1B3B28]/40 p-5">
            <h2 className="mb-3 text-sm font-bold text-[#4ADE80]">Gelen Arkadaş Maçı Davetleri</h2>
            <div className="space-y-2.5">
              {challenges.incoming.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3`}
                >
                  <div>
                    <div className="text-sm font-bold text-white">{c.from.username}</div>
                    <div className="text-xs text-zinc-400">
                      {c.timeControl} • {c.from.rating} ELO
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespondChallenge(c.id, true)}
                      className="rounded-lg bg-[#4ADE80] px-3 py-1.5 text-xs font-bold text-[#05140A]"
                    >
                      Kabul
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRespondChallenge(c.id, false)}
                      className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300"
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
            <Link2 className="h-4 w-4 text-[#4ADE80]" />
            Özel Davet Odası
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Kod oluşturup arkadaşınla paylaş veya mevcut bir oda koduna katıl.
          </p>

          <button
            type="button"
            onClick={() => void handleCreateInvite()}
            className="mt-3 w-full rounded-xl bg-[#4ADE80] py-2.5 text-xs font-bold text-[#05140A] transition hover:bg-[#86EFAC]"
          >
            Davet Kodu Oluştur ({selectedTc})
          </button>

          {invite && (
            <div
              className={`mt-3 flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3.5 py-2`}
            >
              <span className="font-mono-tabular text-sm font-bold text-[#4ADE80]">
                {invite.inviteCode}
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(invite.inviteCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Kopyalandı' : 'Kopyala'}
              </button>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Davet kodu (ör. A1B2C3D4)"
              className={`min-w-0 flex-1 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2 text-xs text-white outline-none focus:border-[#4ADE80]`}
            />
            <button
              type="button"
              onClick={() => void handleJoinInvite()}
              className="rounded-xl bg-[#4ADE80] px-4 py-2 text-xs font-bold text-[#05140A] transition hover:bg-[#86EFAC]"
            >
              Katıl
            </button>
          </div>
        </div>

        {/* Friends & Follow Search */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-4 w-4 text-[#4ADE80]" />
            Arkadaşlar & Takipleşme
          </h2>

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSearchSubmit()}
              placeholder="Oyuncu ara..."
              className={`min-w-0 flex-1 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2 text-xs text-white outline-none focus:border-[#4ADE80]`}
            />
            <button
              type="button"
              onClick={() => void handleSearchSubmit()}
              className="rounded-xl bg-[#4ADE80] px-3 py-2 text-xs font-bold text-[#05140A]"
              aria-label="Ara"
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
                      className="text-xs font-semibold text-white hover:text-[#4ADE80]"
                    >
                      {u.username}
                    </button>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleFollowToggle(u.username, isFol)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#4ADE80] px-2.5 py-1 text-[11px] font-bold text-[#05140A]"
                      >
                        <UserPlus className="h-3 w-3" />
                        {isFol ? 'Takiptesin' : 'Takip Et'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSendChallenge(u.username)}
                        className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-[#4ADE80]"
                      >
                        Maç
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Arkadaşların ({follows?.friends.length ?? 0}) • Takip Edilen ({follows?.following.length ?? 0})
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
                  <div className="text-xs font-bold text-white hover:text-[#4ADE80]">
                    {u.username}{' '}
                    {u.isMutualFriend && (
                      <span className="ml-1 rounded bg-[#4ADE80]/15 px-1.5 py-0.5 text-[10px] text-[#4ADE80]">
                        Arkadaş
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-zinc-400">
                    En yüksek: {u.bestRating}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendChallenge(u.username)}
                  className="rounded-lg bg-[#4ADE80] px-3 py-1.5 text-xs font-bold text-[#05140A]"
                >
                  Maç İste
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Live Games (Spectate) */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Eye className="h-4 w-4 text-[#4ADE80]" />
              Canlı Maçlar (İzle)
            </h2>
            <button
              type="button"
              onClick={() => void refreshSocial()}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="Yenile"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {liveGames.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">Şu an devam eden canlı maç yok.</p>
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
                    <div className="text-[11px] text-zinc-400">
                      {g.timeControl} • {g.moveCount} hamle • {g.spectatorCount} izleyici
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGameReady(g.gameId, 'w')}
                    className="rounded-lg bg-[#4ADE80] px-3 py-1.5 text-xs font-bold text-[#05140A]"
                  >
                    İzle
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Theme Switcher */}
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
            Arka Plan Teması
          </div>
          <div className="flex items-center gap-3">
            {THEME_LIST.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => onSelectTheme(t.id)}
                className={`h-9 w-9 rounded-full border-2 transition ${
                  theme.id === t.id ? 'scale-110 border-[#4ADE80]' : 'border-zinc-600'
                }`}
                style={{ backgroundColor: t.swatchHex }}
                aria-label={t.label}
              />
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
