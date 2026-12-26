import { extractVietnameseRime, type RimeInfo } from './rhymeEngine';

export interface HighlightToken {
  text: string;
  isWord: boolean;
  groupId: number | null;
  rime?: string;
  colorIdx?: number;
}

export interface RhymeLegendItem {
  groupId: number;
  rime: string;
  count: number;
  colorIdx: number;
  isDouble?: boolean;
}

export const RHYME_PALETTE = [
  { name: 'amber', color: '#e09f3e', bg: 'rgba(224, 159, 62, 0.22)', border: 'rgba(224, 159, 62, 0.58)' },
  { name: 'terracotta', color: '#e07a5f', bg: 'rgba(209, 96, 61, 0.22)', border: 'rgba(209, 96, 61, 0.58)' },
  { name: 'sage', color: '#81b29a', bg: 'rgba(108, 154, 139, 0.22)', border: 'rgba(108, 154, 139, 0.58)' },
  { name: 'blue', color: '#84a9c9', bg: 'rgba(108, 142, 173, 0.22)', border: 'rgba(108, 142, 173, 0.58)' },
  { name: 'plum', color: '#b794c4', bg: 'rgba(155, 114, 170, 0.22)', border: 'rgba(155, 114, 170, 0.58)' },
  { name: 'ochre', color: '#d4c36a', bg: 'rgba(201, 180, 88, 0.20)', border: 'rgba(201, 180, 88, 0.54)' },
  { name: 'coral', color: '#e2908c', bg: 'rgba(226, 144, 140, 0.20)', border: 'rgba(226, 144, 140, 0.54)' },
  { name: 'teal', color: '#6fb3b8', bg: 'rgba(111, 179, 184, 0.20)', border: 'rgba(111, 179, 184, 0.54)' },
  { name: 'olive', color: '#a8b878', bg: 'rgba(168, 184, 120, 0.20)', border: 'rgba(168, 184, 120, 0.54)' },
  { name: 'lavender', color: '#a89bd4', bg: 'rgba(168, 155, 212, 0.20)', border: 'rgba(168, 155, 212, 0.54)' },
] as const;

// Hư từ / từ đệm phổ biến tiếng Việt — loại trừ khi xét vần nội bộ giữa câu
// (vẫn cho phép bắt vần nếu nằm ở cuối câu).
const INTERNAL_STOPWORDS = new Set([
  'là', 'của', 'và', 'có', 'không', 'trong', 'ngoài', 'một', 'những', 'các',
  'được', 'đang', 'sẽ', 'đã', 'rồi', 'còn', 'cũng', 'vẫn', 'như', 'với',
  'cho', 'từ', 'đến', 'tới', 'về', 'khi', 'mà', 'nếu', 'thì', 'này', 'kia',
  'đó', 'đây', 'nó', 'ta', 'tôi', 'tao', 'mày', 'em', 'anh', 'họ', 'mình',
  'chỉ', 'rất', 'quá', 'lại', 'ra', 'vào', 'lên', 'xuống', 'đi', 'làm', 'ở',
  'vì', 'nên', 'nhưng', 'hay', 'hoặc', 'bởi', 'theo', 'trên', 'dưới', 'sau',
  'trước', 'giữa', 'tại', 'chưa', 'chẳng', 'đừng', 'hãy', 'cứ', 'thôi', 'nữa',
  'cả', 'mọi', 'từng', 'đều', 'bị', 'phải', 'thật', 'sao', 'đâu', 'nào',
]);

interface WordOccurrence {
  lineIdx: number;
  tokenIdx: number;
  wordLower: string;
  info: RimeInfo;
  isEnd: boolean;
  isPenultimate: boolean;
  isStopword: boolean;
}

interface RhymeCluster {
  rimeLabel: string;
  occs: WordOccurrence[];
  firstLineIdx: number;
  lastLineIdx: number;
  isDouble?: boolean;
}

const END_RHYME_GAP = 4;
const INTERNAL_RHYME_GAP = 2;
const END_TO_INTERNAL_WINDOW = 3;
const COLOR_CONFLICT_WINDOW = 5;

function splitWordToken(part: string): [string, string, string] | null {
  const m = part.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}].*?[\p{L}\p{N}]|[\p{L}\p{N}])([^\p{L}\p{N}]*)$/u);
  if (!m) return null;
  return [m[1], m[2], m[3]];
}

