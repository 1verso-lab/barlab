import { useEffect, useRef, useState } from 'react';
import { Activity, Loader2, Scissors } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { getBarNumberAtTime } from '../../lib/beatAnalyzer';
import type { BeatSection } from '../../types';
import { SECTION_COLORS } from '../beat/beatConstants';

interface BeatPrepWaveformProps {
  bpm: number;
  firstBeatSec: number;
  barSec: number;
  sections: BeatSection[];
  peaks: number[];
  currentTime: number;
  effectiveDuration: number;
  loopRange: { start: number; end: number } | null;
  analyzing: boolean;
  onMoveBoundary: (boundaryIdx: number, rawSec: number, disableSnap: boolean) => void;
  onSeekTo: (sec: number, play?: boolean) => void;
  onSplitAtPlayhead: () => void;
  onReanalyze: () => void;
}

export function BeatPrepWaveform({
  bpm,
  firstBeatSec,
  barSec,
  sections,
  peaks,
  currentTime,
  effectiveDuration,
  loopRange,
  analyzing,
  onMoveBoundary,
  onSeekTo,
  onSplitAtPlayhead,
  onReanalyze,
}: BeatPrepWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || effectiveDuration <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = wrap.clientWidth;
    const height = 104;
    if (width <= 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const xOf = (sec: number) => (Math.max(0, Math.min(effectiveDuration, sec)) / effectiveDuration) * width;
    const bandH = 22;
    const waveTop = bandH + 4;
    const waveBottom = height - 6;
    const mid = (waveTop + waveBottom) / 2;
    const maxHalf = (waveBottom - waveTop) / 2;

    sections.forEach((sec, idx) => {
      const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
      const sx = xOf(sec.startSec);
      const ex = xOf(sec.endSec);
      const sw = Math.max(2, ex - sx - 1);
      ctx.fillStyle = col.fill;
      ctx.fillRect(sx, 0, sw, bandH);
      ctx.fillStyle = col.stroke;
      ctx.fillRect(sx, bandH - 2, sw, 2);

      if (sw > 44) {
        const bars = Math.max(1, Math.round((sec.endSec - sec.startSec) / barSec));
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = col.text;
        ctx.fillText(`${sec.label.toUpperCase()} (${bars}B)`, sx + 6, 14, sw - 10);
      }

      if (idx < sections.length - 1) {
        const bx = Math.round(ex);
        const active = dragIdx === idx || hoverIdx === idx;
        ctx.fillStyle = active ? '#efe9dc' : 'rgba(239, 233, 220, 0.28)';
        ctx.fillRect(bx - (active ? 1.5 : 0.5), 0, active ? 3 : 1, height);
      }
    });

    let barNum = 1;
    ctx.strokeStyle = 'rgba(239, 233, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let t = firstBeatSec; t < effectiveDuration; t += barSec) {
      if ((barNum - 1) % 4 === 0) {
        const bx = Math.round(xOf(t)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(bx, waveTop);
        ctx.lineTo(bx, waveBottom);
        ctx.stroke();
        ctx.font = '400 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = 'rgba(160, 152, 138, 0.5)';
        ctx.fillText(`B${barNum}`, bx + 2, waveBottom - 2);
      }
      barNum++;
    }

    if (loopRange && loopRange.end > loopRange.start) {
      const lx = xOf(loopRange.start);
      const rx = xOf(loopRange.end);
      ctx.fillStyle = 'rgba(224, 159, 62, 0.14)';
      ctx.fillRect(lx, bandH, rx - lx, height - bandH);
    }

    const drawPeaks = peaks.length > 0 ? peaks : Array.from({ length: 180 }, () => 0.3);
    const barW = Math.max(1.5, width / drawPeaks.length - 1);
    const px = xOf(currentTime);
    drawPeaks.forEach((p, idx) => {
      const x = (idx / drawPeaks.length) * width;
      const half = Math.max(2, p * maxHalf);
      ctx.fillStyle = x <= px ? '#e09f3e' : 'rgba(239, 233, 220, 0.24)';
      ctx.fillRect(x, mid - half, barW, half * 2);
    });

    if (hoverTime != null) {
      ctx.fillStyle = 'rgba(239, 233, 220, 0.35)';
      ctx.fillRect(xOf(hoverTime), bandH, 1, height - bandH);
    }

    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(px - 1, 0, 2, height);
  }, [barSec, currentTime, dragIdx, effectiveDuration, firstBeatSec, hoverIdx, hoverTime, loopRange, peaks, sections]);

  useEffect(() => {
    if (dragIdx === null) return;
    const stop = () => setDragIdx(null);
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, [dragIdx]);

  const findBoundary = (clientX: number, rect: DOMRect): number | null => {
    if (sections.length < 2 || effectiveDuration <= 0) return null;
    const x = clientX - rect.left;
    for (let i = 0; i < sections.length - 1; i++) {
      const bx = (sections[i].endSec / effectiveDuration) * rect.width;
      if (Math.abs(x - bx) <= 8) return i;
    }
    return null;
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between font-mono text-[10px] text-[#8c8477]">
        <span>Kéo vạch trắng giữa 2 phần để chỉnh mốc (giữ Shift để thả tự do)</span>
        <div className="flex items-center gap-1.5">
          {hoverTime != null && (
            <span className="text-[#e09f3e]">
              {formatTime(hoverTime)} · B{getBarNumberAtTime(hoverTime, bpm, firstBeatSec)}
            </span>
          )}
          <button
            onClick={onSplitAtPlayhead}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 text-[#8fc2b1] hover:bg-[#6c9a8b]/22"
          >
            <Scissors className="w-3 h-3" />
            Cắt tại playhead
          </button>
          <button
            onClick={onReanalyze}
            disabled={analyzing}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3" />}
            Dò lại
          </button>
        </div>
      </div>
      <div ref={wrapRef} className="rounded-lg border border-[#332f29] bg-[#12110f] overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          onMouseDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const b = findBoundary(e.clientX, rect);
            if (b !== null) {
              e.preventDefault();
              didDragRef.current = false;
              setDragIdx(b);
            }
          }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width <= 0 || effectiveDuration <= 0) return;
            const sec = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * effectiveDuration;
            setHoverTime(sec);
            if (dragIdx !== null) {
              didDragRef.current = true;
              onMoveBoundary(dragIdx, sec, e.shiftKey);
              return;
            }
            setHoverIdx(findBoundary(e.clientX, rect));
          }}
          onMouseLeave={() => {
            setHoverTime(null);
            setHoverIdx(null);
          }}
          onClick={(e) => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width <= 0 || effectiveDuration <= 0) return;
            const sec = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * effectiveDuration;
            onSeekTo(sec, false);
          }}
          className={`block w-full ${dragIdx !== null || hoverIdx !== null ? 'cursor-ew-resize' : 'cursor-pointer'}`}
        />
      </div>
    </div>
  );
}
