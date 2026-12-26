import type { BeatSection, LyricBlock, LyricLine } from '../types';

export interface TapGridResult {
  bpm: number;
  firstBeatSec: number;
  tapCount: number;
}

export interface GridLockResult {
  bpm: number;
  firstBeatSec: number;
  confidence: number;
}

export interface RefineGridOptions {
  hintBpm?: number;
  beatsPerBar?: 3 | 4;
  searchRadiusBpm?: number;
  minBpm?: number;
  maxBpm?: number;
  /** Biên độ gốc (nếu có) để chấm điểm thưởng hố lặng → cú bật (valley-to-attack) cho Phách 1 */
  envelope?: ArrayLike<number>;
}

/**
 * Chuyển biên độ (RMS audio hoặc đỉnh waveform 2.400 điểm) thành chuỗi onset sắc nét:
 * nén log + lọc sườn lên (positive attack flux) + trừ trung bình cục bộ để làm nổi cú bật.
 */
export function computeEnvelopeOnsets(envelope: ArrayLike<number>): Float32Array {
  const n = envelope.length;
  const onset = new Float32Array(n);
  if (n < 4) return onset;

  const logEnv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Number(envelope[i]) || 0);
    logEnv[i] = Math.log1p(12 * v);
  }

  const raw = new Float32Array(n);
  for (let i = 2; i < n; i++) {
    const prevMin = Math.min(logEnv[i - 1], logEnv[i - 2]);
    const diff = logEnv[i] - prevMin;
    raw[i] = diff > 0 ? diff : 0;
  }

  const halfWin = 10;
  let maxVal = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.max(0, i - halfWin);
    const e = Math.min(n, i + halfWin + 1);
    let sum = 0;
    for (let k = s; k < e; k++) sum += raw[k];
    const localAvg = sum / (e - s);
    const v = raw[i] - localAvg * 0.55;
    if (v > 0) {
      onset[i] = v;
      if (v > maxVal) maxVal = v;
    }
  }

  if (maxVal > 1e-6) {
    for (let i = 0; i < n; i++) onset[i] /= maxVal;
  }
  return onset;
}

/**
 * Lấy giá trị onset có nội suy mượt + nhân Gaussian hẹp quanh thời điểm tSec
 * để lưới BPM lệch dù chỉ 0.2 BPM cũng tụt điểm rõ rệt ở cuối bài.
 */
function sampleOnsetAt(onset: Float32Array, hopSec: number, tSec: number, sigmaSec: number): number {
  const centerF = tSec / hopSec;
  const radius = Math.max(1, Math.ceil((sigmaSec * 2.2) / hopSec));
  const startF = Math.max(0, Math.floor(centerF - radius));
  const endF = Math.min(onset.length - 1, Math.ceil(centerF + radius));
  const inv2Sig2 = 1 / (2 * sigmaSec * sigmaSec);

  let best = 0;
  for (let f = startF; f <= endF; f++) {
    const dt = f * hopSec - tSec;
    const w = Math.exp(-dt * dt * inv2Sig2);
    const val = onset[f] * w;
    if (val > best) best = val;
  }
  return best;
}

/**
 * Tìm BPM chính xác tới 0.1 BPM và khóa Phách 1 (Downbeat B1) cho cả ô nhịp 4/4 hoặc 3/4.
 * Có cơ chế tự chọn từ tương quan hài bậc 2/4 khi không có hintBpm, rồi quét comb mịn 0.1 BPM.
 */
