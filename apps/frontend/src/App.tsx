import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  GameReviewDTO,
  ThemeId,
  TimeControlId,
  UserProfileDTO,
} from '@chessing/shared';
import { Home, LogOut, Swords, Trophy, User, Users } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CrossedPawnsLogo } from './components/CrossedPawnsLogo.tsx';
import { HomePage } from './components/HomePage.tsx';
import { LobbyPage } from './components/LobbyPage.tsx';
import { SetPasswordForm } from './components/SetPasswordForm.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';

const FriendsPage = lazy(() =>
  import('./components/FriendsPage.tsx').then((m) => ({ default: m.FriendsPage })),
);
const GameReviewPage = lazy(() =>
  import('./components/GameReviewPage.tsx').then((m) => ({ default: m.GameReviewPage })),
);
const GameRoomPage = lazy(() =>
  import('./components/GameRoomPage.tsx').then((m) => ({ default: m.GameRoomPage })),
);
const LeaderboardPage = lazy(() =>
  import('./components/LeaderboardPage.tsx').then((m) => ({ default: m.LeaderboardPage })),
);
const PracticePage = lazy(() =>
  import('./components/PracticePage.tsx').then((m) => ({ default: m.PracticePage })),
);
const ProfilePage = lazy(() =>
  import('./components/ProfilePage.tsx').then((m) => ({ default: m.ProfilePage })),
);
import { ApiError, fetchFollows, syncProfile, updateSettings } from './lib/api.ts';
import { LanguageSelector, useI18n } from './lib/i18n.tsx';
import { connectSocket, type TypedClientSocket } from './lib/socket.ts';
import { supabase } from './lib/supabase.ts';
import { THEMES } from './lib/theme.ts';

type PageView = 'home' | 'lobby' | 'friends' | 'leaderboard' | 'profile' | 'practice';

