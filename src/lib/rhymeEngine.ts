import { tokenizeWords } from './syllableCounter';

export type ToneGroup = 'bang' | 'trac_nhe' | 'trac_gat';

export type ExactTone = 'ngang' | 'huyen' | 'hoi' | 'nga' | 'sac' | 'nang';

export type RhymeMode = 'exact' | 'slant' | 'multi';

export type RhymeTier =
  | 'double_exact'
  | 'double_slant'
  | 'single_tone'
  | 'single_rime'
  | 'slant'
  | 'none';

export interface RimeInfo {
  raw: string;
  normalized: string;
  rime: string;
  /** Vần đã bỏ âm đệm o/u (vd: oai -> ai, oan -> an, uân -> ân, uyên -> iên) */
  baseRime: string;
  nucleus: string;
  coda: string;
  exactTone: ExactTone;
  toneGroup: ToneGroup;
  slantKey: string;
  isEnglish: boolean;
}

export interface RhymeMatch {
  word: string;
  score: number;
  kind: 'exact' | 'near_tone' | 'slant' | 'multi';
  tier: RhymeTier;
  toneGroup: ToneGroup;
  exactTone: ExactTone;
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
  byBaseRime: Map<string, IndexedRhymeEntry[]>;
  bySlant: Map<string, IndexedRhymeEntry[]>;
  phrasesByBaseRime: Map<string, IndexedRhymeEntry[]>;
  phrasesBySlant: Map<string, IndexedRhymeEntry[]>;
  singlesByBaseRime: Map<string, IndexedRhymeEntry[]>;
  singlesBySlant: Map<string, IndexedRhymeEntry[]>;
}

export const TONE_LABELS: Record<ToneGroup, string> = {
  bang: 'Bằng (ngang/huyền)',
  trac_nhe: 'Trắc nhẹ (hỏi/ngã)',
  trac_gat: 'Trắc gắt (sắc/nặng)',
};

export const EXACT_TONE_LABELS: Record<ExactTone, string> = {
  ngang: 'ngang',
  huyen: 'huyền',
  hoi: 'hỏi',
  nga: 'ngã',
  sac: 'sắc',
  nang: 'nặng',
};

