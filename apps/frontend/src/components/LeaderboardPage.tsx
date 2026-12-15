import { useEffect, useState } from 'react';
import type { LeaderboardCategory, LeaderboardEntryDTO } from '@chessing/shared';
import { Crown, Medal, Trophy } from 'lucide-react';
import { fetchLeaderboard } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { ThemePalette } from '../lib/theme.ts';

interface LeaderboardPageProps {
  theme: ThemePalette;
  onOpenProfile: (username: string) => void;
}

export function LeaderboardPage({ theme, onOpenProfile }: LeaderboardPageProps) {
  const { t } = useI18n();
  const tabs: Array<{ id: LeaderboardCategory; label: string }> = [
    { id: 'OVERALL', label: t('tabOverall') },
    { id: 'BULLET', label: 'Bullet' },
    { id: 'BLITZ', label: 'Blitz' },
    { id: 'RAPID', label: 'Rapid' },
  ];
  const [category, setCategory] = useState<LeaderboardCategory>('OVERALL');
  const [entries, setEntries] = useState<LeaderboardEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLeaderboard(category, 50)
      .then((res) => {
        if (active) setEntries(res.entries);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category]);

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Trophy className="h-7 w-7 text-[#10b981]" />
          <h1 className="text-2xl font-bold text-white sm:text-3xl">{t('leaderboardTitle')}</h1>
        </div>

        <div
          className={`flex flex-wrap gap-1.5 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} p-1.5`}
        >
          {tabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-[#10b981] text-[#05140A]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      {!loading && entries.length >= 3 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {entries.slice(0, 3).map((top) => {
            const podiumStyle =
              top.rank === 1
                ? 'border-amber-400/50 bg-amber-500/10 text-amber-300'
                : top.rank === 2
                  ? 'border-slate-300/40 bg-slate-300/10 text-slate-200'
                  : 'border-orange-400/40 bg-orange-500/10 text-orange-300';
            return (
              <button
                key={top.userId}
                type="button"
                onClick={() => onOpenProfile(top.username)}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition hover:scale-[1.01] ${podiumStyle}`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950/50">
                  {top.rank === 1 ? <Crown className="h-5 w-5" /> : <Medal className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-extrabold uppercase">#{top.rank}</div>
                  <div className="truncate text-sm font-bold text-white">{top.username}</div>
                  <div className="font-mono-tabular text-xs font-extrabold text-[#10b981]">
                    {top.rating} ELO
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
        <div className="mb-3 grid grid-cols-[48px_1fr_130px_90px] items-center px-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
          <span>#</span>
          <span>{t('colPlayer')}</span>
          <span className="text-right">{t('colTotalGames')}</span>
          <span className="text-right">{t('colElo')}</span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-400">{t('leaderboardLoading')}</div>
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            {t('leaderboardEmpty')}
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((row) => (
              <button
                key={row.userId}
                type="button"
                onClick={() => onOpenProfile(row.username)}
                className={`grid w-full grid-cols-[48px_1fr_130px_90px] items-center rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-4 py-3 text-left transition hover:border-[#4ADE80]/60`}
              >
                <span
                  className={`font-mono-tabular text-sm font-bold ${
                    row.rank <= 3 ? 'text-[#4ADE80]' : 'text-zinc-400'
                  }`}
                >
                  #{row.rank}
                </span>

                <div className="flex min-w-0 items-center gap-3">
                  {row.avatarUrl ? (
                    <img
                      src={row.avatarUrl}
                      alt={row.username}
                      className="h-9 w-9 rounded-full border border-[#4ADE80] object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#4ADE80] bg-zinc-800 text-xs font-bold text-white">
                      {row.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span className="truncate text-sm font-bold text-white">{row.username}</span>
                </div>

                <span className="text-right text-sm text-zinc-400">
                  {t('matchCountUnit', { count: row.gamesPlayed })}
                </span>
                <span className="font-mono-tabular text-right text-lg font-bold text-[#4ADE80]">
                  {row.rating}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
