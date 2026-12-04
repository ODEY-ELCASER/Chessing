import type { LanguageCode } from './i18n.tsx';

export interface OpeningMatch {
  eco: string;
  name: string;
}

interface OpeningEntry {
  uci: string;
  eco: string;
  names: Record<LanguageCode, string>;
}

const OPENINGS: OpeningEntry[] = [
  {
    uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
    eco: 'B90',
    names: {
      tr: 'Sicilya Savunması: Najdorf Varyantı',
      en: 'Sicilian Defense: Najdorf Variation',
      ar: 'الدفاع الصقلي: تفريع نايدورف',
      ru: 'Сицилианская защита: вариант Найдорфа',
      zh: '西西里防御：纳伊道夫变例',
      de: 'Sizilianische Verteidigung: Najdorf-Variante',
    },
  },
  {
    uci: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6',
    eco: 'B70',
    names: {
      tr: 'Sicilya Savunması: Ejderha Varyantı',
      en: 'Sicilian Defense: Dragon Variation',
      ar: 'الدفاع الصقلي: تفريع التنين',
      ru: 'Сицилианская защита: вариант дракона',
      zh: '西西里防御：龙式变例',
      de: 'Sizilianische Verteidigung: Drachenvariante',
    },
  },
  {
    uci: 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4',
    eco: 'B32',
    names: {
      tr: 'Sicilya Savunması: Açık Varyant',
      en: 'Sicilian Defense: Open',
      ar: 'الدفاع الصقلي: المفتوح',
      ru: 'Открытая сицилианская защита',
      zh: '开放式西西里防御',
      de: 'Offene Sizilianische Verteidigung',
    },
  },
  {
    uci: 'e2e4 c7c5 b1c3',
    eco: 'B23',
    names: {
      tr: 'Sicilya Savunması: Kapalı Varyant',
      en: 'Sicilian Defense: Closed',
      ar: 'الدفاع الصقلي: المغلق',
      ru: 'Закрытая сицилианская защита',
      zh: '封闭式西西里防御',
      de: 'Geschlossenes Sizilianisch',
    },
  },
  {
    uci: 'e2e4 c7c5 c2c3',
    eco: 'B22',
    names: {
      tr: 'Sicilya Savunması: Alapin Varyantı',
      en: 'Sicilian Defense: Alapin Variation',
      ar: 'الدفاع الصقلي: تفريع ألابين',
      ru: 'Сицилианская защита: вариант Алапина',
      zh: '西西里防御：阿拉平变例',
      de: 'Sizilianisch: Alapin-Variante',
    },
  },
  {
    uci: 'e2e4 c7c5',
    eco: 'B20',
    names: {
      tr: 'Sicilya Savunması',
      en: 'Sicilian Defense',
      ar: 'الدفاع الصقلي',
      ru: 'Сицилианская защита',
      zh: '西西里防御',
      de: 'Sizilianische Verteidigung',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6',
    eco: 'C70',
    names: {
      tr: 'İspanyol Açılışı (Ruy Lopez): Morphy Savunması',
      en: 'Ruy Lopez: Morphy Defense',
      ar: 'روي لوبيز: دفاع مورفي',
      ru: 'Испанская партия: защита Морфи',
      zh: '西班牙开局：墨菲防御',
      de: 'Spanische Eröffnung: Morphy-Verteidigung',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6',
    eco: 'C65',
    names: {
      tr: 'İspanyol Açılışı: Berlin Savunması',
      en: 'Ruy Lopez: Berlin Defense',
      ar: 'روي لوبيز: دفاع برلين',
      ru: 'Испанская партия: берлинская защита',
      zh: '西班牙开局：柏林防御',
      de: 'Spanische Eröffnung: Berliner Verteidigung',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 f1b5',
    eco: 'C60',
    names: {
      tr: 'İspanyol Açılışı (Ruy Lopez)',
      en: 'Ruy Lopez (Spanish Opening)',
      ar: 'افتتاح روي لوبيز (الإسباني)',
      ru: 'Испанская партия',
      zh: '西班牙开局',
      de: 'Spanische Eröffnung',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5',
    eco: 'C50',
    names: {
      tr: 'İtalyan Açılışı: Giuoco Piano',
      en: 'Italian Game: Giuoco Piano',
      ar: 'الافتتاح الإيطالي: جويوكو بيانو',
      ru: 'Итальянская партия: тишайшая игра',
      zh: '意大利开局：安静变例',
      de: 'Italienische Partie: Giuoco Piano',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6',
    eco: 'C55',
    names: {
      tr: 'İtalyan Açılışı: İki At Savunması',
      en: 'Italian Game: Two Knights Defense',
      ar: 'الافتتاح الإيطالي: دفاع الحصانين',
      ru: 'Защита двух коней',
      zh: '双马防御',
      de: 'Zweispringerspiel im Nachzuge',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 f1c4',
    eco: 'C50',
    names: {
      tr: 'İtalyan Açılışı',
      en: 'Italian Game',
      ar: 'الافتتاح الإيطالي',
      ru: 'Итальянская партия',
      zh: '意大利开局',
      de: 'Italienische Partie',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 b8c6 d2d4',
    eco: 'C44',
    names: {
      tr: 'İskoç Açılışı',
      en: 'Scotch Game',
      ar: 'الافتتاح الأسكتلندي',
      ru: 'Шотландская партия',
      zh: '苏格兰开局',
      de: 'Schottische Partie',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 g8f6',
    eco: 'C42',
    names: {
      tr: 'Petrov Savunması (Rus Oyunu)',
      en: "Petrov's Defense",
      ar: 'دفاع بتروف (اللعبة الروسية)',
      ru: 'Русская партия',
      zh: '彼得罗夫防御（俄罗斯防御）',
      de: 'Russische Verteidigung',
    },
  },
  {
    uci: 'e2e4 e7e5 g1f3 d7d6',
    eco: 'C41',
    names: {
      tr: 'Philidor Savunması',
      en: 'Philidor Defense',
      ar: 'دفاع فيليدور',
      ru: 'Защита Филидора',
      zh: '菲利道尔防御',
      de: 'Philidor-Verteidigung',
    },
  },
  {
    uci: 'e2e4 e7e5 f2f4',
    eco: 'C30',
    names: {
      tr: 'Şah Gambiti',
      en: "King's Gambit",
      ar: 'غامبت الملك',
      ru: 'Королевский гамбит',
      zh: '王翼弃兵',
      de: 'Königsgambit',
    },
  },
  {
    uci: 'e2e4 e7e5 b1c3',
    eco: 'C25',
    names: {
      tr: 'Viyana Açılışı',
      en: 'Vienna Game',
      ar: 'افتتاح فيينا',
      ru: 'Венская партия',
      zh: '维也纳开局',
      de: 'Wiener Partie',
    },
  },
  {
    uci: 'e2e4 e7e5',
    eco: 'C20',
    names: {
      tr: 'Şah Piyonu Açılışı',
      en: "King's Pawn Game",
      ar: 'افتتاح بيدق الملك',
      ru: 'Дебют королевской пешки',
      zh: '王兵开局',
      de: 'Königsbauernspiel',
    },
  },
  {
    uci: 'e2e4 e7e6 d2d4 d7d5',
    eco: 'C00',
    names: {
      tr: 'Fransız Savunması',
      en: 'French Defense',
      ar: 'الدفاع الفرنسي',
      ru: 'Французская защита',
      zh: '法兰西防御',
      de: 'Französische Verteidigung',
    },
  },
  {
    uci: 'e2e4 e7e6',
    eco: 'C00',
    names: {
      tr: 'Fransız Savunması',
      en: 'French Defense',
      ar: 'الدفاع الفرنسي',
      ru: 'Французская защита',
      zh: '法兰西防御',
      de: 'Französische Verteidigung',
    },
  },
  {
    uci: 'e2e4 c7c6 d2d4 d7d5',
    eco: 'B12',
    names: {
      tr: 'Caro-Kann Savunması',
      en: 'Caro-Kann Defense',
      ar: 'دفاع كارو-كان',
      ru: 'Защита Каро — Канн',
      zh: '卡罗-康防御',
      de: 'Caro-Kann-Verteidigung',
    },
  },
  {
    uci: 'e2e4 c7c6',
    eco: 'B10',
    names: {
      tr: 'Caro-Kann Savunması',
      en: 'Caro-Kann Defense',
      ar: 'دفاع كارو-كان',
      ru: 'Защита Каро — Канн',
      zh: '卡罗-康防御',
      de: 'Caro-Kann-Verteidigung',
    },
  },
  {
    uci: 'e2e4 d7d5',
    eco: 'B01',
    names: {
      tr: 'İskandinav Savunması',
      en: 'Scandinavian Defense',
      ar: 'الدفاع الإسكندنافي',
      ru: 'Скандинавская защита',
      zh: '斯堪的纳维亚防御',
      de: 'Skandinavische Verteidigung',
    },
  },
  {
    uci: 'e2e4 g8f6',
    eco: 'B02',
    names: {
      tr: 'Alekhine Savunması',
      en: "Alekhine's Defense",
      ar: 'دفاع أليخين',
      ru: 'Защита Алехина',
      zh: '阿廖欣防御',
      de: 'Aljechin-Verteidigung',
    },
  },
  {
    uci: 'e2e4 d7d6 d2d4 g8f6 b1c3',
    eco: 'B07',
    names: {
      tr: 'Pirc Savunması',
      en: 'Pirc Defense',
      ar: 'دفاع بيرك',
      ru: 'Защита Пирца — Уфимцева',
      zh: '皮尔茨防御',
      de: 'Pirc-Verteidigung',
    },
  },
  {
    uci: 'e2e4 g7g6',
    eco: 'B06',
    names: {
      tr: 'Modern Savunma',
      en: 'Modern Defense',
      ar: 'الدفاع الحديث',
      ru: 'Современная защита',
      zh: '现代防御',
      de: 'Moderne Verteidigung',
    },
  },
  {
    uci: 'e2e4',
    eco: 'B00',
    names: {
      tr: 'Şah Piyonu Açılışı',
      en: "King's Pawn Opening",
      ar: 'افتتاح بيدق الملك',
      ru: 'Ход королевской пешкой',
      zh: '王兵开局',
      de: 'Königsbauern-Eröffnung',
    },
  },
  {
    uci: 'd2d4 d7d5 c2c4 e7e6',
    eco: 'D30',
    names: {
      tr: 'Kabul Edilmeyen Vezir Gambiti',
      en: "Queen's Gambit Declined",
      ar: 'غامبت الوزير المرفوض',
      ru: 'Отказанный ферзевый гамбит',
      zh: '拒后翼弃兵',
      de: 'Abgelehntes Damengambit',
    },
  },
  {
    uci: 'd2d4 d7d5 c2c4 d5c4',
    eco: 'D20',
    names: {
      tr: 'Kabul Edilen Vezir Gambiti',
      en: "Queen's Gambit Accepted",
      ar: 'غامبت الوزير المقبول',
      ru: 'Принятый ферзевый гамбит',
      zh: '接受后翼弃兵',
      de: 'Angenommenes Damengambit',
    },
  },
  {
    uci: 'd2d4 d7d5 c2c4 c7c6',
    eco: 'D10',
    names: {
      tr: 'Slav Savunması',
      en: 'Slav Defense',
      ar: 'الدفاع السلافي',
      ru: 'Славянская защита',
      zh: '斯拉夫防御',
      de: 'Slawische Verteidigung',
    },
  },
  {
    uci: 'd2d4 d7d5 c2c4',
    eco: 'D06',
    names: {
      tr: 'Vezir Gambiti',
      en: "Queen's Gambit",
      ar: 'غامبت الوزير',
      ru: 'Ферзевый гамбит',
      zh: '后翼弃兵',
      de: 'Damengambit',
    },
  },
  {
    uci: 'd2d4 d7d5 c1f4',
    eco: 'D02',
    names: {
      tr: 'Londra Sistemi',
      en: 'London System',
      ar: 'نظام لندن',
      ru: 'Лондонская система',
      zh: '伦敦体系',
      de: 'Londoner System',
    },
  },
  {
    uci: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4',
    eco: 'E20',
    names: {
      tr: 'Nimzo-Hint Savunması',
      en: 'Nimzo-Indian Defense',
      ar: 'دفاع نيمزو-هندي',
      ru: 'Защита Нимцовича',
      zh: '尼姆佐-印度防御',
      de: 'Nimzo-Indische Verteidigung',
    },
  },
  {
    uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5',
    eco: 'D80',
    names: {
      tr: 'Grünfeld Savunması',
      en: 'Grünfeld Defense',
      ar: 'دفاع غرونفيلد',
      ru: 'Защита Грюнфельда',
      zh: '格林菲尔德防御',
      de: 'Grünfeld-Indische Verteidigung',
    },
  },
  {
    uci: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7',
    eco: 'E60',
    names: {
      tr: 'Şah-Hint Savunması',
      en: "King's Indian Defense",
      ar: 'الدفاع الهندي الملكي',
      ru: 'Староиндийская защита',
      zh: '王翼印度防御',
      de: 'Königsindische Verteidigung',
    },
  },
  {
    uci: 'd2d4 g8f6 c2c4 c7c5',
    eco: 'A56',
    names: {
      tr: 'Benoni Savunması',
      en: 'Benoni Defense',
      ar: 'دفاع بينوني',
      ru: 'Защита Бенони',
      zh: '别诺尼防御',
      de: 'Benoni-Verteidigung',
    },
  },
  {
    uci: 'd2d4 g8f6 c1f4',
    eco: 'A45',
    names: {
      tr: 'Londra Sistemi',
      en: 'London System',
      ar: 'نظام لندن',
      ru: 'Лондонская система',
      zh: '伦敦体系',
      de: 'Londoner System',
    },
  },
  {
    uci: 'd2d4 f7f5',
    eco: 'A80',
    names: {
      tr: 'Hollanda Savunması',
      en: 'Dutch Defense',
      ar: 'الدفاع الهولندي',
      ru: 'Голландская защита',
      zh: '荷兰防御',
      de: 'Holländische Verteidigung',
    },
  },
  {
    uci: 'd2d4',
    eco: 'A40',
    names: {
      tr: 'Vezir Piyonu Açılışı',
      en: "Queen's Pawn Opening",
      ar: 'افتتاح بيدق الوزير',
      ru: 'Дебют ферзевой пешки',
      zh: '后兵开局',
      de: 'Damenbauernspiel',
    },
  },
  {
    uci: 'c2c4',
    eco: 'A10',
    names: {
      tr: 'İngiliz Açılışı',
      en: 'English Opening',
      ar: 'الافتتاح الإنجليزي',
      ru: 'Английское начало',
      zh: '英国式开局',
      de: 'Englische Eröffnung',
    },
  },
  {
    uci: 'g1f3',
    eco: 'A04',
    names: {
      tr: 'Réti / Zukertort Açılışı',
      en: 'Réti / Zukertort Opening',
      ar: 'افتتاح ريتي',
      ru: 'Дебют Рети',
      zh: '列蒂开局',
      de: 'Réti-Eröffnung',
    },
  },
  {
    uci: 'f2f4',
    eco: 'A02',
    names: {
      tr: 'Bird Açılışı',
      en: "Bird's Opening",
      ar: 'افتتاح بيرد',
      ru: 'Дебют Бёрда',
      zh: '伯德开局',
      de: 'Bird-Eröffnung',
    },
  },
];

// Sort longest UCI sequence first for deterministic longest-prefix matching
const SORTED_OPENINGS = [...OPENINGS].sort((a, b) => b.uci.length - a.uci.length);

/**
 * Matches the longest known ECO opening prefix for a game's UCI move sequence.
 */
export function detectChessOpening(
  moves: Array<{ uci: string }>,
  lang: LanguageCode,
): OpeningMatch | null {
  if (moves.length === 0) return null;
  const sequence = moves
    .slice(0, 14)
    .map((m) => m.uci.slice(0, 4))
    .join(' ');

  for (const entry of SORTED_OPENINGS) {
    if (sequence === entry.uci || sequence.startsWith(`${entry.uci} `)) {
      return {
        eco: entry.eco,
        name: entry.names[lang] ?? entry.names.en,
      };
    }
  }
  return null;
}