export function App() {
  const { lang, t } = useI18n();
  const [showSplash, setShowSplash] = useState(true);
  const [page, setPage] = useState<PageView>('home');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileDTO | null>(null);
  const [socket, setSocket] = useState<TypedClientSocket | null>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const [searchingTc, setSearchingTc] = useState<TimeControlId | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [activeMatch, setActiveMatch] = useState<{ gameId: string; color: 'w' | 'b' } | null>(null);
  const [logoutHoldPct, setLogoutHoldPct] = useState(0);
  const logoutRafRef = useRef<number | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillRect, setPillRect] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  const pageRef = useRef<PageView>(page);
  pageRef.current = page;
  const profileIdRef = useRef<string | null>(null);
  profileIdRef.current = profile?.id ?? null;
  const [reviewTarget, setReviewTarget] = useState<{
    gameId?: string;
    initialReview?: GameReviewDTO;
  } | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const raw =
      searchParams.get('error_description') ??
      hashParams.get('error_description') ??
      searchParams.get('error') ??
      hashParams.get('error');
    if (raw) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    return raw;
  });
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    const saved = localStorage.getItem('chessing_theme') as ThemeId | null;
    return saved && saved in THEMES ? saved : 'grayish-black';
  });

  const theme = THEMES[themeId];

  useLayoutEffect(() => {
    const activeBtn = tabBtnRefs.current[page];
    const navEl = navRef.current;
    if (!activeBtn || !navEl) {
      setPillRect((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    setPillRect({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      opacity: 1,
    });
  }, [page, lang, unreadDmCount, profile?.id, showSplash]);

  useEffect(() => {
    if (!supabase) return;

    const handleSession = async (
      token: string | undefined,
      meta?: { username?: string; avatarUrl?: string },
    ) => {
      setAccessToken(token ?? null);
      if (!token) {
        setProfile(null);
        return;
      }
      setOauthError(null);
      try {
        let synced: UserProfileDTO;
        try {
          synced = await syncProfile(token, {
            ...(meta?.username ? { username: meta.username } : {}),
            ...(meta?.avatarUrl ? { avatarUrl: meta.avatarUrl } : {}),
          });
        } catch (err) {
          if (err instanceof ApiError && err.code === 'USERNAME_PROFANE' && meta?.username) {
            synced = await syncProfile(token, {
              ...(meta?.avatarUrl ? { avatarUrl: meta.avatarUrl } : {}),
            });
          } else {
            throw err;
          }
        }
        setProfile(synced);
        if (synced.theme && synced.theme in THEMES) {
          setThemeId(synced.theme);
          localStorage.setItem('chessing_theme', synced.theme);
        }
      } catch {
        // Keep UI responsive
      }
    };

    const extractMeta = (userMeta?: Record<string, unknown>) => ({
      username: typeof userMeta?.username === 'string' ? userMeta.username : undefined,
      avatarUrl:
        typeof userMeta?.avatar_url === 'string'
          ? userMeta.avatar_url
          : typeof userMeta?.picture === 'string'
            ? userMeta.picture
            : undefined,
    });

    supabase.auth.getSession().then(({ data }) => {
      void handleSession(data.session?.access_token, extractMeta(data.session?.user.user_metadata));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      void handleSession(session?.access_token, extractMeta(session?.user.user_metadata));
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!accessToken) {
      setSocket(null);
      return;
    }

    const s = connectSocket(accessToken);
    setSocket(s);
    s.on('disconnect', () => {
      setSearchingTc(null);
    });
    s.on('queue:matched', ({ gameId, color }) => {
      setSearchingTc(null);
      setActiveMatch({ gameId, color });
    });
    s.on('dm:received', (msg) => {
      if (pageRef.current !== 'friends' && msg.senderId !== profileIdRef.current) {
        setUnreadDmCount((c) => c + 1);
      }
    });

    void fetchFollows(accessToken)
      .then((res) => {
        const total = res.friends.reduce((sum, f) => sum + (f.unreadCount ?? 0), 0);
        setUnreadDmCount(total);
      })
      .catch(() => {});

    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [accessToken]);

  async function handleSelectTheme(nextTheme: ThemeId) {
    setThemeId(nextTheme);
    localStorage.setItem('chessing_theme', nextTheme);
    if (accessToken) {
      try {
        const updated = await updateSettings(accessToken, { theme: nextTheme });
        setProfile(updated);
      } catch {
        // Local theme already updated
      }
    }
  }

  function startLogoutHold() {
    if (logoutRafRef.current !== null) cancelAnimationFrame(logoutRafRef.current);
    const start = performance.now();
    const duration = 850;
    const step = (now: number) => {
      const pct = Math.min(100, ((now - start) / duration) * 100);
      setLogoutHoldPct(pct);
      if (pct >= 100) {
        logoutRafRef.current = null;
        setLogoutHoldPct(0);
        void handleSignOut();
      } else {
        logoutRafRef.current = requestAnimationFrame(step);
      }
    };
    logoutRafRef.current = requestAnimationFrame(step);
  }

  function cancelLogoutHold() {
    if (logoutRafRef.current !== null) {
      cancelAnimationFrame(logoutRafRef.current);
      logoutRafRef.current = null;
    }
    setLogoutHoldPct(0);
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setAccessToken(null);
    setActiveMatch(null);
  }

  function handleProfileUpdated(updated: UserProfileDTO) {
    if (!profileUsername || profileUsername === profile?.username) {
      setProfileUsername(updated.username);
    }
    setProfile(updated);
  }

  function openProfile(username: string) {
    setProfileUsername(username);
    setPage('profile');
  }

  if (showSplash) {
    return <SplashScreen onDone={() => setShowSplash(false)} />;
  }

  if (!accessToken || !profile) {
    return <AuthScreen initialError={oauthError} />;
  }

  if (passwordRecovery) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] px-4">
        <div className="w-full max-w-md rounded-2xl border border-[#1E2026] bg-[#0A0B0E] p-7">
          <SetPasswordForm onDone={() => setTimeout(() => setPasswordRecovery(false), 1200)} />
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen pb-16 md:pb-0 ${theme.bgClass} text-slate-100 transition-colors duration-200`}>
      <header className={`sticky top-0 z-30 border-b ${theme.borderClass} ${theme.surfaceClass}/95 backdrop-blur`}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setReviewTarget(null);
              setActiveMatch(null);
              setPage('home');
            }}
            className="flex items-center gap-2.5"
          >
            <CrossedPawnsLogo size={36} glow />
            <span className="font-signature text-3xl text-white">Chessing</span>
          </button>

          <nav ref={navRef} className="relative hidden items-center gap-1.5 text-sm font-semibold md:flex">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 rounded-xl bg-[#10b981]/15 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                left: pillRect.left,
                width: pillRect.width,
                opacity: pillRect.opacity,
              }}
            />
            {(
              [
                ['home', t('navHome')],
                ['lobby', t('navLobby')],
                ['friends', t('navFriends')],
                ['leaderboard', t('navLeaderboard')],
                ['profile', t('navProfile')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                ref={(el) => {
                  tabBtnRefs.current[id] = el;
                }}
                type="button"
                onClick={() => {
                  if (id === 'profile') setProfileUsername(profile.username);
                  setReviewTarget(null);
                  setActiveMatch(null);
                  setPage(id);
                }}
                className={`toggle-squash relative z-10 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition-colors ${
                  page === id
                    ? 'text-[#10b981]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>{label}</span>
                {id === 'friends' && unreadDmCount > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#10b981] px-1 text-[10px] font-extrabold text-[#05140A]">
                    {unreadDmCount}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <LanguageSelector />

            <button
              type="button"
              onClick={() => openProfile(profile.username)}
              className="toggle-squash inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 px-3 py-1 font-semibold text-white ring-1 ring-slate-700 transition hover:ring-[#10b981]"
            >
              <span>{profile.username}</span>
              <span className="font-mono-tabular text-[11px] font-bold text-[#10b981]">
                ({Math.max(1200, ...profile.ratings.map((r) => r.rating))})
              </span>
            </button>

            <button
              type="button"
              onPointerDown={startLogoutHold}
              onPointerUp={cancelLogoutHold}
              onPointerLeave={cancelLogoutHold}
              onPointerCancel={cancelLogoutHold}
              title={t('signOut')}
              className="toggle-squash relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-slate-700 bg-slate-900 px-3.5 py-1 font-bold text-slate-200 transition hover:border-red-500/60 hover:text-white select-none"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 bg-red-500/35 transition-[width] duration-75"
                style={{ width: `${logoutHoldPct}%` }}
              />
              <LogOut className="relative z-10 h-3 w-3 text-red-400" />
              <span className="relative z-10">{t('signOut')}</span>
            </button>
          </div>
        </div>
      </header>

      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6">
            <div className="h-8 w-48 animate-pulse rounded-xl bg-slate-800/80" />
            <div className="h-72 w-full animate-pulse rounded-3xl bg-slate-800/60" />
          </div>
        }
      >
      {reviewTarget ? (
        <GameReviewPage
          gameId={reviewTarget.gameId}
          initialReview={reviewTarget.initialReview}
          theme={theme}
          onExit={() => setReviewTarget(null)}
        />
      ) : activeMatch ? (
        <GameRoomPage
          gameId={activeMatch.gameId}
          profile={profile}
          socket={socket}
          theme={theme}
          onExit={() => setActiveMatch(null)}
          onReviewGame={(gameId) => {
            setActiveMatch(null);
            setReviewTarget({ gameId });
          }}
        />
      ) : (
        <>
          {page === 'home' && (
            <HomePage
              profile={profile}
              token={accessToken}
              theme={theme}
              onGoToLobby={() => setPage('lobby')}
              onGoToPractice={() => setPage('practice')}
              onReviewGame={(gameId) => setReviewTarget({ gameId })}
            />
          )}

          {page === 'lobby' && (
            <LobbyPage
              profile={profile}
              token={accessToken}
              socket={socket}
              theme={theme}
              searchingTc={searchingTc}
              onSearchingChange={setSearchingTc}
              onSelectTheme={handleSelectTheme}
              onOpenProfile={openProfile}
              onGameReady={(gameId, color) => {
                setSearchingTc(null);
                setActiveMatch({ gameId, color });
              }}
              onOpenPractice={() => setPage('practice')}
            />
          )}

          {page === 'practice' && (
            <PracticePage
              username={profile.username}
              theme={theme}
              onExit={() => setPage('lobby')}
              onReviewPractice={(initialReview) => setReviewTarget({ initialReview })}
            />
          )}

          {page === 'friends' && (
            <FriendsPage
              token={accessToken}
              viewer={profile}
              socket={socket}
              theme={theme}
              onOpenProfile={openProfile}
              onUnreadCountChange={setUnreadDmCount}
            />
          )}

          {page === 'leaderboard' && (
            <LeaderboardPage theme={theme} onOpenProfile={openProfile} />
          )}

          {page === 'profile' && (
            <ProfilePage
              viewer={profile}
              targetUsername={profileUsername ?? profile.username}
              token={accessToken}
              theme={theme}
              onProfileUpdated={handleProfileUpdated}
              onSelectTheme={handleSelectTheme}
              onReviewGame={(gameId) => setReviewTarget({ gameId })}
            />
          )}
        </>
      )}
      </Suspense>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className={`fixed right-0 bottom-0 left-0 z-30 grid grid-cols-5 border-t ${theme.borderClass} ${theme.surfaceClass}/95 backdrop-blur md:hidden`}
      >
        {(
          [
            ['home', t('navHome'), Home],
            ['lobby', t('navLobby'), Swords],
            ['friends', t('navFriends'), Users],
            ['leaderboard', t('navLeaderboard'), Trophy],
            ['profile', t('navProfile'), User],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = page === id && !activeMatch && !reviewTarget;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'profile') setProfileUsername(profile.username);
                setReviewTarget(null);
                setActiveMatch(null);
                setPage(id);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition ${
                active ? 'text-[#10b981]' : 'text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-[64px] truncate">{label}</span>
              {id === 'friends' && unreadDmCount > 0 && (
                <span className="absolute top-1.5 right-3 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#10b981] px-1 text-[9px] font-extrabold text-[#05140A]">
                  {unreadDmCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
