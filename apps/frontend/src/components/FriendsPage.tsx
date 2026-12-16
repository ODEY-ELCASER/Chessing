import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  ClientToServerEvents,
  DirectMessageDTO,
  FollowUserDTO,
  ServerToClientEvents,
  UserProfileDTO,
} from '@chessing/shared';
import type { Socket } from 'socket.io-client';
import {
  ArrowLeft,
  MessageSquare,
  Search,
  Send,
  Swords,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  createChallenge,
  fetchDirectMessages,
  fetchFollows,
  followUser,
  searchUsers,
  sendDirectMessage,
  unfollowUser,
} from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { ThemePalette } from '../lib/theme.ts';

interface FriendsPageProps {
  token: string | null;
  viewer: UserProfileDTO | null;
  socket: Socket<ServerToClientEvents, ClientToServerEvents> | null;
  theme: ThemePalette;
  onOpenProfile: (username: string) => void;
  onUnreadCountChange?: (totalUnread: number) => void;
}

export function FriendsPage({
  token,
  viewer,
  socket,
  theme,
  onOpenProfile,
  onUnreadCountChange,
}: FriendsPageProps) {
  const { t } = useI18n();
  const [friends, setFriends] = useState<FollowUserDTO[]>([]);
  const [followers, setFollowers] = useState<FollowUserDTO[]>([]);
  const [following, setFollowing] = useState<FollowUserDTO[]>([]);
  const [selectedUsername, setSelectedUsername] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessageDTO[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [chatText, setChatText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; username: string; avatarUrl: string | null }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [friendMatchRated, setFriendMatchRated] = useState(true);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>('list');

  const selectedUsernameRef = useRef<string | null>(null);
  selectedUsernameRef.current = selectedUsername;
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  function syncTotalUnread(list: FollowUserDTO[]) {
    const total = list.reduce((sum, f) => sum + (f.unreadCount ?? 0), 0);
    onUnreadCountChange?.(total);
  }

  async function loadFollowOverview(autoSelect = false) {
    if (!token) return;
    setLoadingFriends(true);
    try {
      const overview = await fetchFollows(token);
      setFriends(overview.friends);
      setFollowers(overview.followers);
      setFollowing(overview.following);
      syncTotalUnread(overview.friends);
      if (autoSelect && !selectedUsernameRef.current && overview.friends.length > 0) {
        setSelectedUsername(overview.friends[0]!.username);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingFriends(false);
    }
  }

  useEffect(() => {
    if (!token || !viewer) return;
    void loadFollowOverview(true);
  }, [token, viewer?.id]);

  async function loadConversation(username: string) {
    if (!token) return;
    setLoadingMessages(true);
    setChatError(null);
    try {
      const data = await fetchDirectMessages(token, username);
      setMessages(data.messages);
      setFriends((prev) => {
        const next = prev.map((f) =>
          f.username.toLowerCase() === username.toLowerCase()
            ? { ...f, unreadCount: 0, isOnline: data.friend.isOnline }
            : f,
        );
        syncTotalUnread(next);
        return next;
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to load messages');
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }

  useEffect(() => {
    if (!selectedUsername || !token) return;
    void loadConversation(selectedUsername);
  }, [selectedUsername, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedUsername]);

  useEffect(() => {
    if (!socket || !viewer) return;

    const onDmReceived = (msg: DirectMessageDTO) => {
      const activeUser = selectedUsernameRef.current;
      const otherUsername =
        msg.senderId === viewer.id ? msg.recipientUsername : msg.senderUsername;

      if (activeUser && activeUser.toLowerCase() === otherUsername.toLowerCase()) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.senderId !== viewer.id && token) {
          void fetchDirectMessages(token, activeUser).catch(() => {});
        }
      } else if (msg.senderId !== viewer.id) {
        setFriends((prev) => {
          const next = prev.map((f) =>
            f.userId === msg.senderId ? { ...f, unreadCount: (f.unreadCount ?? 0) + 1 } : f,
          );
          syncTotalUnread(next);
          return next;
        });
      }
    };

    socket.on('dm:received', onDmReceived);
    return () => {
      socket.off('dm:received', onDmReceived);
    };
  }, [socket, viewer?.id, token]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || !token) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await searchUsers(q, token);
      setSearchResults(res.users.filter((u) => u.id !== viewer?.id));
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleFollow(username: string) {
    if (!token) return;
    try {
      const res = await followUser(token, username);
      await loadFollowOverview(false);
      if (res.isMutualFriend) {
        setSelectedUsername(username);
      }
      setSearchResults((prev) => prev.filter((u) => u.username !== username));
    } catch {
      // ignore
    }
  }

  async function handleUnfollow(username: string) {
    if (!token) return;
    try {
      await unfollowUser(token, username);
      if (selectedUsername?.toLowerCase() === username.toLowerCase()) {
        setSelectedUsername(null);
        setMessages([]);
      }
      await loadFollowOverview(false);
    } catch {
      // ignore
    }
  }

  async function handleChallenge(username: string) {
    if (!token) return;
    try {
      await createChallenge(token, {
        targetUsername: username,
        timeControl: '3+0',
        isRated: friendMatchRated,
      });
      setActionNotice(t('friendsChallengeSent', { username }));
      setTimeout(() => setActionNotice(null), 3500);
    } catch {
      // ignore
    }
  }

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!token || !selectedUsername || sending) return;
    const text = chatText.trim();
    if (!text) return;

    setSending(true);
    setChatError(null);

    if (socket?.connected) {
      socket.emit('dm:send', { recipientUsername: selectedUsername, text }, (ack) => {
        setSending(false);
        if (!ack.ok) {
          setChatError(ack.message);
          return;
        }
        setChatText('');
        setMessages((prev) => (prev.some((m) => m.id === ack.data.id) ? prev : [...prev, ack.data]));
      });
      return;
    }

    try {
      const msg = await sendDirectMessage(token, selectedUsername, text);
      setChatText('');
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  }

  if (!token || !viewer) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div
          className={`rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-10 text-center`}
        >
          <Users className="mx-auto h-10 w-10 text-[#10b981]" />
          <h2 className="mt-4 text-xl font-bold text-white">{t('friendsTitle')}</h2>
          <p className="mt-2 text-sm text-slate-400">{t('friendsAuthRequired')}</p>
        </div>
      </div>
    );
  }

  const selectedFriend =
    friends.find((f) => f.username.toLowerCase() === selectedUsername?.toLowerCase()) ?? null;
  const incomingRequests = followers.filter((f) => !f.isMutualFriend);
  const nonMutualFollowing = following.filter((f) => !f.isMutualFriend);
  const followingUsernameSet = new Set(following.map((f) => f.username.toLowerCase()));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-white">
            <Users className="h-6 w-6 text-[#10b981]" />
            {t('friendsTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-400">{t('friendsSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400">
              {t('friendMatchTypeLabel')}
            </span>
            <div className={`inline-flex rounded-xl border ${theme.borderClass} ${theme.surfaceClass} p-0.5`}>
              <button
                type="button"
                onClick={() => setFriendMatchRated(true)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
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
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  !friendMatchRated
                    ? 'bg-[#10b981] text-[#05140A]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('unratedMatch')}
              </button>
            </div>
          </div>
          {actionNotice && (
            <div className="rounded-xl border border-[#10b981]/40 bg-[#10b981]/10 px-4 py-2 text-xs font-semibold text-[#34d399]">
              {actionNotice}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left column: Search, Friends, Requests */}
        <div className={`${mobilePane === 'chat' && selectedFriend ? 'hidden lg:block' : 'block'} space-y-4`}>
          <div
            className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4 space-y-3`}
          >
            <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('friendsSearchPlaceholder')}
                  className={`w-full rounded-xl border ${theme.borderClass} ${theme.elevatedClass} py-2 pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-[#10b981]`}
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-xl bg-[#10b981] px-3 py-2 text-xs font-bold text-[#05140A] transition hover:bg-[#34d399] disabled:opacity-50"
              >
                {t('friendsSearchBtn')}
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-800/80 pt-2">
                {searchResults.map((u) => {
                  const alreadyFollowing = followingUsernameSet.has(u.username.toLowerCase());
                  return (
                    <div
                      key={u.id}
                      className={`flex items-center justify-between rounded-xl ${theme.elevatedClass} px-3 py-2`}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(u.username)}
                        className="truncate text-xs font-semibold text-white hover:text-[#10b981]"
                      >
                        {u.username}
                      </button>
                      {alreadyFollowing ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#10b981]">
                          <UserCheck className="h-3 w-3" />
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleFollow(u.username)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#10b981]/15 px-2.5 py-1 text-[11px] font-bold text-[#10b981] hover:bg-[#10b981]/25"
                        >
                          <UserPlus className="h-3 w-3" />
                          {t('friendsFollowBtn')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mutual Friends List */}
          <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {t('friendsListTitle')} ({friends.length})
              </span>
            </div>

            {loadingFriends && friends.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">...</div>
            ) : friends.length === 0 ? (
              <p className="py-4 text-xs leading-relaxed text-slate-400">{t('friendsEmpty')}</p>
            ) : (
              <div className="space-y-1.5">
                {friends.map((friend) => {
                  const active =
                    selectedUsername?.toLowerCase() === friend.username.toLowerCase();
                  return (
                    <div
                      key={friend.userId}
                      className={`flex items-center justify-between rounded-xl border p-2.5 transition ${
                        active
                          ? 'border-[#10b981] bg-[#10b981]/15'
                          : `${theme.borderClass} ${theme.elevatedClass} hover:border-slate-600`
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUsername(friend.username);
                          setMobilePane('chat');
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <div className="relative shrink-0">
                          {friend.avatarUrl ? (
                            <img
                              src={friend.avatarUrl}
                              alt={friend.username}
                              className="h-9 w-9 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#10b981]/15 text-xs font-bold text-[#10b981]">
                              {friend.username[0]?.toUpperCase() ?? '?'}
                            </div>
                          )}
                          <span
                            title={
                              friend.isOnline
                                ? t('friendsStatusOnline')
                                : t('friendsStatusOffline')
                            }
                            className={`absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#0f172a] ${
                              friend.isOnline ? 'bg-[#10b981]' : 'bg-slate-600'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-white">
                            {friend.username}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {friend.isOnline
                              ? t('friendsStatusOnline')
                              : t('friendsStatusOffline')}{' '}
                            • {friend.bestRating}
                          </div>
                        </div>
                      </button>

                      <div className="ml-2 flex items-center gap-1.5">
                        {(friend.unreadCount ?? 0) > 0 && (
                          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#10b981] px-1.5 text-[10px] font-extrabold text-[#05140A]">
                            {friend.unreadCount}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleChallenge(friend.username)}
                          title={t('friendsChallengeBlitz')}
                          className="rounded-lg border border-slate-700 p-1.5 text-slate-300 transition hover:border-[#10b981] hover:text-[#10b981]"
                        >
                          <Swords className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Incoming Follower Requests (one-click Add Friend) */}
          {incomingRequests.length > 0 && (
            <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}>
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                {t('friendsRequestsTitle')} ({incomingRequests.length})
              </div>
              <div className="space-y-1.5">
                {incomingRequests.map((u) => (
                  <div
                    key={u.userId}
                    className={`flex items-center justify-between rounded-xl ${theme.elevatedClass} px-3 py-2`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.username)}
                      className="truncate text-xs font-semibold text-white hover:text-[#10b981]"
                    >
                      {u.username}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFollow(u.username)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#10b981] px-2.5 py-1 text-[11px] font-bold text-[#05140A] hover:bg-[#34d399]"
                    >
                      <UserPlus className="h-3 w-3" />
                      {t('friendsFollowBackBtn')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Outgoing one-way follows */}
          {nonMutualFollowing.length > 0 && (
            <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}>
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                {t('friendsFollowingTitle')} ({nonMutualFollowing.length})
              </div>
              <div className="space-y-1.5">
                {nonMutualFollowing.map((u) => (
                  <div
                    key={u.userId}
                    className={`flex items-center justify-between rounded-xl ${theme.elevatedClass} px-3 py-2`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.username)}
                      className="truncate text-xs font-semibold text-white hover:text-[#10b981]"
                    >
                      {u.username}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUnfollow(u.username)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-red-400/50 hover:text-red-300"
                    >
                      <UserMinus className="h-3 w-3" />
                      {t('friendsUnfollowBtn')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column: Direct Message Chat */}
        <div
          className={`${mobilePane === 'chat' && selectedFriend ? 'flex' : 'hidden lg:flex'} min-h-[520px] flex-col rounded-2xl border ${theme.borderClass} ${theme.surfaceClass}`}
        >
          {!selectedFriend ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <MessageSquare className="h-10 w-10 text-[#10b981]/80" />
              <p className="mt-3 max-w-sm text-sm text-slate-400">{t('friendsSelectPrompt')}</p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-b ${theme.borderClass} px-4 py-3.5 sm:px-5`}
              >
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setMobilePane('list')}
                    className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:text-white lg:hidden"
                    aria-label={t('goBack')}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  {selectedFriend.avatarUrl ? (
                    <img
                      src={selectedFriend.avatarUrl}
                      alt={selectedFriend.username}
                      className="h-9 w-9 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#10b981]/15 text-xs font-bold text-[#10b981]">
                      {selectedFriend.username[0]?.toUpperCase() ?? '?'}
                    </div>
                  )}
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenProfile(selectedFriend.username)}
                      className="text-sm font-bold text-white hover:text-[#10b981]"
                    >
                      {selectedFriend.username}
                    </button>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          selectedFriend.isOnline ? 'bg-[#10b981]' : 'bg-slate-600'
                        }`}
                      />
                      <span>
                        {selectedFriend.isOnline
                          ? t('friendsStatusOnline')
                          : t('friendsStatusOffline')}
                      </span>
                      <span>•</span>
                      <span>{t('friendsChatHeaderNote')}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleChallenge(selectedFriend.username)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#10b981] px-3 py-1.5 text-xs font-bold text-[#05140A] transition hover:bg-[#34d399]"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    {t('friendsChallengeBlitz')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUnfollow(selectedFriend.username)}
                    title={t('friendsUnfollowBtn')}
                    className="rounded-xl border border-slate-700 p-2 text-slate-400 transition hover:border-red-400/50 hover:text-red-300"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4 max-h-[420px]">
                {loadingMessages ? (
                  <div className="py-12 text-center text-xs text-slate-500">...</div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    {t('friendsChatEmpty')}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === viewer.id;
                    const timeStr = new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                            isMine
                              ? 'bg-[#10b981] text-[#05140A]'
                              : `border ${theme.borderClass} ${theme.elevatedClass} text-slate-100`
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.text}</p>
                          <div
                            className={`mt-1 text-[10px] ${
                              isMine ? 'text-[#05140A]/70' : 'text-slate-500'
                            }`}
                          >
                            {timeStr}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {chatError && (
                <div className="mx-5 mb-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
                  {chatError}
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className={`flex items-center gap-2 border-t ${theme.borderClass} p-3.5`}
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={500}
                  placeholder={t('friendsChatPlaceholder')}
                  className={`min-w-0 flex-1 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#10b981]`}
                />
                <button
                  type="submit"
                  disabled={sending || !chatText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10b981] px-4 py-2.5 text-sm font-bold text-[#05140A] transition hover:bg-[#34d399] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{t('friendsChatSend')}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
