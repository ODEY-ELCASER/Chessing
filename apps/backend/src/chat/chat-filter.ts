export interface ChatFilterOptions {
  maxMessageLength?: number;
  windowMs?: number;
  maxMessagesPerWindow?: number;
  nowEpoch?: () => number;
}

export type ChatCheckResult =
  | { ok: true; text: string }
  | { ok: false; code: 'INVALID_CHAT' | 'CHAT_RATE_LIMITED'; message: string };

interface CharSpan {
  start: number;
  end: number;
}

interface IndexedView {
  text: string;
  spans: CharSpan[];
}

const COMBINING_OR_ZW_REGEX = /[\u0300-\u036f\u064B-\u065F\u0670\u0640\u200B-\u200D\uFEFF]/;
const SEPARATOR_REGEX = /[._\-*~'|•·]/;

const DIACRITIC_LOWER_MAP: Record<string, string> = {
  İ: 'i',
  I: 'ı',
  Ş: 'ş',
  Ç: 'ç',
  Ğ: 'ğ',
  Ü: 'ü',
  Ö: 'ö',
  Ä: 'ä',
  Ё: 'ё',
  ß: 'ß',
};

const LATIN_FOLD_MAP: Record<string, string> = {
  ı: 'i',
  ş: 's',
  ç: 'c',
  ğ: 'g',
  ü: 'u',
  ö: 'o',
  ä: 'a',
  á: 'a',
  à: 'a',
  â: 'a',
  ã: 'a',
  é: 'e',
  è: 'e',
  ê: 'e',
  ë: 'e',
  í: 'i',
  ì: 'i',
  î: 'i',
  ï: 'i',
  ó: 'o',
  ò: 'o',
  ô: 'o',
  õ: 'o',
  ú: 'u',
  ù: 'u',
  û: 'u',
  ñ: 'n',
  ё: 'е',
};

const LEET_FOLD_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
};

const LB = '(?<![\\p{L}\\p{N}])';
const RB = '(?![\\p{L}\\p{N}])';

// Patterns run on `diacriticView` (preserves Turkish ı vs i, ö vs o, ç vs c, ş vs s).
// Used where ASCII folding could cause false positives with safe words (e.g. got vs göt, sık vs sik, amin vs amına).
const DIACRITIC_PATTERNS: RegExp[] = [
  new RegExp(`${LB}(?:sik|s[i!1]k|piç[\\p{L}]*|oç|o\\.ç|sıç[\\p{L}]*|sıçar[\\p{L}]*)${RB}`, 'giu'),
  new RegExp(`${LB}göt(?:ü(?!r)[\\p{L}]*|e|ün|ünü|üne|le[\\p{L}]*|ver[\\p{L}]*|oş[\\p{L}]*)?${RB}`, 'giu'),
  new RegExp(`${LB}amına[\\p{L}]*${RB}`, 'giu'),
];