export function refineBpmAndDownbeat(
  onset: Float32Array,
  hopSec: number,
  opts: RefineGridOptions = {},
): GridLockResult {
  const beatsPerBar: 3 | 4 = opts.beatsPerBar === 3 ? 3 : 4;
  const minBpm = opts.minBpm ?? 55;
  const maxBpm = opts.maxBpm ?? 180;
  const fallbackBpm = Math.max(minBpm, Math.min(maxBpm, opts.hintBpm ?? 92));

  if (onset.length < 40 || hopSec <= 0) {
    return { bpm: Math.round(fallbackBpm * 10) / 10, firstBeatSec: 0, confidence: 0 };
  }

  const maxTimeSec = Math.min(onset.length * hopSec, 180);
  const maxFrames = Math.min(onset.length, Math.floor(maxTimeSec / hopSec));
  const sigmaSec = Math.max(0.024, Math.min(0.055, hopSec * 1.15));

  // Bước 1: chọn các ứng viên BPM thô
  const candidates: number[] = [];
  if (opts.hintBpm && opts.hintBpm >= 40 && opts.hintBpm <= 220) {
    candidates.push(opts.hintBpm);
  } else {
    const minLag = Math.max(2, Math.floor(60 / (maxBpm * hopSec)));
    const maxLag = Math.min(Math.floor(maxFrames / 4), Math.ceil(60 / (minBpm * hopSec)));
    const scores: Array<{ bpm: number; score: number }> = [];

    for (let lag = minLag; lag <= maxLag; lag++) {
      let r1 = 0;
      let r2 = 0;
      let r4 = 0;
      const limit1 = maxFrames - lag;
      const limit2 = maxFrames - lag * 2;
      const limit4 = maxFrames - lag * 4;
      for (let i = 0; i < limit1; i++) {
        const a = onset[i];
        if (a <= 0.01) continue;
        r1 += a * onset[i + lag];
        if (i < limit2) r2 += a * onset[i + lag * 2];
        if (i < limit4) r4 += a * onset[i + lag * 4];
      }
      const candBpm = 60 / (lag * hopSec);
      // Harmonic reinforcement: cực mạnh với beat lặp đều 1 bar / 2 bar
      const reinforced = r1 + 0.55 * r2 + 0.35 * r4;
      const dist = (candBpm - 98) / 52;
      const prior = 0.84 + 0.16 * Math.exp(-0.5 * dist * dist);
      scores.push({ bpm: candBpm, score: reinforced * prior });
    }

    scores.sort((a, b) => b.score - a.score);
    for (const s of scores) {
      if (candidates.every((c) => Math.abs(c - s.bpm) > 4.5)) {
        candidates.push(s.bpm);
        if (candidates.length >= 3) break;
      }
    }
    if (candidates.length === 0) candidates.push(fallbackBpm);
  }

  // Bước 2: quét mịn từng 0.1 BPM trên toàn bộ đoạn audio để triệt tiêu trôi nhịp
  const radius = opts.searchRadiusBpm ?? (opts.hintBpm ? 4.0 : 2.5);
  let bestBpm = Math.round(candidates[0] * 10) / 10;
  let bestCombScore = -1;
  let avgCombScore = 0;
  let combTrials = 0;

  // Quét nhanh theo beat-phase (18 bước) trước để tìm BPM chính xác
  for (const cand of candidates) {
    const startBpm = Math.max(40, Math.floor((cand - radius) * 10) / 10);
    const endBpm = Math.min(220, Math.ceil((cand + radius) * 10) / 10);
    for (let b = startBpm; b <= endBpm + 0.001; b += 0.1) {
      const bpmTry = Math.round(b * 10) / 10;
      const beatSec = 60 / bpmTry;
      const phases = 18;
      let maxPhaseScore = 0;

      for (let p = 0; p < phases; p++) {
        const phase = (p / phases) * beatSec;
        let sum = 0;
        let ticks = 0;
        for (let t = phase; t < maxTimeSec; t += beatSec) {
          sum += sampleOnsetAt(onset, hopSec, t, sigmaSec);
          ticks++;
        }
        const avg = ticks > 0 ? sum / ticks : 0;
        if (avg > maxPhaseScore) maxPhaseScore = avg;
      }

      avgCombScore += maxPhaseScore;
      combTrials++;
      if (maxPhaseScore > bestCombScore) {
        bestCombScore = maxPhaseScore;
        bestBpm = bpmTry;
      }
    }
  }

  // Bước 3: Khóa Phách 1 (Downbeat B1) trên cả ô nhịp [0, barSec) với 96 bước
  // Ưu tiên cú bật mạnh trên B1 + hố lặng ngay trước B1 (valley-to-attack)
  const barSec = (60 / bestBpm) * beatsPerBar;
  const beatSec = 60 / bestBpm;
  const env = opts.envelope;
  const barPhases = 96;

  let bestDownbeat = 0;
  let bestBarScore = -1;

  for (let p = 0; p < barPhases; p++) {
    const phase = (p / barPhases) * barSec;
    let score = 0;
    let barIdx = 0;
    let evenSum = 0;
    let oddSum = 0;

    for (let tBar = phase; tBar < maxTimeSec; tBar += barSec) {
      const b1Onset = sampleOnsetAt(onset, hopSec, tBar, sigmaSec);
      let b1Score = b1Onset * 2.2;

      // Thưởng thêm nếu trước B1 là hố lặng rõ và đúng ngay B1 bật lên (giống rõ trên waveform)
      if (env && tBar > hopSec * 2) {
        const curF = Math.min(env.length - 1, Math.round(tBar / hopSec));
        const preStart = Math.max(0, curF - Math.max(2, Math.round(0.22 / hopSec)));
        const preEnd = Math.max(preStart + 1, curF - 1);
        let preSum = 0;
        for (let k = preStart; k < preEnd; k++) preSum += Number(env[k]) || 0;
        const preAvg = preSum / (preEnd - preStart);
        const curVal = Math.max(
          Number(env[curF]) || 0,
          curF + 1 < env.length ? Number(env[curF + 1]) || 0 : 0,
        );
        const jump = curVal - preAvg;
        if (jump > 0) b1Score += jump * 1.4;
      }

      score += b1Score;
      if (barIdx % 2 === 0) evenSum += b1Score;
      else oddSum += b1Score;

      for (let b = 1; b < beatsPerBar; b++) {
        const bt = tBar + b * beatSec;
        if (bt >= maxTimeSec) break;
        const weight = beatsPerBar === 4 ? (b === 1 || b === 3 ? 1.1 : 0.9) : 1.0;
        score += sampleOnsetAt(onset, hopSec, bt, sigmaSec) * weight;
      }
      barIdx++;
    }

    // Tie-breaker cực nhẹ ưu tiên đặt B1 đúng đầu câu nhạc 2-bar
    if (evenSum > oddSum * 1.02) {
      score *= 1.015;
    }

    if (score > bestBarScore) {
      bestBarScore = score;
      bestDownbeat = phase;
    }
  }

  const meanComb = combTrials > 0 ? avgCombScore / combTrials : 0;
  const confidence =
    meanComb > 1e-6 ? Math.min(1, Math.max(0, (bestCombScore - meanComb) / (meanComb * 1.5))) : 0;

  return {
    bpm: Math.round(bestBpm * 10) / 10,
    firstBeatSec: Math.round(bestDownbeat * 1000) / 1000,
    confidence: Math.round(confidence * 100) / 100,
  };
}

