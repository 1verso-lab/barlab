import type { BeatSection, LyricBlock, LyricLine } from '../types';

export interface TapGridResult {
  bpm: number;
  firstBeatSec: number;
  tapCount: number;
}

/**
 * Tính BPM thật và mốc Phách 1 (firstBeatSec) từ các lần người dùng tự gõ nhịp theo beat.
 * Chỉ giữ chuỗi tap gần nhất (ngắt > 2.5s coi như gõ lại từ đầu, tối đa 8 tap cuối).
 */
export function computeTapGrid(tapTimesSec: number[], beatsPerBar: 3 | 4 = 4): TapGridResult | null {
  if (tapTimesSec.length < 2) return null;

  // Lấy chuỗi liên tục cuối cùng (khoảng cách <= 2.5s)
  let startIdx = 0;
  for (let i = 1; i < tapTimesSec.length; i++) {
    if (tapTimesSec[i] - tapTimesSec[i - 1] > 2.5 || tapTimesSec[i] <= tapTimesSec[i - 1]) {
      startIdx = i;
    }
  }
  const recent = tapTimesSec.slice(startIdx).slice(-8);
  if (recent.length < 2) return null;

  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    const dt = recent[i] - recent[i - 1];
    if (dt >= 0.22 && dt <= 1.8) intervals.push(dt);
  }
  if (intervals.length === 0) return null;

  // Dùng median để chống 1 nhịp gõ hơi sớm/trễ làm lệch BPM
  const sorted = [...intervals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const representativeDt =
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

  const bpm = Math.max(40, Math.min(220, Math.round(60 / representativeDt)));
  const barSec = (60 / bpm) * beatsPerBar;
  const rawPhase = ((recent[0] % barSec) + barSec) % barSec;
  const firstBeatSec = Math.round(rawPhase * 1000) / 1000;

  return {
    bpm,
    firstBeatSec,
    tapCount: recent.length,
  };
}

export interface GridBlocksOptions {
  bpm: number;
  beatsPerBar?: 3 | 4;
  firstBeatSec?: number;
  barsPerLine?: 1 | 2;
  existingBlocks?: LyricBlock[];
  makeLineFn: (text?: string) => LyricLine;
  uidFn: (prefix?: string) => string;
}

/**
 * Chia câu bám chặt theo lưới phách (BPM, nhịp 3/4 hay 4/4, mốc B1) và mật độ bar/câu (1B hoặc 2B).
 * Giữ lại toàn bộ lời đã viết ở block cũ tương ứng để việc chia lại câu không bao giờ làm mất chữ.
 */
export function buildGridBlocksFromSections(
  sections: BeatSection[],
  opts: GridBlocksOptions,
): LyricBlock[] {
  const safeBpm = Math.max(40, opts.bpm || 92);
  const beatsPerBar: 3 | 4 = opts.beatsPerBar === 3 ? 3 : 4;
  const firstBeatSec = Math.max(0, opts.firstBeatSec ?? 0);
  const barsPerLine: 1 | 2 = opts.barsPerLine === 2 ? 2 : 1;
  const barSec = (60 / safeBpm) * beatsPerBar;
  const lineStepSec = barSec * barsPerLine;
  const existing = opts.existingBlocks ?? [];

  const usedExisting = new Set<number>();

  const findMatchingExistingBlock = (sec: BeatSection, secIdx: number): LyricBlock | undefined => {
    const normLabel = sec.label.trim().toLowerCase();
    const byLabelIdx = existing.findIndex(
      (b, idx) => !usedExisting.has(idx) && b.label.trim().toLowerCase() === normLabel,
    );
    if (byLabelIdx >= 0) {
      usedExisting.add(byLabelIdx);
      return existing[byLabelIdx];
    }
    if (secIdx < existing.length && !usedExisting.has(secIdx)) {
      usedExisting.add(secIdx);
      return existing[secIdx];
    }
    return undefined;
  };

  return sections.map((sec, secIdx) => {
    // Căn câu đầu tiên vào vạch bar >= sec.startSec - 0.15s
    const k = Math.max(0, Math.ceil((sec.startSec - 0.15 - firstBeatSec) / barSec));
    const alignedStart = Math.max(0, firstBeatSec + k * barSec);
    const firstCue = alignedStart < sec.endSec - 0.2 ? alignedStart : sec.startSec;

    const cueTimes: number[] = [];
    for (let t = firstCue; t < sec.endSec - 0.2 && cueTimes.length < 32; t += lineStepSec) {
      cueTimes.push(Math.round(t * 100) / 100);
    }
    if (cueTimes.length === 0) {
      cueTimes.push(Math.round(Math.max(0, sec.startSec) * 100) / 100);
    }

    const prevBlock = findMatchingExistingBlock(sec, secIdx);
    const prevLines = prevBlock?.lines ?? [];
    // Nếu block cũ có nhiều câu chứa lời hơn số mốc lưới mới, giữ lại để không mất chữ
    const totalCount = Math.max(cueTimes.length, prevLines.filter((l) => l.takes.some((tk) => tk.text.trim())).length);

    const lines: LyricLine[] = Array.from({ length: totalCount }, (_, idx) => {
      const cueSec = idx < cueTimes.length ? cueTimes[idx] : undefined;
      const prevLine = prevLines[idx];
      if (prevLine) {
        return {
          ...prevLine,
          cueSec: cueSec ?? prevLine.cueSec,
        };
      }
      return {
        ...opts.makeLineFn(''),
        cueSec,
      };
    });

    return {
      id: prevBlock?.id ?? opts.uidFn('blk'),
      type: sec.type,
      label: sec.label,
      startSec: Math.round(sec.startSec * 100) / 100,
      endSec: Math.round(sec.endSec * 100) / 100,
      assignee: prevBlock?.assignee,
      lines,
    };
  });
}
