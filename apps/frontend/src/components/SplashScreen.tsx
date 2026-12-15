import { useEffect, useState } from 'react';
import { useI18n } from '../lib/i18n.tsx';
import { CrossedPawnsLogo } from './CrossedPawnsLogo.tsx';

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const { t } = useI18n();
  const [progress, setProgress] = useState(25);

  useEffect(() => {
    const t1 = setTimeout(() => setProgress(75), 250);
    const t2 = setTimeout(() => setProgress(100), 750);
    const t3 = setTimeout(() => onDone(), 1250);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onDone]);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0f172a] px-6 text-white select-none">
      {/* Ambient radial glow */}
      <div
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full opacity-20 blur-[110px]"
        style={{ background: '#10b981' }}
      />

      {/* Glowing white + black crossed pawns behind signature wordmark */}
      <div className="relative flex items-center justify-center">
        <CrossedPawnsLogo size={260} glow className="opacity-90" />
        <h1
          className="font-signature absolute text-center text-7xl tracking-wide text-white sm:text-8xl"
          style={{
            textShadow: '0 4px 28px rgba(74, 222, 128, 0.5), 0 2px 12px rgba(0, 0, 0, 0.85)',
          }}
        >
          Chessing
        </h1>
      </div>

      {/* Loading progress bar */}
      <div className="mt-10 w-72 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-1.5 rounded-full bg-[#10b981] transition-all duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="mt-3 text-xs tracking-wide text-slate-400">
        {t('splashLoading')}
      </p>
    </div>
  );
}
