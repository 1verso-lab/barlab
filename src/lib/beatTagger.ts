const TAG_RULES: Array<[RegExp, string]> = [
  [/boom\s*bap|boombap|90s|old\s*school|oldschool|griselda|joey\s*bada\$\$|j\.?\s*cole|nas|mobb\s*deep|wu[\s-]*tang|biggie|tupac|2pac/i, 'boombap'],
  [/freestyle|cypher|battle|open\s*verse|spit/i, 'freestyle'],
  [/jazz|jazzy|nujabes|robert\s*glasper|lofi|lo-fi|lo\s+fi|rhodes|brass|sax/i, 'jazz'],
  [/lo[\s-]*fi|lofi|chill|study|relax|ambient/i, 'lofi'],
  [/r\s*&\s*b|rnb|frank\s*ocean|labrinth|sza|bryson|brent|daniel\s*caesar|giveon|summer\s*walker|soul/i, 'r&b'],
  [/soul|soulful|sample|vintage|vinyl|chop/i, 'soul'],
  [/trap|metro|future|lil\s*baby|travis|playboi|808/i, 'trap'],
  [/drill|uk\s*drill|ny\s*drill|pop\s*smoke|central\s*cee/i, 'drill'],
  [/melodic|emotional|pain|sad|heartbreak|juice|post\s*malone|kid\s*laroi/i, 'melodic'],
  [/sad|depress|lonely|late\s*night|midnight|rain|cry/i, 'sad'],
  [/dark|evil|hard|aggressive|menace|horror/i, 'dark'],
  [/guitar|acoustic|nylon|electric\s*guitar/i, 'guitar'],
  [/piano|keys|ballad/i, 'piano'],
  [/afro|amapiano|burna|wizkid/i, 'afrobeat'],
  [/west\s*coast|westcoast|g[\s-]*funk|dr\.?\s*dre|kendrick/i, 'westcoast'],
  [/cloud|dreamy|spacey|ethereal/i, 'cloud'],
];

export const PRESET_BEAT_TAGS = [
  'boombap',
  'freestyle',
  'jazz',
  'lofi',
  'r&b',
  'soul',
  'melodic',
  'trap',
  'drill',
  'chill',
  'dark',
  'sad',
  'piano',
  'guitar',
] as const;

export function detectTagsFromTitleAndBpm(title: string, bpm?: number): string[] {
  const tags = new Set<string>();
  const clean = title.replace(/[_.-]+/g, ' ');

  for (const [pattern, tag] of TAG_RULES) {
    if (pattern.test(clean)) {
      tags.add(tag);
    }
  }

  // Gợi ý nhẹ theo BPM nếu chưa nhận diện rõ thể loại
  if (bpm && tags.size === 0) {
    if (bpm >= 80 && bpm <= 98) {
      tags.add('boombap');
      tags.add('freestyle');
    } else if (bpm >= 134 && bpm <= 150) {
      tags.add('trap');
    } else if (bpm < 80) {
      tags.add('chill');
    }
  }

  return Array.from(tags).slice(0, 6);
}

export function isFreestyleFriendlyBeat(tags?: string[], title?: string): boolean {
  const list = (tags ?? []).map((t) => t.toLowerCase());
  if (list.includes('boombap') || list.includes('freestyle') || list.includes('lofi') || list.includes('jazz')) {
    return true;
  }
  const t = (title ?? '').toLowerCase();
  return /boom\s*bap|freestyle|cypher|jazz|lofi|lo-fi/.test(t);
}
