import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity, ChevronDown, ChevronLeft, ChevronRight, Crosshair, GripHorizontal,
  HelpCircle, Highlighter, Maximize2, MoveHorizontal, PanelLeft, PanelRight,
  Pause, Play, Repeat, RotateCcw,
} from 'lucide-react';

interface IpadPencilPaletteProps {
  isPlaying: boolean;
  rhymeHighlight: boolean;
  pencilActive: boolean;
  leftDrawerOpen: boolean;
  rightDrawerOpen: boolean;
  dockHidden: boolean;
  onToggleDockHidden: () => void;
  hasLoop: boolean;
  onRestartLoop: () => void;
  feedback: string | null;
  onFeedback: (msg: string) => void;
  onTogglePlay: () => void;
  onJumpBar: (deltaBars: number) => void;
  onJumpSection: (dir: -1 | 1) => void;
  onTapTempo: () => void;
  onStampAndAdvance: () => void;
  onLoopSection: () => void;
  onToggleRhyme: () => void;
  onToggleLeftDrawer: () => void;
  onToggleRightDrawer: () => void;
}

const COLLAPSED_WIDTH = 54;
const PALETTE_WIDTH = 188;
const SAFE_MARGIN = 12;

export function IpadPencilPalette({
  isPlaying, rhymeHighlight, pencilActive, leftDrawerOpen, rightDrawerOpen,
  dockHidden, onToggleDockHidden, hasLoop, onRestartLoop, feedback, onFeedback, onTogglePlay, onJumpBar, onJumpSection,
  onStampAndAdvance, onLoopSection, onToggleRhyme, onToggleLeftDrawer, onToggleRightDrawer,
}: IpadPencilPaletteProps) {
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const padRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const gestureRef = useRef<{
    pointerId: number; startX: number; startY: number; lastX: number; lastY: number;
    longPressTimer: number | null; longPressed: boolean;
  } | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const lastTapMsRef = useRef(0);
  const singleTapTimerRef = useRef<number | null>(null);

  // Mặc định thu gọn dạng thanh pill chứa sẵn các nút chính để không che lời viết
  const [collapsed, setCollapsed] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragHint, setDragHint] = useState<string | null>(null);
  const [dockSide, setDockSide] = useState<'left' | 'right'>('right');
  const [liveMsg, setLiveMsg] = useState('');
  const [pos, setPos] = useState<{ left: number; top: number }>(() => {
    if (typeof window === 'undefined') return { left: SAFE_MARGIN, top: 72 };
    return {
      left: Math.max(SAFE_MARGIN, window.innerWidth - COLLAPSED_WIDTH - SAFE_MARGIN),
      top: Math.max(72, Math.round(window.innerHeight * 0.22)),
    };
  });

  const clampPosition = useCallback((left: number, top: number) => {
    const h = paletteRef.current?.offsetHeight ?? (collapsed ? 276 : 410);
    const w = paletteRef.current?.offsetWidth ?? (collapsed ? COLLAPSED_WIDTH : PALETTE_WIDTH);
    return {
      left: Math.max(SAFE_MARGIN, Math.min(left, Math.max(SAFE_MARGIN, window.innerWidth - w - SAFE_MARGIN))),
      top: Math.max(60, Math.min(top, Math.max(60, window.innerHeight - h - SAFE_MARGIN))),
    };
  }, [collapsed]);

  const handleToggleCollapse = (next: boolean) => {
    setCollapsed(next);
    if (next) {
      const targetLeft = dockSide === 'right' ? window.innerWidth - COLLAPSED_WIDTH - SAFE_MARGIN : SAFE_MARGIN;
      setPos((prev) => clampPosition(targetLeft, prev.top));
    }
  };

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setPos((prev) => clampPosition(prev.left, prev.top)));
    return () => window.cancelAnimationFrame(raf);
  }, [collapsed, clampPosition]);

  useEffect(() => {
    const pad = padRef.current;
    if (!pad || collapsed) return;
    const prevent = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    pad.addEventListener('touchstart', prevent, { passive: false });
    pad.addEventListener('touchmove', prevent, { passive: false });
    return () => {
      pad.removeEventListener('touchstart', prevent);
      pad.removeEventListener('touchmove', prevent);
    };
  }, [collapsed]);

  useEffect(() => {
    const onResize = () => setPos((prev) => clampPosition(prev.left, prev.top));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampPosition]);

  useEffect(() => () => {
    if (singleTapTimerRef.current !== null) window.clearTimeout(singleTapTimerRef.current);
    if (gestureRef.current?.longPressTimer != null) window.clearTimeout(gestureRef.current.longPressTimer);
  }, []);

  const announce = (msg: string) => {
    setLiveMsg(msg);
    window.setTimeout(() => setLiveMsg(''), 1000);
  };

  const handleDockFlip = () => {
    const nextSide = dockSide === 'right' ? 'left' : 'right';
    const w = paletteRef.current?.offsetWidth ?? (collapsed ? COLLAPSED_WIDTH : PALETTE_WIDTH);
    const targetLeft = nextSide === 'left' ? SAFE_MARGIN : window.innerWidth - w - SAFE_MARGIN;
    setDockSide(nextSide);
    setPos((prev) => clampPosition(targetLeft, prev.top));
    announce(nextSide === 'left' ? 'Palette moved left' : 'Palette moved right');
  };

  const onDragStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const rect = paletteRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const onDragMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    setPos(clampPosition(e.clientX - dragRef.current.offsetX, e.clientY - dragRef.current.offsetY));
  };

  const onDragEnd = () => {
    dragRef.current = null;
    setDragging(false);
    const rect = paletteRef.current?.getBoundingClientRect();
    if (rect) setDockSide(rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right');
  };

  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = 15;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPos((p) => clampPosition(p.left - step, p.top)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setPos((p) => clampPosition(p.left + step, p.top)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPos((p) => clampPosition(p.left, p.top - step)); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setPos((p) => clampPosition(p.left, p.top + step)); }
  };

  const finishPadGesture = (endX: number, endY: number) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    setDragHint(null);
    if (!g) return;
    if (g.longPressTimer != null) window.clearTimeout(g.longPressTimer);
    if (g.longPressed) return;

    const dx = endX - g.startX; const dy = endY - g.startY;
    const absX = Math.abs(dx); const absY = Math.abs(dy);

    if (absX >= 24 || absY >= 24) {
      if (absX >= absY) {
        const dir = dx > 0 ? 1 : -1;
        onJumpBar(dir);
        onFeedback(dir > 0 ? 'Tiến 1 bar →' : '← Lùi 1 bar');
      } else {
        const dir = dy > 0 ? 1 : -1;
        onJumpSection(dir);
        onFeedback(dir > 0 ? 'Section sau ↓' : '↑ Section trước');
      }
      return;
    }

    const now = performance.now();
    if (now - lastTapMsRef.current < 300) {
      lastTapMsRef.current = 0;
      if (singleTapTimerRef.current !== null) { window.clearTimeout(singleTapTimerRef.current); singleTapTimerRef.current = null; }
      onStampAndAdvance();
      onFeedback('Chấm mốc · 2 chạm');
      return;
    }

    lastTapMsRef.current = now;
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      onTogglePlay();
      onFeedback(isPlayingRef.current ? 'Tạm dừng' : 'Phát beat');
    }, 220);
  };

  const onPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const timer = window.setTimeout(() => {
      if (!gestureRef.current) return;
      gestureRef.current.longPressed = true;
      setDragHint('Lặp phần');
      onLoopSection();
      onFeedback('Lặp phần · nhấn giữ');
    }, 380);
    gestureRef.current = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY,
      longPressTimer: timer, longPressed: false,
    };
  };

  const onPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.longPressed && g.longPressTimer != null && Math.hypot(dx, dy) > 10) {
      window.clearTimeout(g.longPressTimer);
      g.longPressTimer = null;
    }
    if (Math.abs(dx) >= 18 || Math.abs(dy) >= 18) {
      setDragHint(
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0 ? '→ +1B' : '← -1B'
          : dy > 0 ? '↓ Section sau' : '↑ Section trước',
      );
    }
  };

  const railBtn =
    'min-h-[42px] w-[42px] rounded-xl border border-[#353029] bg-[#141311]/95 active:scale-95 text-[#d7cfc0] flex items-center justify-center transition-all';
  const actionBtn =
    'min-h-[44px] w-full rounded-lg border border-[#353029] bg-[#141311]/95 hover:border-[#e09f3e]/60 active:scale-95 text-[#d7cfc0] flex flex-col items-center justify-center gap-0.5 text-[10px] font-mono transition-all';

  return (
    <>
      <div className="sr-only" aria-live="polite">{liveMsg}</div>
      <div
        ref={paletteRef}
        style={{ left: pos.left, top: pos.top, width: collapsed ? COLLAPSED_WIDTH : PALETTE_WIDTH }}
        className="fixed z-40 max-w-[calc(100vw-24px)] rounded-2xl border border-[#494238] bg-[#1b1915]/95 backdrop-blur-md shadow-[0_18px_42px_rgba(0,0,0,0.55)] ipad-no-select"
      >
        {feedback && (
          <div className={`absolute -top-9 whitespace-nowrap px-2.5 py-1 rounded-full border border-[#e09f3e]/55 bg-[#191714]/95 text-[#f0be71] font-mono text-[10px] shadow-lg pointer-events-none ${dockSide === 'right' ? 'right-0' : 'left-0'}`}>
            {feedback}
          </div>
        )}

        {collapsed ? (
          <div className="p-1.5 flex flex-col items-center gap-1">
            <button
              type="button"
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
              onLostPointerCapture={onDragEnd}
              onKeyDown={onHandleKeyDown}
              aria-label="Kéo thanh điều khiển iPad. Dùng phím mũi tên để di chuyển."
              className={`min-h-[28px] w-[42px] flex items-center justify-center rounded-xl touch-none text-[#9a9183] hover:bg-[#2a2621] relative ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            >
              <GripHorizontal className="w-4 h-4" />
              {pencilActive && <span className="w-1.5 h-1.5 rounded-full bg-[#e09f3e] absolute top-1 right-1" />}
            </button>
            <button type="button" onClick={onTogglePlay} aria-label={isPlaying ? 'Tạm dừng' : 'Phát beat'} className={`${railBtn} ${isPlaying ? 'border-[#e09f3e]/70 bg-[#e09f3e]/20 text-[#f0be71]' : 'border-[#e09f3e]/45 bg-[#e09f3e]/10 text-[#e09f3e]'}`}>
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button type="button" onClick={onRestartLoop} aria-label="Quay lại đầu đoạn loop" title="Quay lại đầu đoạn đang loop" className={`${railBtn} ${hasLoop ? 'border-[#e09f3e]/55 bg-[#e09f3e]/14 text-[#f0be71]' : ''}`}><RotateCcw className="w-4 h-4" /></button>
            <button type="button" onClick={onToggleLeftDrawer} aria-label="Mở thanh trái danh sách bài hát" className={`${railBtn} ${leftDrawerOpen ? 'border-[#e09f3e]/70 bg-[#e09f3e]/16 text-[#f0be71]' : ''}`}><PanelLeft className="w-4 h-4" /></button>
            <button type="button" onClick={onToggleRightDrawer} aria-label="Mở công cụ bên phải" className={`${railBtn} ${rightDrawerOpen ? 'border-[#e09f3e]/70 bg-[#e09f3e]/16 text-[#f0be71]' : ''}`}><PanelRight className="w-4 h-4" /></button>
            <button type="button" onClick={() => handleToggleCollapse(false)} aria-label="Mở rộng đầy đủ bảng iPad" title="Mở full bảng cử chỉ" className="min-h-[34px] w-[42px] flex items-center justify-center rounded-xl text-[#a0988a] hover:text-[#e09f3e] hover:bg-[#2a2621]">
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-0.5 px-1.5 py-1.5 border-b border-[#2e2923]">
              <button
                type="button"
                onPointerDown={onDragStart}
                onPointerMove={onDragMove}
                onPointerUp={onDragEnd}
                onPointerCancel={onDragEnd}
                onLostPointerCapture={onDragEnd}
                onKeyDown={onHandleKeyDown}
                aria-label="Kéo thanh Apple Pencil. Dùng phím mũi tên để di chuyển."
                className={`min-h-[32px] flex items-center gap-1 px-1 rounded-lg touch-none text-[#a0988a] hover:text-[#efe9dc] hover:bg-[#2a2621] ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
              >
                <GripHorizontal className="w-3.5 h-3.5" />
                <span className={`font-mono text-[9px] uppercase px-1 py-0.5 rounded-full border ${pencilActive ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]' : 'border-[#332f29] text-[#756d61]'}`}>
                  iPad
                </span>
              </button>
              <div className="flex items-center">
                <button type="button" onClick={onToggleDockHidden} aria-label={dockHidden ? 'Hiện thanh beat' : 'Ẩn thanh beat'} title={dockHidden ? 'Hiện thanh beat dưới' : 'Ẩn thanh beat dưới'} className={`min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg hover:bg-[#2a2621] ${!dockHidden ? 'text-[#8fc2b1]' : 'text-[#8c8477]'}`}><Activity className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={handleDockFlip} aria-label="Đổi bên trái hoặc phải" className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2a2621]"><MoveHorizontal className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => setShowHelp((v) => !v)} aria-label="Hướng dẫn cử chỉ" className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#8c8477] hover:text-[#e09f3e] hover:bg-[#2a2621]"><HelpCircle className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleToggleCollapse(true)} aria-label="Thu gọn thành thanh nút chính" className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2a2621]"><ChevronDown className="w-3.5 h-3.5" /></button>
              </div>
            </div>

            <div className="p-2 space-y-2">
              <div
                ref={padRef}
                onPointerDown={onPadDown}
                onPointerMove={onPadMove}
                onPointerUp={(e) => finishPadGesture(e.clientX, e.clientY)}
                onLostPointerCapture={() => { if (gestureRef.current) finishPadGesture(gestureRef.current.lastX, gestureRef.current.lastY); }}
                className={`h-16 rounded-xl border border-dashed flex flex-col items-center justify-center text-center touch-none cursor-pointer transition-colors ${dragHint ? 'border-[#e09f3e] bg-[#e09f3e]/16' : 'border-[#494238] bg-[#141311]/90 active:border-[#e09f3e]/65 active:bg-[#e09f3e]/10'}`}
              >
                <span className="font-mono text-[10px] text-[#e09f3e]">{dragHint ?? 'BÀN CỬ CHỈ'}</span>
                <span className="text-[10px] text-[#8c8477] px-1">{dragHint ? 'Thả tay' : 'Chạm · Vuốt 4 hướng'}</span>
              </div>

              {showHelp && (
                <div className="rounded-lg border border-[#353029] bg-[#141311] px-2 py-1.5 text-[10px] font-mono text-[#aba293] space-y-0.5 leading-snug">
                  <div>· 1 chạm / 2 ngón: Phát</div>
                  <div>· 2 chạm: Chấm mốc</div>
                  <div>· Vuốt ←/→: ±1 bar</div>
                  <div>· Vuốt ↑/↓: Section</div>
                  <div>· Giữ: Lặp phần</div>
                  <div>· 3 ngón: Tô vần</div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" onClick={onTogglePlay} className={`${actionBtn} border-[#e09f3e]/55 bg-[#e09f3e]/14 text-[#f0be71]`} aria-label={isPlaying ? 'Tạm dừng' : 'Phát beat'}>{isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}<span>{isPlaying ? 'Dừng' : 'Phát'}</span></button>
                <button type="button" onClick={onRestartLoop} className={`${actionBtn} ${hasLoop ? 'border-[#e09f3e]/55 bg-[#e09f3e]/14 text-[#f0be71]' : ''}`} aria-label="Quay lại đầu đoạn loop"><RotateCcw className="w-4 h-4" /><span>Đầu loop</span></button>
                <button type="button" onClick={() => onJumpBar(-1)} className={actionBtn} aria-label="Lùi 1 bar"><ChevronLeft className="w-4 h-4" /><span>-1B</span></button>
                <button type="button" onClick={() => onJumpBar(1)} className={actionBtn} aria-label="Tiến 1 bar"><ChevronRight className="w-4 h-4" /><span>+1B</span></button>
                <button type="button" onClick={onStampAndAdvance} className={actionBtn} aria-label="Chấm mốc câu"><Crosshair className="w-4 h-4" /><span>Mốc</span></button>
                <button type="button" onClick={onLoopSection} className={actionBtn} aria-label="Lặp section"><Repeat className="w-4 h-4" /><span>Lặp</span></button>
                <button type="button" onClick={onToggleLeftDrawer} className={`${actionBtn} ${leftDrawerOpen ? 'border-[#e09f3e]/70 bg-[#e09f3e]/16 text-[#f0be71]' : ''}`} aria-label="Mở thanh trái danh sách bài hát"><PanelLeft className="w-4 h-4" /><span>Bài hát</span></button>
                <button type="button" onClick={onToggleRightDrawer} className={`${actionBtn} ${rightDrawerOpen ? 'border-[#e09f3e]/70 bg-[#e09f3e]/16 text-[#f0be71]' : ''}`} aria-label="Mở công cụ bên phải"><PanelRight className="w-4 h-4" /><span>Công cụ</span></button>
                <button type="button" onClick={onToggleRhyme} className={`col-span-2 min-h-[38px] rounded-lg border border-[#353029] bg-[#141311]/95 hover:border-[#e09f3e]/60 active:scale-95 text-[#d7cfc0] flex items-center justify-center gap-1.5 text-[10px] font-mono transition-all ${rhymeHighlight ? 'border-[#81b29a]/60 bg-[#81b29a]/15 text-[#8fc2b1]' : ''}`} aria-label="Bật tắt tô vần"><Highlighter className="w-3.5 h-3.5" /><span>Vần {rhymeHighlight ? 'bật' : 'tắt'}</span></button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