/**
 * Khóa lưới nhịp trực tiếp từ mảng 2.400 đỉnh Hi-Res Waveform đang có sẵn trong RAM (< 15ms).
 */
export function autoAlignGridFromPeaks(
  peaks: number[],
  durationSec: number,
  hintBpm: number,
  beatsPerBar: 3 | 4 = 4,
): GridLockResult | null {
  if (peaks.length < 40 || durationSec <= 1) return null;
  const hopSec = durationSec / peaks.length;
  const onset = computeEnvelopeOnsets(peaks);
  return refineBpmAndDownbeat(onset, hopSec, {
    hintBpm,
    beatsPerBar,
    searchRadiusBpm: 6.5,
    envelope: peaks,
  });
}

/**
 * Tính BPM chính xác tới 0.1 BPM và mốc Phách 1 (firstBeatSec) từ các lần người dùng tự gõ nhịp
 * bằng hồi quy tuyến tính bình phương tối thiểu (OLS: t_i = t0 + i * beatSec).
 */
export function computeTapGrid(tapTimesSec: number[], beatsPerBar: 3 | 4 = 4): TapGridResult | null {
  if (tapTimesSec.length < 2) return null;

  let startIdx = 0;
  for (let i = 1; i < tapTimesSec.length; i++) {
    if (tapTimesSec[i] - tapTimesSec[i - 1] > 2.5 || tapTimesSec[i] <= tapTimesSec[i - 1]) {
      startIdx = i;
    }
  }
  const recent = tapTimesSec.slice(startIdx).slice(-8);
  const n = recent.length;
  if (n < 2) return null;

  // OLS linear regression: t_i = intercept + slope * i
  const meanX = (n - 1) / 2;
  let sumY = 0;
  for (let i = 0; i < n; i++) sumY += recent[i];
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (recent[i] - meanY);
    den += dx * dx;
  }
  if (den <= 0 || num <= 0) return null;

  const slope = num / den;
  if (slope < 0.22 || slope > 1.8) return null;

  const intercept = meanY - slope * meanX;
  const bpm = Math.max(40, Math.min(220, Math.round((60 / slope) * 10) / 10));
  const barSec = (60 / bpm) * beatsPerBar;
  const rawPhase = ((intercept % barSec) + barSec) % barSec;
  const firstBeatSec = Math.round(rawPhase * 1000) / 1000;

  return {
    bpm,
    firstBeatSec,
    tapCount: n,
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
    let firstCue = sec.startSec;
    if (sec.startSec < firstBeatSec) {
      firstCue = firstBeatSec < sec.endSec - 0.2 ? firstBeatSec : sec.startSec;
    } else {
      const kBar = Math.max(0, Math.round((sec.startSec - firstBeatSec) / barSec));
      const nearestBar = firstBeatSec + kBar * barSec;
      const barSnapTol = Math.min(0.4, barSec * 0.22);
      if (
        Math.abs(nearestBar - sec.startSec) <= barSnapTol &&
        nearestBar >= Math.max(0, sec.startSec - 0.35) &&
        nearestBar < sec.endSec - 0.2
      ) {
        firstCue = nearestBar;
      } else {
        const beatSec = 60 / safeBpm;
        const kBeat = Math.max(0, Math.round((sec.startSec - firstBeatSec) / beatSec));
        const nearestBeat = firstBeatSec + kBeat * beatSec;
        if (
          Math.abs(nearestBeat - sec.startSec) <= 0.18 &&
          nearestBeat >= Math.max(0, sec.startSec - 0.18) &&
          nearestBeat < sec.endSec - 0.2
        ) {
          firstCue = nearestBeat;
        }
      }
    }

    const cueTimes: number[] = [];
    for (let t = firstCue; t < sec.endSec - 0.2 && cueTimes.length < 32; t += lineStepSec) {
      cueTimes.push(Math.round(t * 100) / 100);
    }
    if (cueTimes.length === 0) {
      cueTimes.push(Math.round(Math.max(0, sec.startSec) * 100) / 100);
    }

    const prevBlock = findMatchingExistingBlock(sec, secIdx);
    const prevLines = prevBlock?.lines ?? [];
    const totalCount = Math.max(
      cueTimes.length,
      prevLines.filter((l) => l.takes.some((tk) => tk.text.trim())).length,
    );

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
