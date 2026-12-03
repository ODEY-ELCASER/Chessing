import { useEffect, useState } from 'react';
import type { GameSummaryDTO, UserProfileDTO } from '@chessing/shared';
import { Swords, Trophy } from 'lucide-react';
import { fetchUserGames } from '../lib/api.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { CrossedPawnsLogo } from './CrossedPawnsLogo.tsx';
import { MiniChessBoard2D } from './MiniChessBoard2D.tsx';

interface HomePageProps {
  profile: UserProfileDTO;
  token: string;
  theme: ThemePalette;
  onGoToLobby: () => void;
  onReviewGame: (gameId: string) => void;
}

const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function HomePage({ profile, token, theme, onGoToLobby, onReviewGame }: HomePageProps) {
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

  if (!loadingGames && !hasGames) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-76px)] max-w-4xl flex-col justify-between px-6 py-12">
        <div />
        <div
          className={`flex flex-col items-center rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} px-8 py-14 text-center shadow-xl`}
        >
          <CrossedPawnsLogo size={92} glow />
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Hoşgeldiniz, {profile.username}
          </h1>
          <p className="mt-3 max-w-md text-sm text-zinc-400">
            Henüz oynanmış maçın yok. İlk maçını oynadığında son 3 maçının mat pozisyonları
            sağ tarafta görünecek.
          </p>

          <div className="mt-7 grid w-full max-w-lg grid-cols-3 gap-3">
            {profile.ratings.map((r) => (
              <div
                key={r.category}
                className={`rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3`}
              >
                <div className="text-[11px] font-bold text-[#4ADE80]">{r.category}</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-white">
                  {r.rating}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-8">
          <button
            type="button"
            onClick={onGoToLobby}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#4ADE80] px-8 py-5 text-lg font-extrabold text-[#05140A] shadow-lg transition hover:bg-[#86EFAC]"
          >
            <Swords className="h-6 w-6" />
            OYNA — Süre Belirle ve Maç Ara
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-76px)] max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Tekrar Hoşgeldin, {profile.username}
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Anlık ELO puanların aşağıda; süre seçip yeni maça girmek için Oyna düğmesine bas.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {profile.ratings.map((r) => (
              <div
                key={r.category}
                className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                  <Trophy className="h-3.5 w-3.5 text-[#4ADE80]" />
                  {r.category}
                </div>
                <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-white">
                  {r.rating}
                </div>
                <div className="mt-1 text-xs text-zinc-500">{r.gamesPlayed} maç</div>
              </div>
            ))}
          </div>
        </div>

        <div
          className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-6`}
        >
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Hızlı Maç Başlat • Tek Tıkla Süre Seçimi
          </p>
          <button
            type="button"
            onClick={onGoToLobby}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#4ADE80] px-8 py-5 text-lg font-extrabold text-[#05140A] shadow-lg transition hover:bg-[#86EFAC]"
          >
            <Swords className="h-6 w-6" />
            OYNA — Süre Belirle ve Maç Ara
          </button>
        </div>
      </section>

      <aside
        className={`flex flex-col gap-4 rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-6`}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Son 3 Maçın Pozisyonları</h2>
          <span className="text-xs font-semibold text-[#4ADE80]">En Yeni Üstte</span>
        </div>

        {loadingGames ? (
          <div className="py-12 text-center text-sm text-zinc-400">Maçlar yükleniyor...</div>
        ) : (
          <div className="space-y-3">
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
                  className={`flex w-full items-center gap-4 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-3.5 text-left transition hover:border-[#4ADE80]`}
                >
                  <MiniChessBoard2D fen={g.finalFen ?? DEFAULT_FEN} sizePx={112} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] font-bold text-[#4ADE80]">
                      #{idx + 1} {idx === 0 ? 'EN SON' : ''} • {g.category} {g.timeControl}
                    </div>
                    <div className="truncate text-sm font-bold text-white">
                      vs {opponent.username}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {g.termination ?? g.status} {g.result ? `(${g.result})` : ''}
                    </div>
                    {myDelta !== null && (
                      <div
                        className={`font-mono-tabular text-xs font-bold ${
                          didWin
                            ? 'text-[#4ADE80]'
                            : g.result === '1/2-1/2'
                              ? 'text-zinc-300'
                              : 'text-red-400'
                        }`}
                      >
                        {myDelta >= 0 ? `+${myDelta}` : myDelta} ELO
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