export const TIER_LABELS: Record<Exclude<RhymeTier, 'none'>, string> = {
  double_exact: 'Vần đôi chuẩn',
  double_slant: 'Vần đôi',
  single_tone: 'Đồng dấu',
  single_rime: 'Vần đơn',
  slant: 'Vần thông',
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
const ENGLISH_RIME_RULES: Array<[RegExp, string, ExactTone, ToneGroup]> = [
  [/(?:ay|ey|ade|ame|ane|ake|ace|ate|ave|ain|age)$/i, 'ây', 'ngang', 'bang'],
  [/(?:ight|ite|ide|ine|ime|ire|ife|ind|ive)$/i, 'ai', 'ngang', 'bang'],
  [/^(?:sky|fly|try|cry|why|my|by|shy|dry|high|sigh)$/i, 'ai', 'ngang', 'bang'],
  [/(?:ow|oe|ode|old|one|ose|ote|oul|own)$/i, 'ô', 'ngang', 'bang'],
  [/(?:ee|ea|eam|een|eel|eet|eep|eat|ene|eal)$/i, 'i', 'ngang', 'bang'],
  [/(?:oon|une|oom|ool|ood|oup|ue|ew|oo)$/i, 'un', 'ngang', 'bang'],
  [/(?:ound|out|oud|our)$/i, 'ao', 'ngang', 'bang'],
  [/(?:ar|art|ark|ard|arm|are)$/i, 'a', 'ngang', 'bang'],
  [/(?:or|ore|orn|ort|orm)$/i, 'o', 'ngang', 'bang'],
  [/(?:ing|ink|in|im|ill|il|it|is)$/i, 'inh', 'ngang', 'bang'],
  [/(?:ang|ank|and|an|am|ap|at|ack|ag)$/i, 'ang', 'ngang', 'bang'],
  [/(?:ong|onk|ond|on|om|ot|ock|og)$/i, 'ong', 'ngang', 'bang'],
  [/(?:ung|unk|un|um|ut|uck|up|ug|ub)$/i, 'ung', 'ngang', 'bang'],
  [/(?:eng|end|en|em|et|eck|ell|ep|ed)$/i, 'en', 'ngang', 'bang'],
  [/(?:oil|oy|oice|oin)$/i, 'oi', 'ngang', 'bang'],
  [/(?:o|oh|go|no|so|bro|flow|show|slow|glow|know)$/i, 'ô', 'ngang', 'bang'],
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

function detectExactTone(nfcLower: string): ExactTone {
  if (SAC_CHARS.test(nfcLower)) return 'sac';
  if (NANG_CHARS.test(nfcLower)) return 'nang';
  if (HOI_CHARS.test(nfcLower)) return 'hoi';
  if (NGA_CHARS.test(nfcLower)) return 'nga';
  if (HUYEN_CHARS.test(nfcLower)) return 'huyen';
  return 'ngang';
}

function toneToGroup(t: ExactTone): ToneGroup {
  if (t === 'sac' || t === 'nang') return 'trac_gat';
  if (t === 'hoi' || t === 'nga') return 'trac_nhe';
  return 'bang';
}

function stripToneOnly(nfcLower: string): string {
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
  if (rime === 'y') return 'i';
  if (rime === 'iê') return 'ia';
  if (rime === 'yê') return 'ia';
  if (rime === 'uô') return 'ua';
  if (rime === 'ươ') return 'ưa';
  return rime
    .replace(/^yê/, 'iê')
    .replace(/^uyê/, 'uyê');
}

/**
 * Bỏ âm đệm (medial glide o/u) để bắt chuẩn vần tiếng Việt:
 * hoài (oai) <-> dài (ai), toàn (oan) <-> bàn (an), tuần (uân) <-> gần (ân),
 * quên/thuê (uê) <-> lê (ê), thuyền (uyên) <-> thiên (iên).
 */
function stripMedialGlide(rime: string): string {
  if (rime.length >= 2) {
    // o + a/ă/e (oai -> ai, oan -> an, oang -> ang, oanh -> anh, oăt -> ăt, oe -> e, oen -> en)
    if (rime[0] === 'o' && /^[aăe]/.test(rime[1])) {
      return rime.slice(1);
    }
    // u + â/ê (uân -> ân, uât -> ât, uây -> ây, uê -> ê, uên -> ên, uênh -> ênh)
    if (rime[0] === 'u' && /^[âê]/.test(rime[1])) {
      return rime.slice(1);
    }
    // u + y (uy -> i, uya -> ia, uyên -> iên, uynh -> inh, uyt -> it)
    if (rime.startsWith('uy')) {
      const after = rime.slice(2);
      if (!after) return 'i';
      if (after.startsWith('ê')) return 'i' + after;
      return 'i' + after;
    }
  }
  return rime;
}

function extractCoda(baseRime: string): { nucleus: string; coda: string } {
  const codaMatch = baseRime.match(/(ng|nh|ch|[mnptcuyio])$/);
  if (!codaMatch) {
    return { nucleus: baseRime, coda: '' };
  }
  const coda = codaMatch[1];
  const nucleus = baseRime.slice(0, baseRime.length - coda.length);
  if (!nucleus) {
    return { nucleus: baseRime, coda: '' };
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
  // Gom nguyên âm đôi về nguyên âm chính để vần đa âm rap bắt cực nhạy:
  // thiên (iên -> ê-N) <-> đêm (êm -> ê-N) <-> quên (ên -> ê-N) <-> bên (ên -> ê-N)
  // buồn (uôn -> ô-N) <-> hồn (ôn -> ô-N), đường (ương -> ơ-N) <-> hơn (ơn -> ơ-N)
  return nucleus
    .replace(/yê|iê/g, 'ê')
    .replace(/uô/g, 'ô')
    .replace(/ươ/g, 'ơ')
    .replace(/ă|â/g, 'a')
    .replace(/y/g, 'i');
}

function isLikelyEnglish(word: string): boolean {
  const lower = word.toLowerCase();
  if (!/^[a-z]+$/.test(lower)) return false;
  if (KNOWN_ENGLISH_WORDS.has(lower)) return true;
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
      baseRime: '',
      nucleus: '',
      coda: '',
      exactTone: 'ngang',
      toneGroup: 'bang',
      slantKey: '',
      isEnglish: false,
    };
  }

  if (isLikelyEnglish(nfcLower)) {
    for (const [pattern, mappedRime, exactTone, toneGroup] of ENGLISH_RIME_RULES) {
      if (pattern.test(nfcLower)) {
        const baseRime = stripMedialGlide(mappedRime);
        const { nucleus, coda } = extractCoda(baseRime);
        return {
          raw,
          normalized: nfcLower,
          rime: mappedRime,
          baseRime,
          nucleus,
          coda,
          exactTone,
          toneGroup,
          slantKey: `${nucleusFamily(nucleus)}-${codaFamily(coda)}`,
          isEnglish: true,
        };
      }
    }
  }

  const exactTone = detectExactTone(nfcLower);
  const toneGroup = toneToGroup(exactTone);
  const toneless = stripToneOnly(nfcLower);
  const rimeRaw = stripOnset(toneless);
  const rime = normalizeRimeSpelling(rimeRaw);
  const baseRime = stripMedialGlide(rime);
  const { nucleus, coda } = extractCoda(baseRime);
  const slantKey = `${nucleusFamily(nucleus)}-${codaFamily(coda)}`;

  return {
    raw,
    normalized: nfcLower,
    rime,
    baseRime,
    nucleus,
    coda,
    exactTone,
    toneGroup,
    slantKey,
    isEnglish: false,
  };
}

/**
 * Chấm điểm khớp vần giữa 2 âm tiết đơn lẻ.
 * Trả về mức khớp: exact_base (hoài-dài, tài-dài), slant (quên-đêm, thiên-đêm), hoặc none.
 */
function scoreSyllablePair(
  target: RimeInfo,
  cand: RimeInfo,
): { matched: boolean; exactRime: boolean; exactTone: boolean; sameToneGroup: boolean; points: number } {
  const sameBase = Boolean(target.baseRime && target.baseRime === cand.baseRime);
  const sameSlant = Boolean(target.slantKey && target.slantKey !== '-' && target.slantKey === cand.slantKey);
  if (!sameBase && !sameSlant) {
    return { matched: false, exactRime: false, exactTone: false, sameToneGroup: false, points: 0 };
  }
  const exactTone = target.exactTone === cand.exactTone;
  const sameToneGroup = target.toneGroup === cand.toneGroup;
  const sameLiteral = target.rime === cand.rime;

  if (sameBase) {
    const tonePts = exactTone ? 40 : sameToneGroup ? 24 : 8;
    return {
      matched: true,
      exactRime: true,
      exactTone,
      sameToneGroup,
      points: (sameLiteral ? 64 : 60) + tonePts,
    };
  }
  // Slant (vd: đêm <-> quên / bên / trên / thiên)
  const tonePts = exactTone ? 26 : sameToneGroup ? 16 : 4;
  return {
    matched: true,
    exactRime: false,
    exactTone,
    sameToneGroup,
    points: 34 + tonePts,
  };
}

/**
 * Chấm điểm & phân tầng một cụm từ ứng viên so với cụm gốc (dùng chung cho cả Kho 39K và AI Verifier).
 * Thứ tự ưu tiên chuẩn rap Việt:
 * 1. double_exact: Khớp cả 2+ âm tiết (tiếng cuối chuẩn vần + đồng dấu/thanh, tiếng trước chuẩn hoặc thông + đồng thanh)
 * 2. double_slant: Khớp 2+ âm tiết (vần đôi mở rộng)
 * 3. single_tone: Khớp vần tiếng cuối + đúng dấu thanh (6 thanh)
 * 4. single_rime: Khớp vần tiếng cuối (cùng nhóm Bằng/Trắc hoặc khác dấu)
 * 5. slant: Vần thông tiếng cuối
 */
export function scorePhraseRhyme(
  queryInfos: RimeInfo[],
  candInfos: RimeInfo[],
): { tier: RhymeTier; score: number; kind: RhymeMatch['kind'] } {
  if (queryInfos.length === 0 || candInfos.length === 0) {
    return { tier: 'none', score: 0, kind: 'slant' };
  }

  const lastQ = queryInfos[queryInfos.length - 1];
  const lastC = candInfos[candInfos.length - 1];
  const lastPair = scoreSyllablePair(lastQ, lastC);

  if (!lastPair.matched) {
    return { tier: 'none', score: 0, kind: 'slant' };
  }

  // Trường hợp từ gốc có >= 2 âm tiết và ứng viên cũng có >= 2 âm tiết -> kiểm tra vần đôi / đa âm!
  if (queryInfos.length >= 2 && candInfos.length >= 2) {
    const prevQ = queryInfos[queryInfos.length - 2];
    const prevC = candInfos[candInfos.length - 2];
    const prevPair = scoreSyllablePair(prevQ, prevC);

    if (prevPair.matched) {
      // Bonus thêm nếu khớp âm tiết thứ 3 từ cuối (vần 3)
      let bonus3 = 0;
      if (queryInfos.length >= 3 && candInfos.length >= 3) {
        const p3 = scoreSyllablePair(queryInfos[queryInfos.length - 3], candInfos[candInfos.length - 3]);
        if (p3.matched) bonus3 = p3.points;
      }

      // Tiếng cuối chuẩn vần (vd: dài <-> hoài/tài/đài/ngài) & tiếng trước khớp (đêm <-> quên/thiên/bên/trên)
      if (lastPair.exactRime && (lastPair.exactTone || lastPair.sameToneGroup) && prevPair.sameToneGroup) {
        return {
          tier: 'double_exact',
          score: 300 + lastPair.points * 1.4 + prevPair.points + bonus3,
          kind: 'multi',
        };
      }
      if (lastPair.exactRime || (prevPair.exactRime && lastPair.sameToneGroup)) {
        return {
          tier: 'double_slant',
          score: 210 + lastPair.points + prevPair.points * 0.9 + bonus3,
          kind: 'multi',
        };
      }
      return {
        tier: 'double_slant',
        score: 165 + lastPair.points + prevPair.points * 0.7 + bonus3,
        kind: 'multi',
      };
    }
  }

  // Chỉ khớp tiếng cuối (vần đơn)
  if (lastPair.exactRime) {
    if (lastPair.exactTone) {
      return {
        tier: 'single_tone',
        score: 130 + lastPair.points + (candInfos.length >= 2 ? 4 : 0),
        kind: 'exact',
      };
    }
    return {
      tier: 'single_rime',
      score: 75 + lastPair.points + (candInfos.length >= 2 ? 3 : 0),
      kind: lastPair.sameToneGroup ? 'exact' : 'near_tone',
    };
  }

  return {
    tier: 'slant',
    score: 30 + lastPair.points,
    kind: 'slant',
  };
}

export function scorePhraseRhymeText(
  query: string,
  candidate: string,
): { tier: RhymeTier; score: number; kind: RhymeMatch['kind'] } {
  const qWords = tokenizeWords(query);
  const cWords = tokenizeWords(candidate);
  if (qWords.length === 0 || cWords.length === 0) {
    return { tier: 'none', score: 0, kind: 'slant' };
  }
  if (qWords.join(' ').toLowerCase() === cWords.join(' ').toLowerCase()) {
    return { tier: 'none', score: 0, kind: 'slant' };
  }
  return scorePhraseRhyme(qWords.map(extractVietnameseRime), cWords.map(extractVietnameseRime));
}

export function buildRhymeIndex(dictionary: string[]): RhymeIndex {
  const byBaseRime = new Map<string, IndexedRhymeEntry[]>();
  const bySlant = new Map<string, IndexedRhymeEntry[]>();
  const phrasesByBaseRime = new Map<string, IndexedRhymeEntry[]>();
  const phrasesBySlant = new Map<string, IndexedRhymeEntry[]>();
  const singlesByBaseRime = new Map<string, IndexedRhymeEntry[]>();
  const singlesBySlant = new Map<string, IndexedRhymeEntry[]>();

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
    if (!last.baseRime) continue;

    const item: IndexedRhymeEntry = {
      word,
      lower: word.toLowerCase(),
      infos,
      last,
      isPhrase: infos.length >= 2,
    };
    total++;

    pushMap(byBaseRime, last.baseRime, item);
    pushMap(bySlant, last.slantKey, item);
    if (item.isPhrase) {
      pushMap(phrasesByBaseRime, last.baseRime, item);
      pushMap(phrasesBySlant, last.slantKey, item);
    } else {
      pushMap(singlesByBaseRime, last.baseRime, item);
      pushMap(singlesBySlant, last.slantKey, item);
    }
  }

  return {
    total,
    byBaseRime,
    bySlant,
    phrasesByBaseRime,
    phrasesBySlant,
    singlesByBaseRime,
    singlesBySlant,
  };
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

  let candidates: IndexedRhymeEntry[];
  if (mode === 'exact') {
    candidates = index.byBaseRime.get(lastTarget.baseRime) ?? [];
  } else if (mode === 'multi') {
    const exactPhrases = index.phrasesByBaseRime.get(lastTarget.baseRime) ?? [];
    const slantPhrases = index.phrasesBySlant.get(lastTarget.slantKey) ?? [];
    candidates = [...exactPhrases, ...slantPhrases];
  } else {
    const exactList = index.byBaseRime.get(lastTarget.baseRime) ?? [];
    const slantList = index.bySlant.get(lastTarget.slantKey) ?? [];
    candidates = [...exactList, ...slantList];
  }

  for (const entry of candidates) {
    if (entry.lower === normalizedQuery || seen.has(entry.lower)) continue;

    if (mode === 'multi') {
      if (!entry.isPhrase) continue;
      const scored = scorePhraseRhyme(targetInfos, entry.infos);
      if (targetInfos.length >= 2) {
        if (scored.tier !== 'double_exact' && scored.tier !== 'double_slant') continue;
      } else if (scored.tier === 'none') {
        continue;
      }
      seen.add(entry.lower);
      matches.push({
        word: entry.word,
        score: scored.score,
        kind: scored.kind,
        tier: scored.tier,
        toneGroup: entry.last.toneGroup,
        exactTone: entry.last.exactTone,
        rime: entry.infos.slice(-Math.min(targetInfos.length, entry.infos.length)).map((x) => x.rime).join('-'),
      });
      continue;
    }

    const scored = scorePhraseRhyme(targetInfos, entry.infos);
    if (scored.tier === 'none') continue;
    if (mode === 'exact' && scored.tier === 'slant') continue;

    seen.add(entry.lower);
    matches.push({
      word: entry.word,
      score: scored.score,
      kind: scored.kind,
      tier: scored.tier,
      toneGroup: entry.last.toneGroup,
      exactTone: entry.last.exactTone,
      rime: entry.last.rime,
    });
  }

  matches.sort((a, b) => b.score - a.score || a.word.length - b.word.length);
  return { target: targetInfos, matches: matches.slice(0, limit) };
}

