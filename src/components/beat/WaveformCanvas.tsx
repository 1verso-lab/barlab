import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../../lib/audioEngine';
import { getBarNumberAtTime, snapToNearestBeat } from '../../lib/beatAnalyzer';
import type { BeatConfig, BeatSection, VoiceMemoMeta } from '../../types';
import { SECTION_COLORS, type LineCuePoint, type ZoomWindow } from './beatConstants';
import { OverviewScrollbar } from './OverviewScrollbar';

interface WaveformCanvasProps {
  beat: BeatConfig;
  bpm: number;
  beatsPerBar: 3 | 4;
  firstBeatSec: number;
  sections: BeatSection[];
  peaks: number[];
  lineCues: LineCuePoint[];
  currentTime: number;
  effectiveDuration: number;
  viewStart: number;
  viewEnd: number;
  viewSpan: number;
  isZoomed: boolean;
  showBeatGrid: boolean;
  editingSectionId: string | null;
  hoverTime: number | null;
  setHoverTime: (val: number | null) => void;
  setEditingSectionId: React.Dispatch<React.SetStateAction<string | null>>;
  setFollowPlayhead: (val: boolean) => void;
  setZoomWindow: (val: ZoomWindow | null) => void;
  moveBoundary: (boundaryIdx: number, rawSec: number, disableSnap: boolean) => void;
  onUpdateLoopBounds: (startSec: number, endSec: number) => void;
  freestyleMemos: VoiceMemoMeta[];
  playingMemoId: string | null;
  recordingFreestyle: boolean;
  recStartSec: number;
  onPlayMemo: (memo: VoiceMemoMeta) => void;
  seekTo: (targetSec: number, autoplay?: boolean) => void;
  requestFocusLine: (blockId: string, lineId: string) => void;
  loopSection: (startSec: number, endSec: number) => void;
  panStateRef: React.MutableRefObject<{
    startX: number;
    origStart: number;
    span: number;
    moved: boolean;
  } | null>;
  scrollbarDragRef: React.MutableRefObject<{
    startX: number;
    origStart: number;
    span: number;
    trackWidth: number;
  } | null>;
  ipadMode?: boolean;
}