function splitIntoClusters(occs: WordOccurrence[], maxGap: number): WordOccurrence[][] {
  if (occs.length === 0) return [];
  const sorted = [...occs].sort((a, b) => a.lineIdx - b.lineIdx || a.tokenIdx - b.tokenIdx);
  const clusters: WordOccurrence[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (cur.lineIdx - prev.lineIdx > maxGap) {
      clusters.push([cur]);
    } else {
      clusters[clusters.length - 1].push(cur);
    }
  }
  return clusters;
}

function maxLineGap(occs: WordOccurrence[]): number {
  let maxGap = 0;
  for (let i = 1; i < occs.length; i++) {
    const gap = occs[i].lineIdx - occs[i - 1].lineIdx;
    if (gap > maxGap) maxGap = gap;
  }
  return maxGap;
}

/**
 * Phân tích và tô màu các nhóm vần lặp lại trong một block lời rap:
 * - Giữ nguyên từng ký tự gốc (tokens.map(t => t.text).join('') === line)
 * - Lọc hư từ giữa câu và áp dụng cửa sổ khoảng cách để giảm nhiễu
 * - Tự phát hiện và làm nổi thêm âm thứ 2 từ cuối cho cặp vần đôi (vd: đêm dài / quên hoài)
 * - Xoay vòng 10 màu ấm để không bị cạn màu ở verse dài 32 câu
 */
