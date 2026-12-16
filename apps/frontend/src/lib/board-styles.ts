import { useEffect, useState } from 'react';
import type { TranslationKey } from './i18n.tsx';

export type PieceSetId = 'staunton' | 'neo' | 'royal' | 'minimal' | 'glass';
export type BoardThemeId =
  | 'classic-green'
  | 'walnut-wood'
  | 'slate-blue'
  | 'emerald-dark'
  | 'obsidian'
  | 'glass';

export interface BoardThemeDef {
  id: BoardThemeId;
  labelKey: TranslationKey;
  lightHex: string;
  darkHex: string;
  coordOnLight: string;
  coordOnDark: string;
}

export interface PieceSetDef {
  id: PieceSetId;
  labelKey: TranslationKey;
}

export const PIECE_SETS: PieceSetDef[] = [
  { id: 'staunton', labelKey: 'pieceSetStaunton' },
  { id: 'neo', labelKey: 'pieceSetNeo' },
  { id: 'royal', labelKey: 'pieceSetRoyal' },
  { id: 'minimal', labelKey: 'pieceSetMinimal' },
  { id: 'glass', labelKey: 'pieceSetGlass' },
];

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeDef> = {
  'classic-green': {
    id: 'classic-green',
    labelKey: 'boardThemeGreen',
    lightHex: '#eeeed2',
    darkHex: '#769656',
    coordOnLight: '#769656',
    coordOnDark: '#eeeed2',
  },
  'walnut-wood': {
    id: 'walnut-wood',
    labelKey: 'boardThemeWood',
    lightHex: '#f0d9b5',
    darkHex: '#b58863',
    coordOnLight: '#b58863',
    coordOnDark: '#f0d9b5',
  },
  'slate-blue': {
    id: 'slate-blue',
    labelKey: 'boardThemeBlue',
    lightHex: '#dee3e6',
    darkHex: '#8ca2ad',
    coordOnLight: '#6b828e',
    coordOnDark: '#dee3e6',
  },
  'emerald-dark': {
    id: 'emerald-dark',
    labelKey: 'boardThemeEmerald',
    lightHex: '#d7e3dc',
    darkHex: '#2d5a45',
    coordOnLight: '#2d5a45',
    coordOnDark: '#d7e3dc',
  },
  obsidian: {
    id: 'obsidian',
    labelKey: 'boardThemeObsidian',
    lightHex: '#cbd5e1',
    darkHex: '#475569',
    coordOnLight: '#475569',
    coordOnDark: '#cbd5e1',
  },
  glass: {
    id: 'glass',
    labelKey: 'boardThemeGlass',
    lightHex: '#d3dfe8',
    darkHex: '#536c82',
    coordOnLight: '#536c82',
    coordOnDark: '#d3dfe8',
  },
};

export const BOARD_THEME_LIST = Object.values(BOARD_THEMES);

const PIECE_KEY = 'chessing_piece_set';
const BOARD_KEY = 'chessing_board_theme';
const STYLE_EVENT = 'chessing:board-style-change';

export function getSavedPieceSet(): PieceSetId {
  try {
    const val = localStorage.getItem(PIECE_KEY) as PieceSetId | null;
    return val && PIECE_SETS.some((p) => p.id === val) ? val : 'staunton';
  } catch {
    return 'staunton';
  }
}

export function getSavedBoardTheme(): BoardThemeId {
  try {
    const val = localStorage.getItem(BOARD_KEY) as BoardThemeId | null;
    return val && val in BOARD_THEMES ? val : 'classic-green';
  } catch {
    return 'classic-green';
  }
}

export function setSavedPieceSet(id: PieceSetId): void {
  try {
    localStorage.setItem(PIECE_KEY, id);
    window.dispatchEvent(new Event(STYLE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function setSavedBoardTheme(id: BoardThemeId): void {
  try {
    localStorage.setItem(BOARD_KEY, id);
    window.dispatchEvent(new Event(STYLE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function useBoardStyles(): {
  pieceSet: PieceSetId;
  boardTheme: BoardThemeDef;
  setPieceSet: (id: PieceSetId) => void;
  setBoardTheme: (id: BoardThemeId) => void;
} {
  const [pieceSet, setPieceState] = useState<PieceSetId>(getSavedPieceSet);
  const [boardThemeId, setBoardState] = useState<BoardThemeId>(getSavedBoardTheme);

  useEffect(() => {
    const sync = () => {
      setPieceState(getSavedPieceSet());
      setBoardState(getSavedBoardTheme());
    };
    window.addEventListener(STYLE_EVENT, sync);
    return () => window.removeEventListener(STYLE_EVENT, sync);
  }, []);

  return {
    pieceSet,
    boardTheme: BOARD_THEMES[boardThemeId],
    setPieceSet: setSavedPieceSet,
    setBoardTheme: setSavedBoardTheme,
  };
}