// Patterns run on `foldedView` and `compactView` (Turkish diacritics + Latin accents + leetspeak folded).
const FOLDED_PATTERNS: RegExp[] = [
  // Turkish
  new RegExp(
    `${LB}(?:` +
      [
        'amk+',
        'amq+',
        'aq+',
        'mq',
        'amcik[\\p{L}]*',
        'amini',
        'amin[a]?koy[\\p{L}]*',
        'amkoy[\\p{L}]*',
        'oc',
        'orospu[\\p{L}]*',
        'oruspu[\\p{L}]*',
        'orospucocug[\\p{L}]*',
        'pic',
        'picler[\\p{L}]*',
        'piclik[\\p{L}]*',
        'siktir[\\p{L}]*',
        'sikik[\\p{L}]*',
        'sikim[\\p{L}]*',
        'siker[\\p{L}]*',
        'sikeyim',
        'sikis[\\p{L}]*',
        'sikti[\\p{L}]*',
        'sikece[\\p{L}]*',
        'sikiyor[\\p{L}]*',
        'sikko',
        'sikem',
        'yarra[gk][\\p{L}]*',
        'yarak[\\p{L}]*',
        'yarag[\\p{L}]*',
        'tassak[\\p{L}]*',
        'tasak[\\p{L}]*',
        'kahpe[\\p{L}]*',
        'kaltak[\\p{L}]*',
        'fahise[\\p{L}]*',
        'surtuk[\\p{L}]*',
        'ibne[\\p{L}]*',
        'pust[\\p{L}]*',
        'pezevenk[\\p{L}]*',
        'pezewenk[\\p{L}]*',
        'gavat[\\p{L}]*',
        'dalyarak[\\p{L}]*',
        'yavsak[\\p{L}]*',
        'serefsiz[\\p{L}]*',
        'namussuz[\\p{L}]*',
        'haysiyetsiz[\\p{L}]*',
        'gerizekali[\\p{L}]*',
        'dangalak[\\p{L}]*',
        'embesil[\\p{L}]*',
        'beyinsiz[\\p{L}]*',
        'andaval[\\p{L}]*',
        'gotveren[\\p{L}]*',
        'gotlek[\\p{L}]*',
        'gotos[\\p{L}]*',
        'bok(?:tan|lu|um|unu|un|u|a|lar[\\p{L}]*)?',
        'sicayim',
        'sictim',
        'sokarim',
        'sokayim',
        'anan[iı]n?',
        'anasin[iı]',
        'bacini',
        'sulaleni',
        'ebeni',
        'ebesini',
        'zurriyetini',
      ].join('|') +
      `)${RB}`,
    'giu',
  ),
  // English
  new RegExp(
    `${LB}(?:` +
      [
        'fuck[\\p{L}]*',
        'motherfuck[\\p{L}]*',
        'mofo[\\p{L}]*',
        'shit[\\p{L}]*',
        'bullshit[\\p{L}]*',
        'dipshit[\\p{L}]*',
        'bitch[\\p{L}]*',
        'ass',
        'asshole[\\p{L}]*',
        'dumbass[\\p{L}]*',
        'jackass[\\p{L}]*',
        'bastard[\\p{L}]*',
        'cunt[\\p{L}]*',
        'dick[\\p{L}]*',
        'cock[\\p{L}]*',
        'pussy[\\p{L}]*',
        'whore[\\p{L}]*',
        'slut[\\p{L}]*',
        'wanker[\\p{L}]*',
        'twat[\\p{L}]*',
        'prick[\\p{L}]*',
        'douche[\\p{L}]*',
        'retard[\\p{L}]*',
        'faggot[\\p{L}]*',
        'nigger[\\p{L}]*',
        'nigga[\\p{L}]*',
        'wtf',
        'stfu',
        'kys',
      ].join('|') +
      `)${RB}`,
    'giu',
  ),
  // German
  new RegExp(
    `${LB}(?:` +
      [
        'scheiß[\\p{L}]*',
        'scheiss[\\p{L}]*',
        'fick[\\p{L}]*',
        'arschloch[\\p{L}]*',
        'hurensohn[\\p{L}]*',
        'hure[\\p{L}]*',
        'huso',
        'wichser[\\p{L}]*',
        'wixer[\\p{L}]*',
        'schlampe[\\p{L}]*',
        'fotze[\\p{L}]*',
        'missgeburt[\\p{L}]*',
        'nutte[\\p{L}]*',
        'drecksau',
        'spast[\\p{L}]*',
      ].join('|') +
      `)${RB}`,
    'giu',
  ),
  // Russian
  new RegExp(
    `${LB}(?:` +
      [
        'бля[\\p{L}]*',
        'сук[аи][\\p{L}]*',
        'сучк[\\p{L}]*',
        'ху[йеяию][\\p{L}]*',
        'нахуй',
        'похуй',
        'пизд[\\p{L}]*',
        '(?:на|по|за|вы|от|про|пере|до|под|разъ?|у|с)?еб(?:а[\\p{L}]*|у[\\p{L}]*|л[\\p{L}]*|ись|ут|ем|ну[\\p{L}]*)',
        'ебан[\\p{L}]*',
        'ебло',
        'уебок',
        'пидор[\\p{L}]*',
        'пидар[\\p{L}]*',
        'гандон[\\p{L}]*',
        'мудак[\\p{L}]*',
        'мудил[\\p{L}]*',
        'ублюд[\\p{L}]*',
        'шлюх[\\p{L}]*',
        'долбоеб[\\p{L}]*',
        'залуп[\\p{L}]*',
        'мраз[\\p{L}]*',
      ].join('|') +
      `)${RB}`,
    'giu',
  ),
  // Arabic
  new RegExp(
    `${LB}(?:` +
      [
        'كسمك',
        'كسختك',
        'كس\\s*(?:امك|اختك)',
        '(?:ال)?شرموط[\\p{L}]*',
        '(?:ال)?قحب[\\p{L}]*',
        'منيوك[\\p{L}]*',
        '(?:ا|ي|ت|ن)?نيك[\\p{L}]*',
        'عرص[\\p{L}]*',
        'خول[\\p{L}]*',
        'طيز[\\p{L}]*',
        'زب(?:ي|ك)?',
        'خرا',
        'يلعن[\\p{L}]*',
        'ابن\\s+(?:الشرموطة|القحبة|الكلب)',
      ].join('|') +
      `)${RB}`,
    'giu',
  ),
  // Multi-word Turkish / English / Arabic phrases
  new RegExp(
    `${LB}(?:orospu\\s+cocug[\\p{L}]*|amina\\s+koy[\\p{L}]*|aminakoy[\\p{L}]*|suck\\s+my\\s+dick|fuck\\s+you)${RB}`,
    'giu',
  ),
  // Chinese (no spaces required)
  /(?:操你|草泥马|傻逼|煞笔|妈逼|他妈的?|你妈|狗娘养|去死|王八蛋|混蛋|贱人|婊子|鸡巴|滚蛋|智障|脑残)/gu,
];

