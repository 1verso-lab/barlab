import { useEffect, useRef } from 'react';

interface UseIpadMultiTouchParams {
  enabled: boolean;
  onTogglePlay: () => void;
  onToggleRhyme: () => void;
  onFeedback: (msg: string) => void;
}

interface TouchOrigin {
  x: number;
  y: number;
}

/**
 * Cử chỉ chạm nhanh đa điểm dành riêng cho iPad:
 * - Chạm nhanh 2 ngón: Play / Pause
 * - Chạm nhanh 3 ngón: Bật / Tắt tô màu vần
 * Không chặn cuộn trang hay pinch-zoom nếu ngón tay di chuyển vượt ngưỡng drift.
 */
export function useIpadMultiTouch({
  enabled,
  onTogglePlay,
  onToggleRhyme,
  onFeedback,
}: UseIpadMultiTouchParams) {
  const callbacksRef = useRef({ onTogglePlay, onToggleRhyme, onFeedback });
  callbacksRef.current = { onTogglePlay, onToggleRhyme, onFeedback };

  useEffect(() => {
    if (!enabled) return;

    let startMs = 0;
    let maxTouches = 0;
    let cancelled = false;
    const origins = new Map<number, TouchOrigin>();

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        startMs = performance.now();
        maxTouches = 1;
        cancelled = false;
        origins.clear();
      }
      if (e.touches.length > maxTouches) {
        maxTouches = e.touches.length;
      }
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        origins.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (cancelled || maxTouches < 2) return;
      const limit = maxTouches >= 3 ? 18 : 16;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const o = origins.get(t.identifier);
        if (!o) continue;
        if (Math.hypot(t.clientX - o.x, t.clientY - o.y) > limit) {
          cancelled = true;
          return;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) return;
      const elapsed = performance.now() - startMs;
      const count = maxTouches;
      const wasCancelled = cancelled;
      maxTouches = 0;
      cancelled = false;
      origins.clear();

      if (wasCancelled) return;
      if (count === 2 && elapsed < 260) {
        callbacksRef.current.onTogglePlay();
        callbacksRef.current.onFeedback('Play / Pause · 2 ngón');
      } else if (count === 3 && elapsed < 280) {
        callbacksRef.current.onToggleRhyme();
        callbacksRef.current.onFeedback('Tô màu vần · 3 ngón');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [enabled]);
}
