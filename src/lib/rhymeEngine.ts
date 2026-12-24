import { tokenizeWords } from './syllableCounter';

export type ToneGroup = 'bang' | 'trac_nhe' | 'trac_gat';

export type RhymeMode = 'exact' | 'slant' | 'multi';

export interface RimeInfo {
  raw: string;
  normalized: string;
  rime: string;
  nucleus: string;
  coda: string;
  toneGroup: ToneGroup;
  slantKey: string;
  isEnglish: boolean;
}

export interface RhymeMatch {
  word: string;
  score: number;
  kind: 'exact' | 'near_tone' | 'slant' | 'multi';
  toneGroup: ToneGroup;
  rime: string;
}

export interface IndexedRhymeEntry {
  word: string;
  lower: string;
  infos: RimeInfo[];
  last: RimeInfo;
  isPhrase: boolean;
}

export interface RhymeIndex {
  total: number;
  byRime: Map<string, IndexedRhymeEntry[]>;
  bySlant: Map<string, IndexedRhymeEntry[]>;
  phrasesByRime: Map<string, IndexedRhymeEntry[]>;
  phrasesBySlant: Map<string, IndexedRhymeEntry[]>;
}

export function buildRhymeIndex(dictionary: string[]): RhymeIndex {
  const byRime = new Map<string, IndexedRhymeEntry[]>();
  const bySlant = new Map<string, IndexedRhymeEntry[]>();
  const phrasesByRime = new Map<string, IndexedRhymeEntry[]>();
  const phrasesBySlant = new Map<string, IndexedRhymeEntry[]>();

  const pushMap = (map: Map<string, IndexedRhymeEntry[]>, key: string, item: IndexedRhymeEntry) => {
    if (!key || key === '-') return;
    let arr = map.get(key);
    if (!arr) {
      arr = [];
      map.set(key, arr);
    }
    arr.push(item);
  };

  let total = 0;
  for (const rawEntry of dictionary) {
    const word = rawEntry.trim();
    if (!word) continue;
    const words = tokenizeWords(word);
    if (words.length === 0) continue;
    const infos = words.map(extractVietnameseRime);
    const last = infos[infos.length - 1];
    if (!last.rime) continue;

    const item: IndexedRhymeEntry = {
      word,
      lower: word.toLowerCase(),
      infos,
      last,
      isPhrase: infos.length >= 2,
    };
    total++;

    pushMap(byRime, last.rime, item);
    pushMap(bySlant, last.slantKey, item);
    if (item.isPhrase) {
      pushMap(phrasesByRime, last.rime, item);
      pushMap(phrasesBySlant, last.slantKey, item);
    }
  }

  return { total, byRime, bySlant, phrasesByRime, phrasesBySlant };
}