function lowerChar(ch: string): string {
  if (ch in DIACRITIC_LOWER_MAP) return DIACRITIC_LOWER_MAP[ch]!;
  return ch.toLowerCase().charAt(0);
}

function buildDiacriticView(input: string): IndexedView {
  let text = '';
  const spans: CharSpan[] = [];
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (COMBINING_OR_ZW_REGEX.test(ch)) {
      if (spans.length > 0) spans[spans.length - 1]!.end = i + 1;
      continue;
    }
    text += lowerChar(ch);
    spans.push({ start: i, end: i + 1 });
  }
  return { text, spans };
}

function foldTokenLetters(view: IndexedView): IndexedView {
  // Identify whitespace-separated segments that contain at least one letter so pure numeric tokens (e.g. "455") are never leet-folded.
  const hasLetterInToken = new Array<boolean>(view.text.length).fill(false);
  let tokStart = 0;
  for (let i = 0; i <= view.text.length; i++) {
    const isSpace = i === view.text.length || /\s/.test(view.text[i]!);
    if (isSpace) {
      let hasLetter = false;
      for (let j = tokStart; j < i; j++) {
        if (/\p{L}/u.test(view.text[j]!)) {
          hasLetter = true;
          break;
        }
      }
      if (hasLetter) {
        for (let j = tokStart; j < i; j++) hasLetterInToken[j] = true;
      }
      tokStart = i + 1;
    }
  }

  let text = '';
  for (let i = 0; i < view.text.length; i++) {
    const ch = view.text[i]!;
    if (ch in LATIN_FOLD_MAP) {
      text += LATIN_FOLD_MAP[ch]!;
    } else if (hasLetterInToken[i] && ch in LEET_FOLD_MAP) {
      text += LEET_FOLD_MAP[ch]!;
    } else {
      text += ch;
    }
  }
  return { text, spans: view.spans };
}

