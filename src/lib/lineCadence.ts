import type { LyricBlock, LyricLine } from '../types';

export interface CadencePattern {
  anchorIdx: number;
  anchorCueSec: number;
  stepSec: number;
}

const MIN_CADENCE_STEP_SEC = 0.35;
const MAX_CADENCE_STEP_SEC = 16;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function hasLineText(line: LyricLine): boolean {
  return line.takes.some((tk) => tk.text.trim().length > 0);
}

/**
 * Suy luận khoảng cách nhịp câu (stepSec) từ cặp câu liên tiếp đã gắn mốc.
 * Ưu tiên cặp đầu tiên (0, 1), nếu chưa có thì quét cặp liên tiếp đầu tiên trong block.
 */
export function detectBlockCadence(lines: LyricLine[]): CadencePattern | null {
  if (lines.length < 2) return null;
  for (let i = 0; i < lines.length - 1; i++) {
    const c0 = lines[i].cueSec;
    const c1 = lines[i + 1].cueSec;
    if (c0 == null || c1 == null) continue;
    const step = c1 - c0;
    if (step >= MIN_CADENCE_STEP_SEC && step <= MAX_CADENCE_STEP_SEC) {
      return {
        anchorIdx: i + 1,
        anchorCueSec: round2(c1),
        stepSec: round2(step),
      };
    }
  }
  return null;
}

export interface ExtrapolateBlockOptions {
  fromIndex: number;
  stepSec: number;
  makeLineFn: (text?: string) => LyricLine;
  fallbackCount?: number;
  maxLines?: number;
}

/**
 * Phóng chiếu các mốc câu còn lại trong block theo chu kỳ stepSec tính từ dòng neo.
 * Luôn giữ nguyên toàn bộ các dòng đã có chữ, không bao giờ xóa lời của người dùng.
 */
export function extrapolateBlockLines(
  block: LyricBlock,
  opts: ExtrapolateBlockOptions,
): LyricLine[] {
  const anchorLine = block.lines[opts.fromIndex];
  if (
    !anchorLine ||
    anchorLine.cueSec == null ||
    opts.stepSec < MIN_CADENCE_STEP_SEC ||
    opts.stepSec > MAX_CADENCE_STEP_SEC
  ) {
    return block.lines;
  }

  const anchorCue = anchorLine.cueSec;
  const maxLines = opts.maxLines ?? 32;
  const head = block.lines.slice(0, opts.fromIndex + 1);
  const existingTail = block.lines.slice(opts.fromIndex + 1);
  const hasBoundedEnd =
    block.endSec != null && block.endSec > anchorCue + opts.stepSec * 0.45;

  const targetCues: number[] = [];
  if (hasBoundedEnd) {
    for (let k = 1; head.length + targetCues.length < maxLines; k++) {
      const t = anchorCue + k * opts.stepSec;
      if (t >= block.endSec! - 0.15) break;
      targetCues.push(round2(t));
    }
  } else {
    const desiredTotal = Math.min(
      maxLines,
      Math.max(block.lines.length, opts.fallbackCount ?? block.lines.length),
    );
    const needed = Math.max(0, desiredTotal - head.length);
    for (let k = 1; k <= needed; k++) {
      targetCues.push(round2(anchorCue + k * opts.stepSec));
    }
  }

  let tailCount = Math.max(targetCues.length, existingTail.length);
  if (hasBoundedEnd) {
    let lastTextIdx = -1;
    for (let i = existingTail.length - 1; i >= 0; i--) {
      if (hasLineText(existingTail[i])) {
        lastTextIdx = i;
        break;
      }
    }
    tailCount = Math.max(targetCues.length, lastTextIdx + 1);
  }

  const tail: LyricLine[] = Array.from({ length: tailCount }, (_, idx) => {
    const cueSec = idx < targetCues.length ? targetCues[idx] : undefined;
    const prev = existingTail[idx];
    if (prev) {
      return {
        ...prev,
        cueSec: cueSec ?? prev.cueSec,
      };
    }
    return {
      ...opts.makeLineFn(''),
      cueSec,
    };
  });

  return [...head, ...tail];
}

/**
 * Dự đoán mốc cueSec cho dòng mới được chèn ngay sau insertAfterIdx (Enter / + Thêm câu).
 */
export function predictNextLineCue(
  lines: LyricLine[],
  insertAfterIdx: number,
  endSec?: number | null,
): number | undefined {
  if (insertAfterIdx < 0 || insertAfterIdx >= lines.length) return undefined;
  const prev = lines[insertAfterIdx];
  const next = lines[insertAfterIdx + 1];

  if (prev?.cueSec != null && next?.cueSec != null && next.cueSec > prev.cueSec + 0.1) {
    return round2((prev.cueSec + next.cueSec) / 2);
  }

  if (prev?.cueSec != null) {
    let stepSec: number | undefined;
    const beforePrev = insertAfterIdx > 0 ? lines[insertAfterIdx - 1] : undefined;
    if (beforePrev?.cueSec != null) {
      const diff = prev.cueSec - beforePrev.cueSec;
      if (diff >= MIN_CADENCE_STEP_SEC && diff <= MAX_CADENCE_STEP_SEC) {
        stepSec = diff;
      }
    }
    if (stepSec === undefined) {
      stepSec = detectBlockCadence(lines)?.stepSec;
    }
    if (stepSec !== undefined) {
      const cand = round2(prev.cueSec + stepSec);
      if (endSec == null || cand < endSec - 0.1) {
        return cand;
      }
    }
  }

  return undefined;
}
