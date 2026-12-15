import { useEffect, useState } from 'react';
import type { GameSummaryDTO, UserProfileDTO } from '@chessing/shared';
import { Bot, Microscope, Swords, Trophy } from 'lucide-react';
import { fetchUserGames } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { ThemePalette } from '../lib/theme.ts';
import { MiniChessBoard2D } from './MiniChessBoard2D.tsx';

interface HomePageProps {
  profile: UserProfileDTO;
  token: string;
  theme: ThemePalette;
  onGoToLobby: () => void;
  onGoToPractice: () => void;
  onReviewGame: (gameId: string) => void;
}

const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const SHOWCASE_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

export function HomePage({
  profile,
  token,
  theme,
  onGoToLobby,
  onGoToPractice,
  onReviewGame,
}: HomePageProps) {
  const { t } = useI18n();
  const [recentGames, setRecentGames] = useState<GameSummaryDTO[]>([]);
  const [loadingGames, setLoadingGames] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingGames(true);
    fetchUserGames(profile.username, 3, token)
      .then((res) => {
        if (active) setRecentGames(res.games);
      })
      .catch(() => {
        if (active) setRecentGames([]);
      })
      .finally(() => {
        if (active) setLoadingGames(false);
      });
    return () => {
      active = false;
    };
  }, [profile.username, token]);

  const hasGames = recentGames.length > 0;
  const previewFen = recentGames[0]?.finalFen ?? SHOWCASE_FEN;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Main Hero: Left 2D Board Showcase + Right Ratings & Quick Play CTAs */}
      <div className="grid items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        <div
          className={`flex flex-col items-center justify-center rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-6 shadow-2xl`}
        >
          <div className="rounded-2xl border border-slate-700 bg-[#0f172a] p-2.5 shadow-inner">
            <MiniChessBoard2D fen={previewFen} sizePx={320} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
            <span className="rounded-full border border-[#10b981]/30 bg-[#10b981]/10 px-3 py-1 font-semibold text-[#10b981]">
              {hasGames ? t('latestBadge') : '2D Classic'}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 font-medium">
              {profile.username}
            </span>
          </div>
        </div>

        <section className="flex flex-col justify-between gap-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {hasGames
                ? t('welcomeBackUser', { name: profile.username })
                : t('welcomeUser', { name: profile.username })}
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
              {hasGames ? t('welcomeBackDesc') : t('welcomeEmptyDesc')}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {profile.ratings.map((r) => (
              <div
                key={r.category}
                className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4 transition hover:border-[#10b981]/50`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                  <Trophy className="h-3.5 w-3.5 text-[#10b981]" />
                  {r.category}
                </div>
                <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-white">
                  {r.rating}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {t('matchCountUnit', { count: r.gamesPlayed })}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={onGoToLobby}
              className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#10b981] px-8 py-4 text-base font-extrabold text-[#05140A] shadow-lg transition hover:bg-[#34d399]"
            >
              <Swords className="h-5 w-5" />
              {t('playCta')}
            </button>

            <button
              type="button"
              onClick={onGoToPractice}
              className={`flex w-full items-center justify-center gap-2.5 rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} px-6 py-3.5 text-sm font-bold text-[#10b981] transition hover:border-[#10b981]`}
            >
              <Bot className="h-4 w-4" />
              {t('practiceCta')}
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Strip: Recent 3 Matches */}
      {(loadingGames || hasGames) && (
        <section
          className={`rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-6`}
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-white">{t('recent3Title')}</h2>
            <span className="text-xs font-semibold text-[#10b981]">{t('newestFirst')}</span>
          </div>

          {loadingGames ? (
            <div className="py-10 text-center text-sm text-slate-400">{t('gamesLoading')}</div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {recentGames.map((g, idx) => {
                const isWhite = g.white.userId === profile.id;
                const opponent = isWhite ? g.black : g.white;
                const myDelta = isWhite ? g.white.ratingDelta : g.black.ratingDelta;
                const didWin =
                  (isWhite && g.result === '1-0') || (!isWhite && g.result === '0-1');

                return (
                  <button
                    key={g.gameId}
                    type="button"
                    onClick={() => onReviewGame(g.gameId)}
                    className={`flex items-center gap-3.5 rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} p-3.5 text-left transition hover:border-[#10b981]`}
                  >
                    <MiniChessBoard2D fen={g.finalFen ?? DEFAULT_FEN} sizePx={88} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] font-bold text-[#10b981]">
                        #{idx + 1} • {g.category} {g.timeControl}
                      </div>
                      <div className="truncate text-sm font-bold text-white">
                        vs {opponent.username}
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>{g.result ?? g.status}</span>
                        {myDelta !== null && (
                          <span
                            className={`font-mono-tabular font-bold ${
                              didWin
                                ? 'text-[#10b981]'
                                : g.result === '1/2-1/2'
                                  ? 'text-slate-300'
                                  : 'text-red-400'
                            }`}
                          >
                            {myDelta >= 0 ? `+${myDelta}` : myDelta}
                          </span>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10b981]">
                        <Microscope className="h-3 w-3" />
                        {t('inspectBtn')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