function buildCompactView(folded: IndexedView): IndexedView {
  // 1) Remove inline obfuscation separators inside words (e.g. "f.u.c.k", "s-i-k-t-i-r")
  let noSepText = '';
  const noSepSpans: CharSpan[] = [];
  for (let i = 0; i < folded.text.length; i++) {
    const ch = folded.text[i]!;
    const prev = i > 0 ? folded.text[i - 1]! : ' ';
    const next = i + 1 < folded.text.length ? folded.text[i + 1]! : ' ';
    if (SEPARATOR_REGEX.test(ch) && !/\s/.test(prev) && !/\s/.test(next)) {
      if (noSepSpans.length > 0) noSepSpans[noSepSpans.length - 1]!.end = folded.spans[i]!.end;
      continue;
    }
    noSepText += ch;
    noSepSpans.push({ ...folded.spans[i]! });
  }

  // 2) Squeeze consecutive single-letter tokens separated by spaces (e.g. "a m k" -> "amk", "f u c k" -> "fuck")
  const tokens: Array<{ startIdx: number; endIdx: number; singleLetter: boolean }> = [];
  let idx = 0;
  while (idx < noSepText.length) {
    if (noSepText[idx] === ' ') {
      idx++;
      continue;
    }
    const startIdx = idx;
    while (idx < noSepText.length && noSepText[idx] !== ' ') idx++;
    const token = noSepText.slice(startIdx, idx);
    tokens.push({
      startIdx,
      endIdx: idx,
      singleLetter: token.length === 1 && /[\p{L}\p{N}]/u.test(token),
    });
  }

  const dropSpaceBefore = new Set<number>();
  let runStart = -1;
  for (let t = 0; t <= tokens.length; t++) {
    const isSingle = t < tokens.length && tokens[t]!.singleLetter;
    if (isSingle && runStart === -1) {
      runStart = t;
    } else if (!isSingle && runStart !== -1) {
      if (t - runStart >= 2) {
        for (let k = runStart + 1; k < t; k++) {
          dropSpaceBefore.add(tokens[k]!.startIdx - 1);
        }
      }
      runStart = -1;
    }
  }

  let squeezedText = '';
  const squeezedSpans: CharSpan[] = [];
  for (let i = 0; i < noSepText.length; i++) {
    if (dropSpaceBefore.has(i)) {
      if (squeezedSpans.length > 0) squeezedSpans[squeezedSpans.length - 1]!.end = noSepSpans[i]!.end;
      continue;
    }
    squeezedText += noSepText[i]!;
    squeezedSpans.push({ ...noSepSpans[i]! });
  }

  // 3) Collapse stretched characters (vowels >=2 -> 1, consonants >=3 -> 1) so "siiiktiiir"/"fuuuuck" match while keeping "ass"/"tassak"
  let text = '';
  const spans: CharSpan[] = [];
  for (let i = 0; i < squeezedText.length; i++) {
    const ch = squeezedText[i]!;
    const isVowel = /[aeiou]/.test(ch);
    const prev1 = text.length >= 1 ? text[text.length - 1] : '';
    const prev2 = text.length >= 2 ? text[text.length - 2] : '';
    if (isVowel && prev1 === ch) {
      spans[spans.length - 1]!.end = squeezedSpans[i]!.end;
      continue;
    }
    if (!isVowel && /[\p{L}]/u.test(ch) && prev1 === ch && prev2 === ch) {
      spans[spans.length - 1]!.end = squeezedSpans[i]!.end;
      continue;
    }
    text += ch;
    spans.push({ ...squeezedSpans[i]! });
  }

  return { text, spans };
}

function markMatches(view: IndexedView, patterns: RegExp[], masked: boolean[]): void {
  for (const regex of patterns) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(view.text)) !== null) {
      if (match[0].length === 0) {
        regex.lastIndex++;
        continue;
      }
      const startSpan = view.spans[match.index];
      const endSpan = view.spans[match.index + match[0].length - 1];
      if (!startSpan || !endSpan) continue;
      for (let origIdx = startSpan.start; origIdx < endSpan.end; origIdx++) {
        masked[origIdx] = true;
      }
    }
  }
}

export class ChatFilter {
  private readonly maxLen: number;
  private readonly windowMs: number;
  private readonly maxPerWindow: number;
  private readonly nowEpoch: () => number;
  private readonly userHistory = new Map<string, number[]>();

  constructor(options: ChatFilterOptions = {}) {
    this.maxLen = options.maxMessageLength ?? 300;
    this.windowMs = options.windowMs ?? 5_000;
    this.maxPerWindow = options.maxMessagesPerWindow ?? 5;
    this.nowEpoch = options.nowEpoch ?? (() => Date.now());
  }

  checkAndSanitize(userId: string, rawText: string): ChatCheckResult {
    const trimmed = rawText.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      return { ok: false, code: 'INVALID_CHAT', message: 'Chat message cannot be empty' };
    }
    if (trimmed.length > this.maxLen) {
      return {
        ok: false,
        code: 'INVALID_CHAT',
        message: `Chat message exceeds ${this.maxLen} characters`,
      };
    }

    const now = this.nowEpoch();
    const prev = this.userHistory.get(userId) ?? [];
    const recent = prev.filter((ts) => now - ts < this.windowMs);

    if (recent.length >= this.maxPerWindow) {
      this.userHistory.set(userId, recent);
      return {
        ok: false,
        code: 'CHAT_RATE_LIMITED',
        message: 'Slow down — too many chat messages sent',
      };
    }

    recent.push(now);
    this.userHistory.set(userId, recent);

    const diacriticView = buildDiacriticView(trimmed);
    const foldedView = foldTokenLetters(diacriticView);
    const compactView = buildCompactView(foldedView);

    const masked = new Array<boolean>(trimmed.length).fill(false);
    markMatches(diacriticView, DIACRITIC_PATTERNS, masked);
    markMatches(foldedView, FOLDED_PATTERNS, masked);
    markMatches(compactView, FOLDED_PATTERNS, masked);

    let sanitized = '';
    for (let i = 0; i < trimmed.length; i++) {
      sanitized += masked[i] ? '*' : trimmed[i]!;
    }
    return { ok: true, text: sanitized };
  }
}