/**
 * Trích kho âm tiết đơn khớp vần cho Tiếng 1 và Tiếng 2 từ từ điển 39K (< 0.3ms)
 * để AI ghép thành cụm vần đôi có nghĩa & hợp vibe (vd: đêm dài -> quên hoài, thiên tài, bên ngài, trên đài).
 */
export function getSyllableHintsForAi(
  query: string,
  index: RhymeIndex | null,
): { s1: string[]; s2: string[]; tonePattern: string } | undefined {
  if (!index) return undefined;
  const qWords = tokenizeWords(query);
  if (qWords.length < 2) return undefined;

  const t1 = extractVietnameseRime(qWords[qWords.length - 2]);
  const t2 = extractVietnameseRime(qWords[qWords.length - 1]);
  if (!t1.baseRime || !t2.baseRime) return undefined;

  const pickSingles = (target: RimeInfo, allowSlant: boolean, maxCount: number): string[] => {
    const baseList = index.singlesByBaseRime.get(target.baseRime) ?? [];
    const slantList = allowSlant ? index.singlesBySlant.get(target.slantKey) ?? [] : [];
    const seen = new Set<string>();
    const scored: Array<{ word: string; pts: number }> = [];

    for (const entry of [...baseList, ...slantList]) {
      if (seen.has(entry.lower) || entry.last.isEnglish) continue;
      if (entry.word.length > 7) continue;
      seen.add(entry.lower);
      const p = scoreSyllablePair(target, entry.last);
      if (!p.matched) continue;
      if (!allowSlant && !p.exactRime) continue;
      // Ưu tiên cực mạnh cùng dấu thanh (ngang-ngang, huyền-huyền)
      const pts = p.points + (p.exactTone ? 30 : p.sameToneGroup ? 10 : -20);
      scored.push({ word: entry.word, pts });
    }
    scored.sort((a, b) => b.pts - a.pts || a.word.length - b.word.length);
    return scored.slice(0, maxCount).map((x) => x.word);
  };

  const s1 = pickSingles(t1, true, 36);
  const s2 = pickSingles(t2, false, 36);
  if (s1.length === 0 || s2.length === 0) return undefined;

  const tonePattern = `tiếng 1 thanh ${EXACT_TONE_LABELS[t1.exactTone]} (${TONE_LABELS[t1.toneGroup]}), tiếng 2 thanh ${EXACT_TONE_LABELS[t2.exactTone]} (${TONE_LABELS[t2.toneGroup]})`;
  return { s1, s2, tonePattern };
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

/**
 * Phân tích và tô màu các nhóm vần lặp lại trong một block lời rap.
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

  for (const parsed of rawLinesParsed) {
    parsed.parts.forEach((part, idx) => {
      const cleaned = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!cleaned) return;
      const info = extractVietnameseRime(cleaned);
      if (!info.baseRime) return;
      const isEnd = idx === parsed.lastWordIdx || idx === parsed.secondLastWordIdx;
      const key = `${info.baseRime}|${info.toneGroup}`;
      const prev = keyCounts.get(key) ?? { count: 0, endCount: 0, rimeLabel: info.baseRime };
      prev.count += 1;
      if (isEnd) prev.endCount += 1;
      keyCounts.set(key, prev);
    });
  }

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
      const key = `${info.baseRime}|${info.toneGroup}`;
      const groupId = keyToGroup.has(key) ? keyToGroup.get(key)! : null;
      return { text: part, isWord: true, groupId, rime: info.baseRime };
    }),
  );

  return { lineTokens, groupCount: legend.length, legend };
}
