const VIETNAMESE_CHAR_RE =
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

const ENGLISH_VOWEL_EXCEPTIONS: Record<string, number> = {
  fire: 2,
  higher: 2,
  wire: 2,
  tired: 2,
  hour: 2,
  power: 2,
  flower: 2,
  late: 1,
  time: 1,
  rhyme: 1,
  line: 1,
  shine: 1,
  life: 1,
  love: 1,
  move: 1,
  home: 1,
  zone: 1,
  alone: 2,
  smoke: 1,
  fade: 1,
  made: 1,
  game: 1,
  name: 1,
  same: 1,
  fame: 1,
  flame: 1,
  style: 1,
  smile: 1,
  while: 1,
  vibe: 1,
  ride: 1,
  side: 1,
  wide: 1,
  white: 1,
  night: 1,
  light: 1,
  fight: 1,
  right: 1,
  bright: 1,
  sight: 1,
  scene: 1,
  space: 1,
  place: 1,
  grace: 1,
  voice: 1,
  choice: 1,
  noise: 1,
  people: 2,
  maybe: 2,
  music: 2,
  studio: 3,
  melody: 3,
  memory: 3,
  every: 2,
  forever: 3,
  tonight: 2,
  midnight: 2,
  spotlight: 2,
  replay: 2,
  okay: 2,
  away: 2,
  real: 1,
  feel: 1,
  dream: 1,
  team: 1,
  flow: 1,
  show: 1,
  glow: 1,
  slow: 1,
};

export function stripAnnotations(text: string): string {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .trim();
}

export function tokenizeWords(text: string): string[] {
  const cleaned = stripAnnotations(text);
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);
}

function countEnglishWordSyllables(word: string): number {
  const lower = word.toLowerCase();
  if (lower.length <= 3) return 1;
  if (ENGLISH_VOWEL_EXCEPTIONS[lower] !== undefined) {
    return ENGLISH_VOWEL_EXCEPTIONS[lower];
  }

  let cleaned = lower.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
  cleaned = cleaned.replace(/^y/, '');
  const matches = cleaned.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

export function countWordSyllables(word: string): number {
  const trimmed = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!trimmed) return 0;
  if (/^\d+$/.test(trimmed)) return 1;
  if (VIETNAMESE_CHAR_RE.test(trimmed)) return 1;
  // Pure ASCII word
  if (/^[a-zA-Z]+$/.test(trimmed)) {
    return countEnglishWordSyllables(trimmed);
  }
  return 1;
}

export function countLineSyllables(text: string): number {
  const words = tokenizeWords(text);
  let total = 0;
  for (const w of words) {
    total += countWordSyllables(w);
  }
  return total;
}

export function estimateBars(totalSyllables: number, bpm: number): number {
  if (totalSyllables <= 0) return 0;
  // Ở tốc độ boom-bap trung bình ~90 BPM, mỗi bar 4/4 chứa khoảng 8–12 âm tiết.
  const safeBpm = Math.max(60, Math.min(180, bpm || 92));
  const syllablesPerBar = safeBpm >= 120 ? 11 : safeBpm <= 80 ? 8.5 : 10;
  return Math.max(0.5, Math.round((totalSyllables / syllablesPerBar) * 2) / 2);
}
