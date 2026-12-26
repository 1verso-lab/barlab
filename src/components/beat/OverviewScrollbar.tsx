import { SECTION_COLORS, type ZoomWindow } from './beatConstants';
import type { BeatSection } from '../../types';

interface OverviewScrollbarProps {
  sections: BeatSection[];
  effectiveDuration: number;
  viewStart: number;
  viewEnd: number;
  viewSpan: number;
  currentTime: number;
  scrollbarDragRef: React.MutableRefObject<{
    startX: number;
    origStart: number;
    span: number;
    trackWidth: number;
  } | null>;
  setFollowPlayhead: (val: boolean) => void;
  setZoomWindow: (val: ZoomWindow | null) => void;
}

export function OverviewScrollbar({
  sections,
  effectiveDuration,
  viewStart,
  viewEnd,
  viewSpan,
  currentTime,
  scrollbarDragRef,
  setFollowPlayhead,
  setZoomWindow,
}: OverviewScrollbarProps) {
  if (effectiveDuration <= 0) return null;

  return (
    <div
      className="relative h-3 bg-[#0e0d0b] border-t border-[#26231e] cursor-pointer select-none overflow-hidden rounded-b"
      title="Kéo thanh vàng để trượt sóng âm trái/phải"
      onMouseDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const clickSec = clickRatio * effectiveDuration;
        let start = viewStart;
        if (clickSec < viewStart || clickSec > viewEnd) {
          start = Math.max(0, Math.min(effectiveDuration - viewSpan, clickSec - viewSpan / 2));
          setFollowPlayhead(false);
          setZoomWindow({ start, end: start + viewSpan });
        }
        scrollbarDragRef.current = {
          startX: e.clientX,
          origStart: start,
          span: viewSpan,
          trackWidth: rect.width,
        };
      }}
    >
      {sections.map((sec) => {
        const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
        const leftPct = (sec.startSec / effectiveDuration) * 100;
        const widthPct = ((sec.endSec - sec.startSec) / effectiveDuration) * 100;
        return (
          <div
            key={sec.id}
            className="absolute top-0 bottom-0 opacity-45"
            style={{ left: `${leftPct}%`, width: `${widthPct}%`, backgroundColor: col.stroke }}
          />
        );
      })}
      <div
        className="absolute top-0 bottom-0 rounded-sm border border-[#f0be71] bg-[#e09f3e]/30"
        style={{
          left: `${(viewStart / effectiveDuration) * 100}%`,
          width: `${Math.max(4, (viewSpan / effectiveDuration) * 100)}%`,
        }}
      />
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-[#efe9dc]"
        style={{ left: `${(currentTime / effectiveDuration) * 100}%` }}
      />
    </div>
  );
}