export function WaveformCanvas({
  beat,
  bpm,
  beatsPerBar,
  firstBeatSec,
  sections,
  peaks,
  lineCues,
  currentTime,
  effectiveDuration,
  viewStart,
  viewEnd,
  viewSpan,
  isZoomed,
  showBeatGrid,
  editingSectionId,
  hoverTime,
  setHoverTime,
  setEditingSectionId,
  setFollowPlayhead,
  setZoomWindow,
  moveBoundary,
  onUpdateLoopBounds,
  freestyleMemos,
  playingMemoId,
  recordingFreestyle,
  recStartSec,
  onPlayMemo,
  seekTo,
  requestFocusLine,
  loopSection,
  panStateRef,
  scrollbarDragRef,
  ipadMode = false,
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveformWrapRef = useRef<HTMLDivElement | null>(null);
  const didDragBoundaryRef = useRef(false);

  const [hoverX, setHoverX] = useState(0);
  const [hoveredCue, setHoveredCue] = useState<{
    sec: number;
    text: string;
    blockLabel: string;
    lineNum: number;
    blockId: string;
    lineId: string;
  } | null>(null);
  const [dragBoundaryIdx, setDragBoundaryIdx] = useState<number | null>(null);
  const [hoverBoundaryIdx, setHoverBoundaryIdx] = useState<number | null>(null);
  const [dragLoopEdge, setDragLoopEdge] = useState<'start' | 'end' | null>(null);
  const [hoverLoopEdge, setHoverLoopEdge] = useState<'start' | 'end' | null>(null);
  const [hoveredMemo, setHoveredMemo] = useState<VoiceMemoMeta | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = waveformWrapRef.current;
    if (!canvas || !wrap || beat.kind !== 'local' || effectiveDuration <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = wrap.clientWidth;
    const height = ipadMode ? 112 : 66;
    if (width <= 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const xOf = (sec: number) => ((sec - viewStart) / viewSpan) * width;
    const bandHeight = ipadMode ? 22 : 16;
    const waveTop = bandHeight + 3;
    const waveBottom = height - (ipadMode ? 12 : 9);
    const waveMid = (waveTop + waveBottom) / 2;
    const waveMaxHalf = (waveBottom - waveTop) / 2;

    // 1. Section colored bands
    sections.forEach((sec, idx) => {
      if (sec.endSec < viewStart || sec.startSec > viewEnd) return;
      const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
      const sx = Math.max(0, xOf(sec.startSec));
      const ex = Math.min(width, xOf(sec.endSec));
      const sw = Math.max(2, ex - sx - 1);
      ctx.fillStyle = editingSectionId === sec.id ? col.stroke : col.fill;
      ctx.globalAlpha = editingSectionId === sec.id ? 0.35 : 1;
      ctx.fillRect(sx, 0, sw, bandHeight);
      ctx.globalAlpha = 1;
      ctx.fillStyle = col.stroke;
      ctx.fillRect(sx, bandHeight - 1.5, sw, 1.5);

      if (sw > 36) {
        ctx.font = ipadMode ? '500 10.5px "IBM Plex Mono", monospace' : '500 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = col.text;
        ctx.fillText(sec.label.toUpperCase(), sx + 5, ipadMode ? 14 : 11, sw - 8);
      }

      if (idx < sections.length - 1 && sec.endSec > viewStart && sec.endSec < viewEnd) {
        const bx = Math.round(xOf(sec.endSec));
        const isActiveHandle = dragBoundaryIdx === idx || hoverBoundaryIdx === idx;
        ctx.fillStyle = isActiveHandle ? '#efe9dc' : 'rgba(239, 233, 220, 0.25)';
        ctx.fillRect(bx - (isActiveHandle ? 1.5 : 0.5), 0, isActiveHandle ? 3 : 1, isActiveHandle ? height : bandHeight + 6);
      }
    });

    // 2. Beat Grid (4/4 or 3/4)
    if (showBeatGrid) {
      const barSec = (60 / Math.max(40, bpm)) * beatsPerBar;
      const beatSec = barSec / beatsPerBar;
      const barStep = viewSpan <= 45 ? 1 : viewSpan <= 110 ? 2 : 4;
      const showSubBeats = viewSpan <= 42;
      let barIdx = 1;
      for (let t = firstBeatSec; t < effectiveDuration; t += barSec) {
        if (t >= viewStart - barSec && t <= viewEnd + barSec) {
          if ((barIdx - 1) % barStep === 0 && t >= viewStart && t <= viewEnd) {
            const bx = Math.round(xOf(t)) + 0.5;
            ctx.strokeStyle = showSubBeats ? 'rgba(224, 159, 62, 0.34)' : 'rgba(239, 233, 220, 0.11)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx, waveTop);
            ctx.lineTo(bx, waveBottom);
            ctx.stroke();
            if (width >= 420) {
              ctx.font = '500 8px "IBM Plex Mono", monospace';
              ctx.fillStyle = showSubBeats ? 'rgba(240, 190, 113, 0.78)' : 'rgba(160, 152, 138, 0.52)';
              ctx.fillText(`B${barIdx}`, bx + 2, waveBottom - 2);
            }
          }
          if (showSubBeats) {
            for (let b = 1; b < beatsPerBar; b++) {
              const bt = t + b * beatSec;
              if (bt >= viewStart && bt <= viewEnd) {
                const bx = Math.round(xOf(bt)) + 0.5;
                const isBackbeat = beatsPerBar === 4 ? b === 1 || b === 3 : b === 1 || b === 2;
                ctx.strokeStyle = isBackbeat ? 'rgba(132, 169, 201, 0.28)' : 'rgba(239, 233, 220, 0.08)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(bx, waveTop);
                ctx.lineTo(bx, waveBottom);
                ctx.stroke();
                if (isBackbeat && viewSpan <= 24) {
                  ctx.fillStyle = 'rgba(132, 169, 201, 0.75)';
                  ctx.fillRect(bx - 1, waveTop, 2, 4);
                }
              }
            }
          }
        }
        barIdx++;
      }
    }

    // 3. A-B loop region + draggable Left/Right grab handles
    if (beat.loopStartSec != null && beat.loopEndSec != null && beat.loopEndSec > beat.loopStartSec) {
      const lx = Math.max(0, xOf(beat.loopStartSec));
      const rx = Math.min(width, xOf(beat.loopEndSec));
      if (rx > lx) {
        ctx.fillStyle = 'rgba(224, 159, 62, 0.14)';
        ctx.fillRect(lx, bandHeight, rx - lx, height - bandHeight);

        const leftHot = dragLoopEdge === 'start' || hoverLoopEdge === 'start';
        const rightHot = dragLoopEdge === 'end' || hoverLoopEdge === 'end';

        ctx.fillStyle = leftHot ? '#f7d28f' : '#e09f3e';
        ctx.fillRect(lx, bandHeight, leftHot ? 3 : 2, height - bandHeight);
        ctx.fillStyle = rightHot ? '#f7d28f' : '#e09f3e';
        ctx.fillRect(rx - (rightHot ? 3 : 2), bandHeight, rightHot ? 3 : 2, height - bandHeight);

        // Grab pill handles at vertical middle of the waveform
        const handleH = 18;
        const handleW = 7;
        const handleY = waveMid - handleH / 2;

        const drawHandle = (hx: number, hot: boolean) => {
          ctx.fillStyle = hot ? '#f7d28f' : '#e09f3e';
          ctx.fillRect(hx - handleW / 2, handleY, handleW, handleH);
          ctx.fillStyle = '#141311';
          ctx.fillRect(hx - 0.5, handleY + 4, 1, handleH - 8);
        };
        if (beat.loopStartSec >= viewStart && beat.loopStartSec <= viewEnd) {
          drawHandle(lx, leftHot);
        }
        if (beat.loopEndSec >= viewStart && beat.loopEndSec <= viewEnd) {
          drawHandle(rx, rightHot);
        }
      }
    }

    // 4. Hi-Res waveform bars (max-peak pooling)
    const drawPeaks = peaks.length > 0 ? peaks : Array.from({ length: 180 }, () => 0.28);
    const startIdx = Math.max(0, Math.floor((viewStart / effectiveDuration) * drawPeaks.length));
    const endIdx = Math.min(drawPeaks.length, Math.ceil((viewEnd / effectiveDuration) * drawPeaks.length));
    const visibleCount = Math.max(1, endIdx - startIdx);
    const progressX = xOf(currentTime);

    const stepPx = visibleCount > width * 0.75 ? 2 : Math.max(1.5, width / visibleCount);
    const cols = Math.min(visibleCount, Math.ceil(width / stepPx));
    const barW = Math.max(1.2, width / cols - (cols > 220 ? 0.6 : 1));
    for (let c = 0; c < cols; c++) {
      const pStart = startIdx + Math.floor((c / cols) * visibleCount);
      const pEnd = Math.max(pStart + 1, startIdx + Math.floor(((c + 1) / cols) * visibleCount));
      let peakVal = 0;
      for (let k = pStart; k < pEnd && k < drawPeaks.length; k++) {
        if (drawPeaks[k] > peakVal) peakVal = drawPeaks[k];
      }
      const x = (c / cols) * width;
      const half = Math.max(1.5, peakVal * waveMaxHalf);
      ctx.fillStyle = x <= progressX ? '#e09f3e' : 'rgba(239, 233, 220, 0.28)';
      ctx.fillRect(x, waveMid - half, barW, half * 2);
    }

    // 4b. Freestyle take strips (subtle markers right below section band)
    for (const memo of freestyleMemos) {
      if (memo.beatStartSec == null) continue;
      const mEnd = memo.beatEndSec ?? memo.beatStartSec + Math.max(0.5, memo.durationMs / 1000);
      if (mEnd < viewStart || memo.beatStartSec > viewEnd) continue;
      const mx = Math.max(0, xOf(memo.beatStartSec));
      const ex = Math.min(width, xOf(mEnd));
      const mw = Math.max(6, ex - mx);
      const isActiveMemo = playingMemoId === memo.id;
      ctx.fillStyle = isActiveMemo
        ? '#f7d28f'
        : memo.starred
          ? 'rgba(240, 190, 113, 0.88)'
          : 'rgba(209, 96, 61, 0.58)';
      ctx.fillRect(mx, bandHeight + 1, mw, isActiveMemo ? 4 : 3);
      if (memo.starred) {
        ctx.fillStyle = '#f0be71';
        ctx.beginPath();
        ctx.arc(mx + 3, bandHeight + 2.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (recordingFreestyle && currentTime >= recStartSec && effectiveDuration > 0) {
      const rx1 = Math.max(0, xOf(recStartSec));
      const rx2 = Math.min(width, xOf(currentTime));
      ctx.fillStyle = 'rgba(218, 86, 56, 0.9)';
      ctx.fillRect(rx1, bandHeight + 1, Math.max(3, rx2 - rx1), 4);
    }

    // 5. Smart cue pins
    for (const cue of lineCues) {
      if (cue.sec < viewStart || cue.sec > viewEnd) continue;
      const cx = xOf(cue.sec);
      if (cue.isActive) {
        ctx.fillStyle = 'rgba(240, 190, 113, 0.25)';
        ctx.beginPath();
        ctx.arc(cx, height - 4.5, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0be71';
        ctx.beginPath();
        ctx.moveTo(cx, height - 9);
        ctx.lineTo(cx + 4.5, height - 4.5);
        ctx.lineTo(cx, height);
        ctx.lineTo(cx - 4.5, height - 4.5);
        ctx.closePath();
        ctx.fill();
      } else if (cue.hasText) {
        ctx.fillStyle = '#81b29a';
        ctx.beginPath();
        ctx.moveTo(cx, height - 8);
        ctx.lineTo(cx + 3.5, height - 4.5);
        ctx.lineTo(cx, height - 1);
        ctx.lineTo(cx - 3.5, height - 4.5);
        ctx.closePath();
        ctx.fill();
      } else if (isZoomed) {
        ctx.fillStyle = 'rgba(129, 178, 154, 0.28)';
        ctx.fillRect(cx - 1, height - 5.5, 2, 2.5);
      }
    }

    // 6. Hover cursor
    if (hoverTime != null && hoverTime >= viewStart && hoverTime <= viewEnd) {
      const hx = xOf(hoverTime);
      ctx.fillStyle = 'rgba(239, 233, 220, 0.35)';
      ctx.fillRect(hx, bandHeight, 1, height - bandHeight);
    }

    // 7. Playhead
    if (currentTime >= viewStart && currentTime <= viewEnd) {
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(progressX - 1, 0, 2, height);
    }
  }, [beat.kind, beat.loopEndSec, beat.loopStartSec, bpm, beatsPerBar, currentTime, dragBoundaryIdx, dragLoopEdge, editingSectionId, effectiveDuration, firstBeatSec, freestyleMemos, hoverBoundaryIdx, hoverLoopEdge, hoverTime, ipadMode, isZoomed, lineCues, peaks, playingMemoId, recStartSec, recordingFreestyle, sections, showBeatGrid, viewEnd, viewSpan, viewStart]);

  useEffect(() => {
    const onWindowMouseMove = (e: MouseEvent) => {
      const sb = scrollbarDragRef.current;
      if (!sb || effectiveDuration <= 0) return;
      const dx = e.clientX - sb.startX;
      const deltaSec = (dx / sb.trackWidth) * effectiveDuration;
      const nextStart = Math.max(0, Math.min(effectiveDuration - sb.span, sb.origStart + deltaSec));
      setFollowPlayhead(false);
      setZoomWindow({ start: nextStart, end: nextStart + sb.span });
    };
    const onWindowMouseUp = () => {
      setDragBoundaryIdx(null);
      setDragLoopEdge(null);
      setIsPanning(false);
      scrollbarDragRef.current = null;
      if (panStateRef.current && !panStateRef.current.moved) {
        panStateRef.current = null;
      }
    };
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('pointerup', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('pointerup', onWindowMouseUp);
    };
  }, [effectiveDuration, panStateRef, scrollbarDragRef, setFollowPlayhead, setZoomWindow]);

  const findLoopHandleNearX = (clientX: number, rect: DOMRect): 'start' | 'end' | null => {
    if (
      beat.loopStartSec == null ||
      beat.loopEndSec == null ||
      beat.loopEndSec <= beat.loopStartSec ||
      effectiveDuration <= 0 ||
      rect.width <= 0
    ) {
      return null;
    }
    const x = clientX - rect.left;
    const lx = ((beat.loopStartSec - viewStart) / viewSpan) * rect.width;
    const rx = ((beat.loopEndSec - viewStart) / viewSpan) * rect.width;
    const tol = ipadMode ? 18 : 9;
    const nearLeft = beat.loopStartSec >= viewStart && beat.loopStartSec <= viewEnd && Math.abs(x - lx) <= tol;
    const nearRight = beat.loopEndSec >= viewStart && beat.loopEndSec <= viewEnd && Math.abs(x - rx) <= tol;
    if (nearLeft && nearRight) {
      return Math.abs(x - lx) <= Math.abs(x - rx) ? 'start' : 'end';
    }
    if (nearLeft) return 'start';
    if (nearRight) return 'end';
    return null;
  };

  const findBoundaryNearX = (clientX: number, rect: DOMRect): number | null => {
    if (sections.length < 2 || effectiveDuration <= 0 || rect.width <= 0) return null;
    const x = clientX - rect.left;
    for (let i = 0; i < sections.length - 1; i++) {
      const endSec = sections[i].endSec;
      if (endSec < viewStart || endSec > viewEnd) continue;
      const bx = ((endSec - viewStart) / viewSpan) * rect.width;
      if (Math.abs(x - bx) <= (ipadMode ? 14 : 7)) return i;
    }
    return null;
  };

  const findMemoNearPoint = (clientX: number, clientY: number, rect: DOMRect): VoiceMemoMeta | null => {
    const relY = clientY - rect.top;
    if (relY < 15 || relY > 27 || freestyleMemos.length === 0) return null;
    const x = clientX - rect.left;
    for (let i = freestyleMemos.length - 1; i >= 0; i--) {
      const m = freestyleMemos[i];
      if (m.beatStartSec == null) continue;
      const mEnd = m.beatEndSec ?? m.beatStartSec + Math.max(0.5, m.durationMs / 1000);
      if (mEnd < viewStart || m.beatStartSec > viewEnd) continue;
      const mx = ((m.beatStartSec - viewStart) / viewSpan) * rect.width;
      const ex = ((mEnd - viewStart) / viewSpan) * rect.width;
      if (x >= mx - 3 && x <= Math.max(mx + 8, ex) + 3) return m;
    }
    return null;
  };

  const findCueNearPoint = (clientX: number, clientY: number, rect: DOMRect) => {
    const relY = clientY - rect.top;
    if (relY < rect.height - 18) return null;
    const x = clientX - rect.left;
    let best: LineCuePoint | null = null;
    let bestDist = 10;
    for (const cue of lineCues) {
      if (!cue.hasText && !cue.isActive && !isZoomed) continue;
      if (cue.sec < viewStart || cue.sec > viewEnd) continue;
      const cx = ((cue.sec - viewStart) / viewSpan) * rect.width;
      const dist = Math.abs(x - cx);
      if (dist <= bestDist) {
        bestDist = dist;
        best = cue;
      }
    }
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const loopEdge = findLoopHandleNearX(e.clientX, rect);
    if (loopEdge) {
      e.preventDefault();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      didDragBoundaryRef.current = false;
      setDragLoopEdge(loopEdge);
      return;
    }
    const bIdx = findBoundaryNearX(e.clientX, rect);
    if (bIdx !== null) {
      e.preventDefault();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      didDragBoundaryRef.current = false;
      setDragBoundaryIdx(bIdx);
      return;
    }
    if (isZoomed && rect.width > 0) {
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      panStateRef.current = { startX: e.clientX, origStart: viewStart, span: viewSpan, moved: false };
    }
  };

  const handlePointerUp = () => {
    setDragBoundaryIdx(null);
    setDragLoopEdge(null);
    setIsPanning(false);
    if (panStateRef.current && !panStateRef.current.moved) {
      panStateRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (didDragBoundaryRef.current) {
      didDragBoundaryRef.current = false;
      return;
    }
    if (panStateRef.current?.moved) {
      panStateRef.current = null;
      return;
    }
    panStateRef.current = null;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = viewStart + ratio * viewSpan;
    const relY = e.clientY - rect.top;

    const cueHit = findCueNearPoint(e.clientX, e.clientY, rect);
    if (cueHit) {
      seekTo(cueHit.sec, false);
      requestFocusLine(cueHit.blockId, cueHit.lineId);
      return;
    }
    const memoHit = findMemoNearPoint(e.clientX, e.clientY, rect);
    if (memoHit) {
      onPlayMemo(memoHit);
      return;
    }
    if (relY <= (ipadMode ? 23 : 17) && sections.length > 0) {
      const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
      if (secHit) {
        seekTo(secHit.startSec, false);
        return;
      }
    }
    seekTo(sec, false);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0 || sections.length === 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = viewStart + ratio * viewSpan;
    const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
    if (secHit) {
      e.preventDefault();
      setEditingSectionId((prev) => (prev === secHit.id ? null : secHit.id));
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0 || sections.length === 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = viewStart + ratio * viewSpan;
    const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
    if (secHit) loopSection(secHit.startSec, secHit.endSec);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0) return;
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const ratio = relX / rect.width;
    const sec = viewStart + ratio * viewSpan;
    setHoverTime(sec);
    setHoverX(relX);

    if (dragLoopEdge && beat.loopStartSec != null && beat.loopEndSec != null) {
      didDragBoundaryRef.current = true;
      const target = e.shiftKey ? sec : snapToNearestBeat(sec, bpm, firstBeatSec);
      const minSpan = 0.4;
      if (dragLoopEdge === 'start') {
        const nextStart = Math.max(0, Math.min(beat.loopEndSec - minSpan, target));
        onUpdateLoopBounds(Math.round(nextStart * 100) / 100, beat.loopEndSec);
      } else {
        const nextEnd = Math.max(beat.loopStartSec + minSpan, Math.min(effectiveDuration, target));
        onUpdateLoopBounds(beat.loopStartSec, Math.round(nextEnd * 100) / 100);
      }
      return;
    }
    if (dragBoundaryIdx !== null) {
      didDragBoundaryRef.current = true;
      moveBoundary(dragBoundaryIdx, sec, e.shiftKey);
      return;
    }
    if (panStateRef.current && rect.width > 0) {
      const dx = e.clientX - panStateRef.current.startX;
      if (Math.abs(dx) > 4) {
        panStateRef.current.moved = true;
        setIsPanning(true);
        setFollowPlayhead(false);
        const deltaSec = (-dx / rect.width) * panStateRef.current.span;
        const nextStart = Math.max(
          0,
          Math.min(effectiveDuration - panStateRef.current.span, panStateRef.current.origStart + deltaSec),
        );
        setZoomWindow({ start: nextStart, end: nextStart + panStateRef.current.span });
        return;
      }
    }
    const loopEdge = findLoopHandleNearX(e.clientX, rect);
    setHoverLoopEdge(loopEdge);
    setHoverBoundaryIdx(loopEdge ? null : findBoundaryNearX(e.clientX, rect));
    setHoveredMemo(loopEdge ? null : findMemoNearPoint(e.clientX, e.clientY, rect));
    const cueHit = findCueNearPoint(e.clientX, e.clientY, rect);
    setHoveredCue(
      cueHit
        ? {
            sec: cueHit.sec,
            text: cueHit.text,
            blockLabel: cueHit.blockLabel,
            lineNum: cueHit.lineNum,
            blockId: cueHit.blockId,
            lineId: cueHit.lineId,
          }
        : null,
    );
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (effectiveDuration <= 6) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    e.preventDefault();

    if (isZoomed && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const shiftSec = (delta / 360) * viewSpan;
      const nextStart = Math.max(0, Math.min(effectiveDuration - viewSpan, viewStart + shiftSec));
      setFollowPlayhead(false);
      setZoomWindow({ start: nextStart, end: nextStart + viewSpan });
      return;
    }

    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const anchorSec = viewStart + ratio * viewSpan;
    const factor = e.deltaY < 0 ? 0.72 : 1.38;
    const nextSpan = Math.max(4, Math.min(effectiveDuration, viewSpan * factor));
    if (nextSpan >= effectiveDuration - 0.5) {
      setZoomWindow(null);
      setFollowPlayhead(true);
      return;
    }
    const nextStart = Math.max(0, Math.min(effectiveDuration - nextSpan, anchorSec - ratio * nextSpan));
    setZoomWindow({ start: nextStart, end: nextStart + nextSpan });
  };

  const zoomBy = (factor: number) => {
    if (effectiveDuration <= 6) return;
    const nextSpan = Math.max(4, Math.min(effectiveDuration, viewSpan * factor));
    if (nextSpan >= effectiveDuration - 0.5) {
      setZoomWindow(null);
      setFollowPlayhead(true);
      return;
    }
    const anchor = currentTime >= viewStart && currentTime <= viewEnd ? currentTime : viewStart + viewSpan * 0.5;
    const ratio = viewSpan > 0 ? (anchor - viewStart) / viewSpan : 0.5;
    const nextStart = Math.max(0, Math.min(effectiveDuration - nextSpan, anchor - ratio * nextSpan));
    setZoomWindow({ start: nextStart, end: nextStart + nextSpan });
  };

  return (
    <div ref={waveformWrapRef} className="relative rounded border border-[#2c2822] bg-[#12110f] select-none">
      {ipadMode && effectiveDuration > 6 && (
        <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-[#25221d] bg-[#171512] font-mono text-[10px] ipad-no-select">
          <span className="text-[#8c8477]">Chạm để tua · kéo mép vàng để chỉnh loop</span>
          <div className="inline-flex items-center rounded border border-[#3c362e] bg-[#12110f]">
            <button
              type="button"
              onClick={() => zoomBy(1.65)}
              className="min-h-[28px] px-2.5 text-[#aba293] active:text-[#f0be71]"
              aria-label="Thu nhỏ waveform"
            >
              Zoom −
            </button>
            <button
              type="button"
              onClick={() => zoomBy(0.6)}
              className="min-h-[28px] px-2.5 border-l border-[#2e2923] text-[#aba293] active:text-[#f0be71]"
              aria-label="Phóng to waveform"
            >
              +
            </button>
            {isZoomed && (
              <button
                type="button"
                onClick={() => { setZoomWindow(null); setFollowPlayhead(true); }}
                className="min-h-[28px] px-2.5 border-l border-[#2e2923] text-[#e09f3e]"
                aria-label="Xem toàn bài"
              >
                Toàn bài
              </button>
            )}
          </div>
        </div>
      )}
      {hoverTime != null && (
        <div
          className="pointer-events-none absolute -top-8 z-30 -translate-x-1/2 px-2 py-0.5 rounded-md border border-[#3c362e] bg-[#1b1815]/95 shadow-xl font-mono text-[10px] text-[#efe9dc] whitespace-nowrap max-w-[280px] truncate"
          style={{
            left: `${Math.max(70, Math.min((waveformWrapRef.current?.clientWidth ?? 300) - 70, hoverX))}px`,
          }}
        >
          {hoveredCue ? (
            <span>
              <span className="text-[#8fc2b1]">{formatTime(hoveredCue.sec)}</span>
              {' · '}
              <span className="text-[#e09f3e]">{hoveredCue.blockLabel} #{hoveredCue.lineNum}</span>
              {hoveredCue.text ? ` — "${hoveredCue.text}"` : ' — (chưa viết)'}
            </span>
          ) : hoveredMemo ? (
            <span>
              <span className={hoveredMemo.starred ? 'text-[#f0be71]' : 'text-[#ee8e72]'}>
                {hoveredMemo.starred ? '♥ ' : '● '}
                {hoveredMemo.label}
              </span>
              {' · '}
              {formatTime(hoveredMemo.durationMs / 1000)}
              {' · bấm để nghe kèm beat'}
            </span>
          ) : (
            <span>
              <span className="text-[#e09f3e]">{formatTime(hoverTime)}</span>
              {' · '}B{getBarNumberAtTime(hoverTime, bpm, firstBeatSec)}
              {isZoomed ? ' · cuộn để zoom' : ''}
            </span>
          )}
        </div>
      )}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onMouseLeave={() => {
          setHoverTime(null);
          setHoveredCue(null);
          setHoveredMemo(null);
          setHoverBoundaryIdx(null);
          setHoverLoopEdge(null);
        }}
        className={`block w-full rounded ${ipadMode ? 'touch-none' : ''} ${
          dragLoopEdge !== null || hoverLoopEdge !== null || dragBoundaryIdx !== null || hoverBoundaryIdx !== null
            ? 'cursor-ew-resize'
            : isPanning
              ? 'cursor-grabbing'
              : isZoomed
                ? 'cursor-grab'
                : 'cursor-pointer'
        }`}
      />
      {isZoomed && (
        <OverviewScrollbar
          sections={sections}
          effectiveDuration={effectiveDuration}
          viewStart={viewStart}
          viewEnd={viewEnd}
          viewSpan={viewSpan}
          currentTime={currentTime}
          scrollbarDragRef={scrollbarDragRef}
          setFollowPlayhead={setFollowPlayhead}
          setZoomWindow={setZoomWindow}
        />
      )}
    </div>
  );
}
