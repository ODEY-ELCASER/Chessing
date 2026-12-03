import type { ThemeId } from '@chessing/shared';

export interface ThemePalette {
  id: ThemeId;
  label: string;
  bgClass: string;
  surfaceClass: string;
  elevatedClass: string;
  borderClass: string;
  swatchHex: string;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  'grayish-black': {
    id: 'grayish-black',
    label: 'Grimsi Siyah (Varsayılan)',
    bgClass: 'bg-[#121417]',
    surfaceClass: 'bg-[#1A1D22]',
    elevatedClass: 'bg-[#23272F]',
    borderClass: 'border-[#2C313A]',
    swatchHex: '#121417',
  },
  'pure-black': {
    id: 'pure-black',
    label: 'Saf Siyah',
    bgClass: 'bg-[#050507]',
    surfaceClass: 'bg-[#0B0C0F]',
    elevatedClass: 'bg-[#121419]',
    borderClass: 'border-[#1F2229]',
    swatchHex: '#050507',
  },
  'dark-emerald': {
    id: 'dark-emerald',
    label: 'Koyu Zümrüt',
    bgClass: 'bg-[#0B1411]',
    surfaceClass: 'bg-[#111F1A]',
    elevatedClass: 'bg-[#172A23]',
    borderClass: 'border-[#213C32]',
    swatchHex: '#0B1411',
  },
  'slate-navy': {
    id: 'slate-navy',
    label: 'Gece Mavisi',
    bgClass: 'bg-[#0B101B]',
    surfaceClass: 'bg-[#121928]',
    elevatedClass: 'bg-[#192236]',
    borderClass: 'border-[#25324D]',
    swatchHex: '#0B101B',
  },
};

export const THEME_LIST = Object.values(THEMES);
