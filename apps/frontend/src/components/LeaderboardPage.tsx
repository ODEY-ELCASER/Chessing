import { useEffect, useState } from 'react';
import type { LeaderboardCategory, LeaderboardEntryDTO } from '@chessing/shared';
import { Trophy } from 'lucide-react';
import { fetchLeaderboard } from '../lib/api.ts';
import type { ThemePalette } from '../lib/theme.ts';

interface LeaderboardPageProps {
  theme: ThemePalette;
  onOpenProfile: (username: string) => void;
}

const TABS: Array<{ id: LeaderboardCategory; label: string }> = [
  { id: 'OVERALL', label: 'Genel (En Yüksek ELO)' },
  { id: 'BULLET', label: 'Bullet' },
  { id: 'BLITZ', label: 'Blitz' },
  { id: 'RAPID', label: 'Rapid' },
];

export function LeaderboardPage({ theme, onOpenProfile }: LeaderboardPageProps) {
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
          <Trophy className="h-7 w-7 text-[#4ADE80]" />
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Liderlik Tablosu</h1>
        </div>

        <div
          className={`flex flex-wrap gap-1.5 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} p-1.5`}
        >
          {TABS.map((t) => {
            const active = category === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setCategory(t.id)}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-[#4ADE80] text-[#05140A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
        <div className="mb-3 grid grid-cols-[48px_1fr_130px_90px] items-center px-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
          <span>#</span>
          <span>Oyuncu</span>
          <span className="text-right">Toplam Maç</span>
          <span className="text-right">ELO</span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-400">Sıralama yükleniyor...</div>
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            Bu kategoride henüz kayıtlı oyuncu yok.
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

                <span className="text-right text-sm text-zinc-400">{row.gamesPlayed} maç</span>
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