export function findRhymesIndexed(
  query: string,
  index: RhymeIndex | null,
  mode: RhymeMode,
  limit = 160,
): { target: RimeInfo[]; matches: RhymeMatch[] } {
  if (!index) return { target: [], matches: [] };
  const qWords = tokenizeWords(query);
  if (qWords.length === 0) return { target: [], matches: [] };

  const targetInfos = qWords.map(extractVietnameseRime);
  const lastTarget = targetInfos[targetInfos.length - 1];
  const normalizedQuery = qWords.join(' ').toLowerCase();

  const seen = new Set<string>();
  const matches: RhymeMatch[] = [];

  // Chỉ duyệt đúng bucket khớp thay vì quét toàn bộ 39.000 mục!
  let candidates: IndexedRhymeEntry[];
  if (mode === 'exact') {
    candidates = index.byRime.get(lastTarget.rime) ?? [];
  } else if (mode === 'multi') {
    const exactPhrases = index.phrasesByRime.get(lastTarget.rime) ?? [];
    const slantPhrases = index.phrasesBySlant.get(lastTarget.slantKey) ?? [];
    candidates = exactPhrases.length >= 40 ? exactPhrases : [...exactPhrases, ...slantPhrases];
  } else {
    const exactList = index.byRime.get(lastTarget.rime) ?? [];
    const slantList = index.bySlant.get(lastTarget.slantKey) ?? [];
    candidates = [...exactList, ...slantList];
  }

  for (const entry of candidates) {
    if (entry.lower === normalizedQuery || seen.has(entry.lower)) continue;
    const eInfos = entry.infos;
    const lastEntry = entry.last;

    if (mode === 'multi' && targetInfos.length >= 2) {
      if (eInfos.length < 2) continue;
      const compareLen = Math.min(targetInfos.length, eInfos.length);
      let score = 0;
      let matchedCount = 0;
      for (let i = 1; i <= compareLen; i++) {
        const ti = targetInfos[targetInfos.length - i];
        const ei = eInfos[eInfos.length - i];
        if (ti.rime === ei.rime && ti.toneGroup === ei.toneGroup) {
          score += 50;
          matchedCount++;
        } else if (ti.rime === ei.rime) {
          score += 36;
          matchedCount++;
        } else if (ti.slantKey === ei.slantKey && ti.slantKey !== '-') {
          score += 24;
          matchedCount++;
        }
      }
      if (matchedCount >= 2 || (compareLen === 2 && score >= 60)) {
        seen.add(entry.lower);
        matches.push({
          word: entry.word,
          score,
          kind: 'multi',
          toneGroup: lastEntry.toneGroup,
          rime: eInfos.slice(-compareLen).map((x) => x.rime).join('-'),
        });
      }
      continue;
    }

    if (mode === 'multi' && targetInfos.length === 1) {
      if (eInfos.length < 2) continue;
      if (lastEntry.rime === lastTarget.rime) {
        seen.add(entry.lower);
        matches.push({
          word: entry.word,
          score: lastEntry.toneGroup === lastTarget.toneGroup ? 90 : 75,
          kind: 'multi',
          toneGroup: lastEntry.toneGroup,
          rime: lastEntry.rime,
        });
      } else if (lastEntry.slantKey === lastTarget.slantKey && lastTarget.slantKey !== '-') {
        seen.add(entry.lower);
        matches.push({
          word: entry.word,
          score: 60,
          kind: 'slant',
          toneGroup: lastEntry.toneGroup,
          rime: lastEntry.rime,
        });
      }
      continue;
    }

    if (mode === 'exact') {
      if (lastEntry.rime === lastTarget.rime) {
        seen.add(entry.lower);
        const sameTone = lastEntry.toneGroup === lastTarget.toneGroup;
        const phraseBonus = entry.isPhrase ? 4 : 0;
        matches.push({
          word: entry.word,
          score: (sameTone ? 100 : 80) + phraseBonus,
          kind: sameTone ? 'exact' : 'near_tone',
          toneGroup: lastEntry.toneGroup,
          rime: lastEntry.rime,
        });
      }
      continue;
    }

    // Slant mode
    if (lastEntry.rime === lastTarget.rime) {
      seen.add(entry.lower);
      matches.push({
        word: entry.word,
        score: lastEntry.toneGroup === lastTarget.toneGroup ? 100 : 86,
        kind: lastEntry.toneGroup === lastTarget.toneGroup ? 'exact' : 'near_tone',
        toneGroup: lastEntry.toneGroup,
        rime: lastEntry.rime,
      });
    } else if (lastEntry.slantKey === lastTarget.slantKey && lastTarget.slantKey !== '-') {
      seen.add(entry.lower);
      const sameTone = lastEntry.toneGroup === lastTarget.toneGroup;
      matches.push({
        word: entry.word,
        score: sameTone ? 72 : 60,
        kind: 'slant',
        toneGroup: lastEntry.toneGroup,
        rime: lastEntry.rime,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.word.length - b.word.length);
  return { target: targetInfos, matches: matches.slice(0, limit) };
}

export interface HighlightToken {
  text: string;
  isWord: boolean;
  groupId: number | null;
  rime?: string;
}

export const RHYME_PALETTE = [
  { name: 'amber', color: '#e09f3e', bg: 'rgba(224, 159, 62, 0.22)', border: 'rgba(224, 159, 62, 0.5)' },
  { name: 'terracotta', color: '#e07a5f', bg: 'rgba(209, 96, 61, 0.24)', border: 'rgba(209, 96, 61, 0.52)' },
  { name: 'sage', color: '#81b29a', bg: 'rgba(108, 154, 139, 0.24)', border: 'rgba(108, 154, 139, 0.52)' },
  { name: 'blue', color: '#84a9c9', bg: 'rgba(108, 142, 173, 0.24)', border: 'rgba(108, 142, 173, 0.52)' },
  { name: 'plum', color: '#b794c4', bg: 'rgba(155, 114, 170, 0.24)', border: 'rgba(155, 114, 170, 0.52)' },
  { name: 'ochre', color: '#d4c36a', bg: 'rgba(201, 180, 88, 0.22)', border: 'rgba(201, 180, 88, 0.48)' },
] as const;

export const TONE_LABELS: Record<ToneGroup, string> = {
  bang: 'Bằng (ngang/huyền)',
  trac_nhe: 'Trắc nhẹ (hỏi/ngã)',
  trac_gat: 'Trắc gắt (sắc/nặng)',
};

const ONSETS = [
  'ngh', 'ng', 'nh', 'ch', 'gh', 'gi', 'kh', 'ph', 'qu', 'th', 'tr',
  'b', 'c', 'd', 'đ', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'q', 'r', 's', 't', 'v', 'x',
];

const HUYEN_CHARS = /[àằầèềìòồờùừỳ]/;
const HOI_CHARS = /[ảẳẩẻểỉỏổởủửỷ]/;
const NGA_CHARS = /[ãẵẫẽễĩõỗỡũữỹ]/;
const SAC_CHARS = /[áắấéếíóốớúứý]/;
const NANG_CHARS = /[ạặậẹệịọộợụựỵ]/;

const COMBINING_TONES_RE = /[\u0300\u0301\u0303\u0309\u0323]/g;

// Ánh xạ âm đuôi tiếng Anh phổ biến sang dạng vần gần tiếng Việt để hỗ trợ code-switch Anh–Việt.
const ENGLISH_RIME_RULES: Array<[RegExp, string, ToneGroup]> = [
  [/(?:ay|ey|ade|ame|ane|ake|ace|ate|ave|ain|age)$/i, 'ây', 'bang'],
  [/(?:ight|ite|ide|ine|ime|ire|ife|ind|ive)$/i, 'ai', 'bang'],
  [/^(?:sky|fly|try|cry|why|my|by|shy|dry|high|sigh)$/i, 'ai', 'bang'],
  [/(?:ow|oe|ode|old|one|ose|ote|oul|own)$/i, 'ô', 'bang'],
  [/(?:ee|ea|eam|een|eel|eet|eep|eat|ene|eal)$/i, 'i', 'bang'],
  [/(?:oon|une|oom|ool|ood|oup|ue|ew|oo)$/i, 'un', 'bang'],
  [/(?:ound|out|oud|our)$/i, 'ao', 'bang'],
  [/(?:ar|art|ark|ard|arm|are)$/i, 'a', 'bang'],
  [/(?:or|ore|orn|ort|orm)$/i, 'o', 'bang'],
  [/(?:ing|ink|in|im|ill|il|it|is)$/i, 'inh', 'bang'],
  [/(?:ang|ank|and|an|am|ap|at|ack|ag)$/i, 'ang', 'bang'],
  [/(?:ong|onk|ond|on|om|ot|ock|og)$/i, 'ong', 'bang'],
  [/(?:ung|unk|un|um|ut|uck|up|ug|ub)$/i, 'ung', 'bang'],
  [/(?:eng|end|en|em|et|eck|ell|ep|ed)$/i, 'en', 'bang'],
  [/(?:oil|oy|oice|oin)$/i, 'oi', 'bang'],
  [/(?:o|oh|go|no|so|bro|flow|show|slow|glow|know)$/i, 'ô', 'bang'],
];

const KNOWN_ENGLISH_WORDS = new Set([
  'flow', 'show', 'glow', 'slow', 'know', 'go', 'low', 'grow', 'bro', 'solo', 'tempo',
  'night', 'light', 'fight', 'right', 'bright', 'sight', 'flight', 'height', 'midnight', 'spotlight',
  'time', 'rhyme', 'climb', 'prime', 'crime', 'line', 'shine', 'fine', 'mind', 'grind', 'find', 'blind',
  'dream', 'team', 'stream', 'cream', 'theme', 'scene', 'clean', 'mean', 'real', 'feel', 'deal', 'heal',
  'steel', 'chill', 'still', 'skill', 'kill', 'bill', 'stay', 'play', 'gray',
  'away', 'okay', 'replay', 'fade', 'made', 'shade', 'trade', 'grade', 'blade', 'rain', 'pain', 'brain',
  'train', 'chain', 'main', 'gain', 'lane', 'same', 'name', 'game', 'fame', 'flame', 'blame', 'soul',
  'cold', 'gold', 'hold', 'told', 'bold', 'old', 'road', 'mode', 'code', 'load', 'home', 'alone', 'zone',
  'tone', 'phone', 'stone', 'beat', 'heat', 'street', 'sweet', 'meet', 'feet', 'seat', 'loop', 'mood',
  'good', 'hood', 'wood', 'cool', 'fool', 'rule', 'moon', 'soon', 'tune', 'fire', 'higher', 'wire',
  'tired', 'vibe', 'ride', 'side', 'hide', 'slide', 'pride', 'wide', 'life', 'knife', 'star', 'far',
  'car', 'bar', 'scar', 'heart', 'part', 'start', 'dark', 'park', 'spark', 'demo', 'echo', 'vinyl',
  'static', 'horizon', 'shadow', 'talk', 'late', 'love', 'move', 'smoke', 'white', 'voice', 'choice',
  'sky', 'fly', 'try', 'cry', 'why', 'shy', 'dry', 'high',
]);

function detectToneGroup(nfcLower: string): ToneGroup {
  if (SAC_CHARS.test(nfcLower) || NANG_CHARS.test(nfcLower)) return 'trac_gat';
  if (HOI_CHARS.test(nfcLower) || NGA_CHARS.test(nfcLower)) return 'trac_nhe';
  if (HUYEN_CHARS.test(nfcLower)) return 'bang';
  return 'bang';
}

function stripToneOnly(nfcLower: string): string {
  // Giữ nguyên dấu mũ/móc tiếng Việt (ă, â, ê, ô, ơ, ư, đ), chỉ bỏ 5 dấu thanh.
  return nfcLower
    .normalize('NFD')
    .replace(COMBINING_TONES_RE, '')
    .normalize('NFC');
}

function stripOnset(toneless: string): string {
  // Xử lý đặc biệt 'gi': nếu sau 'gi' không có nguyên âm (vd: "gì", "gìn", "giữ"), chỉ bỏ 'g'.
  if (toneless.startsWith('gi') && toneless.length > 2) {
    const afterGi = toneless.slice(2);
    if (!/^[aăâeêioôơuưy]/.test(afterGi)) {
      return toneless.slice(1);
    }
    return afterGi;
  }
  for (const onset of ONSETS) {
    if (toneless.startsWith(onset) && toneless.length > onset.length) {
      const rest = toneless.slice(onset.length);
      if (/[aăâeêioôơuưy]/.test(rest)) {
        return rest;
      }
    }
  }
  return toneless;
}

function normalizeRimeSpelling(rime: string): string {
  // Chuẩn hóa y/i ở cuối âm tiết mở và các biến thể tương đương: y -> i, ay giữ nguyên
  if (rime === 'y') return 'i';
  if (rime === 'uy') return 'ui';
  if (rime === 'iê') return 'ia';
  if (rime === 'yê') return 'ia';
  if (rime === 'uô') return 'ua';
  if (rime === 'ươ') return 'ưa';
  return rime
    .replace(/^yê/, 'iê')
    .replace(/^uyê/, 'uiê');
}

function extractCoda(rime: string): { nucleus: string; coda: string } {
  const codaMatch = rime.match(/(ng|nh|ch|[mnptcuyio])$/);
  if (!codaMatch) {
    return { nucleus: rime, coda: '' };
  }
  const coda = codaMatch[1];
  const nucleus = rime.slice(0, rime.length - coda.length);
  if (!nucleus) {
    return { nucleus: rime, coda: '' };
  }
  return { nucleus, coda };
}

function codaFamily(coda: string): string {
  if (!coda) return '';
  if (coda === 'n' || coda === 'ng' || coda === 'm' || coda === 'nh') return 'N';
  if (coda === 't' || coda === 'c' || coda === 'p' || coda === 'ch') return 'T';
  if (coda === 'i' || coda === 'y') return 'I';
  if (coda === 'u' || coda === 'o') return 'U';
  return coda;
}

function nucleusFamily(nucleus: string): string {
  return nucleus
    .replace(/yê|iê/g, 'iê')
    .replace(/ă|â/g, 'a')
    .replace(/ô/g, 'ô')
    .replace(/ơ/g, 'ơ')
    .replace(/y/g, 'i');
}

function isLikelyEnglish(word: string): boolean {
  const lower = word.toLowerCase();
  if (!/^[a-z]+$/.test(lower)) return false;
  if (KNOWN_ENGLISH_WORDS.has(lower)) return true;
  // Các mẫu ký tự hiếm/không tồn tại trong tiếng Việt thuần
  if (/[fjzw]/.test(lower)) return true;
  if (/(?:ck|sh|ight|ee|ea|oo|ll|ss|tt|nd|nt|ld|st|rn|rm|rk|sk|sp|pl|cl|bl|fl|gl|sl|dr|cr|fr|gr|br|pr)$/.test(lower)) {
    return true;
  }
  if (lower.length >= 5) return true;
  return false;
}

export function extractVietnameseRime(word: string): RimeInfo {
  const raw = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const nfcLower = raw.normalize('NFC').toLowerCase();

  if (!nfcLower) {
    return {
      raw,
      normalized: '',
      rime: '',
      nucleus: '',
      coda: '',
      toneGroup: 'bang',
      slantKey: '',
      isEnglish: false,
    };
  }

  if (isLikelyEnglish(nfcLower)) {
    for (const [pattern, mappedRime, tone] of ENGLISH_RIME_RULES) {
      if (pattern.test(nfcLower)) {
        const { nucleus, coda } = extractCoda(mappedRime);
        return {
          raw,
          normalized: nfcLower,
          rime: mappedRime,
          nucleus,
          coda,
          toneGroup: tone,
          slantKey: `${nucleusFamily(nucleus)}-${codaFamily(coda)}`,
          isEnglish: true,
        };
      }
    }
  }

  const toneGroup = detectToneGroup(nfcLower);
  const toneless = stripToneOnly(nfcLower);
  const rimeRaw = stripOnset(toneless);
  const rime = normalizeRimeSpelling(rimeRaw);
  const { nucleus, coda } = extractCoda(rime);
  const slantKey = `${nucleusFamily(nucleus)}-${codaFamily(coda)}`;

  return {
    raw,
    normalized: nfcLower,
    rime,
    nucleus,
    coda,
    toneGroup,
    slantKey,
    isEnglish: false,
  };
}

export function findRhymes(
  query: string,
  dictionary: string[],
  mode: RhymeMode,
  limit = 60,
): { target: RimeInfo[]; matches: RhymeMatch[] } {
  const qWords = tokenizeWords(query);
  if (qWords.length === 0) return { target: [], matches: [] };

  const targetInfos = qWords.map(extractVietnameseRime);
  const lastTarget = targetInfos[targetInfos.length - 1];
  const normalizedQuery = qWords.join(' ').toLowerCase();

  const seen = new Set<string>();
  const matches: RhymeMatch[] = [];

  for (const entry of dictionary) {
    const cleanEntry = entry.trim();
    if (!cleanEntry) continue;
    const entryLower = cleanEntry.toLowerCase();
    if (entryLower === normalizedQuery || seen.has(entryLower)) continue;

    const eWords = tokenizeWords(cleanEntry);
    if (eWords.length === 0) continue;
    const eInfos = eWords.map(extractVietnameseRime);
    const lastEntry = eInfos[eInfos.length - 1];

    if (mode === 'multi' && targetInfos.length >= 2) {
      if (eInfos.length < 2) continue;
      const compareLen = Math.min(targetInfos.length, eInfos.length);
      let score = 0;
      let matchedCount = 0;
      for (let i = 1; i <= compareLen; i++) {
        const ti = targetInfos[targetInfos.length - i];
        const ei = eInfos[eInfos.length - i];
        if (ti.rime === ei.rime && ti.toneGroup === ei.toneGroup) {
          score += 50;
          matchedCount++;
        } else if (ti.rime === ei.rime) {
          score += 36;
          matchedCount++;
        } else if (ti.slantKey === ei.slantKey && ti.slantKey !== '-') {
          score += 24;
          matchedCount++;
        }
      }
      if (matchedCount >= 2 || (compareLen === 2 && score >= 60)) {
        seen.add(entryLower);
        matches.push({
          word: cleanEntry,
          score,
          kind: 'multi',
          toneGroup: lastEntry.toneGroup,
          rime: eInfos.slice(-compareLen).map((x) => x.rime).join('-'),
        });
      }
      continue;
    }

    if (mode === 'multi' && targetInfos.length === 1) {
      // Nếu người dùng nhập 1 từ ở chế độ đa vần, ưu tiên trả về các cụm 2 tiếng kết thúc cùng vần.
      if (eInfos.length < 2) continue;
      if (lastEntry.rime === lastTarget.rime) {
        seen.add(entryLower);
        matches.push({
          word: cleanEntry,
          score: lastEntry.toneGroup === lastTarget.toneGroup ? 90 : 75,
          kind: 'multi',
          toneGroup: lastEntry.toneGroup,
          rime: lastEntry.rime,
        });
      } else if (lastEntry.slantKey === lastTarget.slantKey && lastTarget.slantKey !== '-') {
        seen.add(entryLower);
        matches.push({
          word: cleanEntry,
          score: 60,
          kind: 'slant',
          toneGroup: lastEntry.toneGroup,
          rime: lastEntry.rime,
        });
      }
      continue;
    }

    if (mode === 'exact') {
      if (lastEntry.rime === lastTarget.rime) {
        seen.add(entryLower);
        const sameTone = lastEntry.toneGroup === lastTarget.toneGroup;
        const phraseBonus = eInfos.length >= 2 ? 4 : 0;
        matches.push({
          word: cleanEntry,
          score: (sameTone ? 100 : 80) + phraseBonus,
          kind: sameTone ? 'exact' : 'near_tone',
          toneGroup: lastEntry.toneGroup,
          rime: lastEntry.rime,
        });
      }
      continue;
    }

    // Slant / assonance mode
    if (lastEntry.rime === lastTarget.rime) {
      seen.add(entryLower);
      matches.push({
        word: cleanEntry,
        score: lastEntry.toneGroup === lastTarget.toneGroup ? 100 : 86,
        kind: lastEntry.toneGroup === lastTarget.toneGroup ? 'exact' : 'near_tone',
        toneGroup: lastEntry.toneGroup,
        rime: lastEntry.rime,
      });
    } else if (lastEntry.slantKey === lastTarget.slantKey && lastTarget.slantKey !== '-') {
      seen.add(entryLower);
      const sameTone = lastEntry.toneGroup === lastTarget.toneGroup;
      matches.push({
        word: cleanEntry,
        score: sameTone ? 72 : 60,
        kind: 'slant',
        toneGroup: lastEntry.toneGroup,
        rime: lastEntry.rime,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.word.length - b.word.length);
  return { target: targetInfos, matches: matches.slice(0, limit) };
}

/**
 * Phân tích và tô màu các nhóm vần lặp lại trong một block lời rap.
 * Ưu tiên gom nhóm theo (rime + toneGroup) cho vần lặp >= 2 lần,
 * và tự động bắt cả vần cuối câu lẫn vần nội bộ (internal rhyme).
 */
export function analyzeSongRhymes(lines: string[]): {
  lineTokens: HighlightToken[][];
  groupCount: number;
  legend: Array<{ groupId: number; rime: string; count: number }>;
} {
  const keyCounts = new Map<string, { count: number; endCount: number; rimeLabel: string }>();

  const rawLinesParsed = lines.map((line) => {
    const parts = line.split(/(\s+)/);
    const wordIndices: number[] = [];
    parts.forEach((p, idx) => {
      const cleaned = p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (cleaned) wordIndices.push(idx);
    });
    const lastWordIdx = wordIndices.length > 0 ? wordIndices[wordIndices.length - 1] : -1;
    const secondLastWordIdx = wordIndices.length > 1 ? wordIndices[wordIndices.length - 2] : -1;
    return { parts, lastWordIdx, secondLastWordIdx };
  });

  // Đếm tần suất các vần xuất hiện trong block (tập trung vào cuối câu và gần cuối câu + vần nội bộ dài >= 2 ký tự)
  for (const parsed of rawLinesParsed) {
    parsed.parts.forEach((part, idx) => {
      const cleaned = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!cleaned) return;
      const info = extractVietnameseRime(cleaned);
      if (!info.rime) return;
      const isEnd = idx === parsed.lastWordIdx || idx === parsed.secondLastWordIdx;
      const key = `${info.rime}|${info.toneGroup}`;
      const prev = keyCounts.get(key) ?? { count: 0, endCount: 0, rimeLabel: info.rime };
      prev.count += 1;
      if (isEnd) prev.endCount += 1;
      keyCounts.set(key, prev);
    });
  }

  // Chọn tối đa 6 nhóm vần nổi bật nhất (ưu tiên vần cuối câu, sau đó đến số lần xuất hiện)
  const ranked = Array.from(keyCounts.entries())
    .filter(([, meta]) => meta.count >= 2 && (meta.endCount >= 1 || meta.rimeLabel.length >= 2))
    .sort((a, b) => b[1].endCount - a[1].endCount || b[1].count - a[1].count)
    .slice(0, RHYME_PALETTE.length);

  const keyToGroup = new Map<string, number>();
  const legend: Array<{ groupId: number; rime: string; count: number }> = [];
  ranked.forEach(([key, meta], idx) => {
    keyToGroup.set(key, idx);
    legend.push({ groupId: idx, rime: meta.rimeLabel, count: meta.count });
  });

  const lineTokens: HighlightToken[][] = rawLinesParsed.map((parsed) =>
    parsed.parts.map((part) => {
      const cleaned = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!cleaned) {
        return { text: part, isWord: false, groupId: null };
      }
      const info = extractVietnameseRime(cleaned);
      const key = `${info.rime}|${info.toneGroup}`;
      const groupId = keyToGroup.has(key) ? keyToGroup.get(key)! : null;
      return { text: part, isWord: true, groupId, rime: info.rime };
    }),
  );

  return { lineTokens, groupCount: legend.length, legend };
}