export function analyzeSongRhymes(lines: string[]): {
  lineTokens: HighlightToken[][];
  groupCount: number;
  legend: RhymeLegendItem[];
} {
  const lineTokens: HighlightToken[][] = [];
  const allOccs: WordOccurrence[] = [];
  const linePenult = new Map<number, WordOccurrence>();

  lines.forEach((line, lineIdx) => {
    const parts = line.split(/(\s+)/);
    const tokens: HighlightToken[] = [];
    const lineWords: WordOccurrence[] = [];

    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        tokens.push({ text: part, isWord: false, groupId: null });
        continue;
      }
      const split = splitWordToken(part);
      if (!split) {
        tokens.push({ text: part, isWord: false, groupId: null });
        continue;
      }
      const [lead, core, trail] = split;
      if (lead) tokens.push({ text: lead, isWord: false, groupId: null });

      const info = extractVietnameseRime(core);
      const tokenIdx = tokens.length;
      tokens.push({ text: core, isWord: true, groupId: null, rime: info.baseRime || undefined });

      if (info.baseRime) {
        const wordLower = core.normalize('NFC').toLowerCase();
        lineWords.push({
          lineIdx,
          tokenIdx,
          wordLower,
          info,
          isEnd: false,
          isPenultimate: false,
          isStopword: INTERNAL_STOPWORDS.has(wordLower),
        });
      }
      if (trail) tokens.push({ text: trail, isWord: false, groupId: null });
    }

    if (lineWords.length > 0) {
      lineWords[lineWords.length - 1].isEnd = true;
    }
    if (lineWords.length > 1) {
      const penult = lineWords[lineWords.length - 2];
      penult.isEnd = true;
      penult.isPenultimate = true;
      linePenult.set(lineIdx, penult);
    }

    lineTokens.push(tokens);
    allOccs.push(...lineWords);
  });

  // Gom nhóm theo baseRime|toneGroup
  const byKey = new Map<string, WordOccurrence[]>();
  for (const occ of allOccs) {
    const key = `${occ.info.baseRime}|${occ.info.toneGroup}`;
    const list = byKey.get(key);
    if (list) list.push(occ);
    else byKey.set(key, [occ]);
  }

  const keptClusters: RhymeCluster[] = [];
  const usedPositions = new Set<string>();
  const markUsed = (occ: WordOccurrence) => usedPositions.add(`${occ.lineIdx}:${occ.tokenIdx}`);
  const isUsed = (occ: WordOccurrence) => usedPositions.has(`${occ.lineIdx}:${occ.tokenIdx}`);

  for (const occs of byKey.values()) {
    for (const rawCluster of splitIntoClusters(occs, END_RHYME_GAP)) {
      const endOccs = rawCluster.filter((o) => o.isEnd);
      const hasEnd = endOccs.length >= 1;

      let filtered: WordOccurrence[];
      if (hasEnd) {
        // Giữ vần cuối + vần nội bộ (không phải hư từ) nằm gần một từ cuối câu trong cửa sổ ±3 dòng
        filtered = rawCluster.filter((o) => {
          if (o.isEnd) return true;
          if (o.isStopword) return false;
          return endOccs.some((e) => Math.abs(e.lineIdx - o.lineIdx) <= END_TO_INTERNAL_WINDOW);
        });
      } else {
        // Thuần vần nội bộ: bỏ hư từ, tách cụm sát hơn (≤ 2 dòng)
        const internalOnly = rawCluster.filter((o) => !o.isStopword && o.info.baseRime.length >= 2);
        const tightClusters = splitIntoClusters(internalOnly, INTERNAL_RHYME_GAP);
        for (const tc of tightClusters) {
          const distinct = new Set(tc.map((o) => o.wordLower));
          if (tc.length >= 2 && distinct.size >= 2 && maxLineGap(tc) <= INTERNAL_RHYME_GAP) {
            keptClusters.push({
              rimeLabel: tc[0].info.baseRime,
              occs: tc,
              firstLineIdx: tc[0].lineIdx,
              lastLineIdx: tc[tc.length - 1].lineIdx,
            });
            tc.forEach(markUsed);
          }
        }
        continue;
      }

      if (filtered.length < 2) continue;
      const distinctWords = new Set(filtered.map((o) => o.wordLower));
      const endCount = filtered.filter((o) => o.isEnd).length;
      if (distinctWords.size < 2 && endCount < 2) continue;

      keptClusters.push({
        rimeLabel: filtered[0].info.baseRime,
        occs: filtered,
        firstLineIdx: filtered[0].lineIdx,
        lastLineIdx: filtered[filtered.length - 1].lineIdx,
      });
      filtered.forEach(markUsed);
    }
  }

  // Boost vần đôi: với mỗi cụm vần cuối có >= 2 dòng, soi âm áp chót (penultimate)
  const doubleClusters: RhymeCluster[] = [];
  for (const cluster of keptClusters) {
    const endLineSet = new Set(cluster.occs.filter((o) => o.isEnd && !o.isPenultimate).map((o) => o.lineIdx));
    if (endLineSet.size < 2) continue;

    const penultBySlant = new Map<string, WordOccurrence[]>();
    for (const lineIdx of endLineSet) {
      const pen = linePenult.get(lineIdx);
      if (!pen || isUsed(pen) || !pen.info.slantKey || pen.info.slantKey === '-') continue;
      const key = `${pen.info.slantKey}|${pen.info.toneGroup}`;
      const list = penultBySlant.get(key);
      if (list) list.push(pen);
      else penultBySlant.set(key, [pen]);
    }

    for (const penOccs of penultBySlant.values()) {
      const distinct = new Set(penOccs.map((o) => o.wordLower));
      if (penOccs.length >= 2 && distinct.size >= 2) {
        const sorted = [...penOccs].sort((a, b) => a.lineIdx - b.lineIdx);
        doubleClusters.push({
          rimeLabel: sorted[0].info.baseRime,
          occs: sorted,
          firstLineIdx: sorted[0].lineIdx,
          lastLineIdx: sorted[sorted.length - 1].lineIdx,
          isDouble: true,
        });
        sorted.forEach(markUsed);
      }
    }
  }

  const allClusters = [...keptClusters, ...doubleClusters].sort(
    (a, b) => a.firstLineIdx - b.firstLineIdx || b.occs.length - a.occs.length,
  );

  // Gán groupId tuần tự & colorIdx xoay vòng tránh trùng màu với cụm chồng lấp trong ±5 dòng
  const assigned: Array<{ first: number; last: number; colorIdx: number }> = [];
  const legend: RhymeLegendItem[] = [];

  allClusters.forEach((cluster, groupId) => {
    const usedColors = new Set<number>();
    for (const prev of assigned) {
      if (prev.last + COLOR_CONFLICT_WINDOW >= cluster.firstLineIdx && prev.first - COLOR_CONFLICT_WINDOW <= cluster.lastLineIdx) {
        usedColors.add(prev.colorIdx);
      }
    }
    let colorIdx = groupId % RHYME_PALETTE.length;
    for (let c = 0; c < RHYME_PALETTE.length; c++) {
      if (!usedColors.has(c)) {
        colorIdx = c;
        break;
      }
    }
    assigned.push({ first: cluster.firstLineIdx, last: cluster.lastLineIdx, colorIdx });
    legend.push({
      groupId,
      rime: cluster.rimeLabel,
      count: cluster.occs.length,
      colorIdx,
      isDouble: cluster.isDouble,
    });

    for (const occ of cluster.occs) {
      const tok = lineTokens[occ.lineIdx]?.[occ.tokenIdx];
      if (tok) {
        tok.groupId = groupId;
        tok.colorIdx = colorIdx;
        tok.rime = cluster.rimeLabel;
      }
    }
  });

  return { lineTokens, groupCount: legend.length, legend };
}
