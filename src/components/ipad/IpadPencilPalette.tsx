import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  GripHorizontal,
  HelpCircle,
  Highlighter,
  MoveHorizontal,
  Pause,
  PenTool,
  Play,
  Repeat,
  SlidersHorizontal,
  Hand,
} from 'lucide-react';

interface IpadPencilPaletteProps {
  isPlaying: boolean;
  rhymeHighlight: boolean;
  pencilActive: boolean;
  inkOpen: boolean;
  rightDrawerOpen: boolean;
  feedback: string | null;
  onFeedback: (msg: string) => void;
  onTogglePlay: () => void;
  onJumpBar: (deltaBars: number) => void;
  onJumpSection: (dir: -1 | 1) => void;
  onTapTempo: () => void;
  onStampAndAdvance: () => void;
  onLoopSection: () => void;
  onToggleRhyme: () => void;
  onToggleInk: () => void;
  onToggleRightDrawer: () => void;
}

const PALETTE_WIDTH = 228;
const SAFE_MARGIN = 12;

export function IpadPencilPalette({
  isPlaying,
  rhymeHighlight,
  pencilActive,
  inkOpen,
  rightDrawerOpen,
  feedback,
  onFeedback,
  onTogglePlay,
  onJumpBar,
  onJumpSection,
  onTapTempo,
  onStampAndAdvance,
  onLoopSection,
  onToggleRhyme,
  onToggleInk,
  onToggleRightDrawer,
}: IpadPencilPaletteProps) {
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startMs: number;
    longPressTimer: number | null;
    longPressed: boolean;
  } | null>(null);
  const lastTapMsRef = useRef(0);
  const singleTapTimerRef = useRef<number | null>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dockSide, setDockSide] = useState<'left' | 'right'>('right');
  const [liveMsg, setLiveMsg] = useState('');
  const [pos, setPos] = useState<{ left: number; top: number }>(() => {
    if (typeof window === 'undefined') return { left: SAFE_MARGIN, top: 96 };
    return {
      left: Math.max(SAFE_MARGIN, window.innerWidth - PALETTE_WIDTH - 16),
      top: Math.max(76, Math.round(window.innerHeight * 0.24)),
    };
  });

  const clampPosition = useCallback((left: number, top: number) => {
    const h = paletteRef.current?.offsetHeight ?? 280;
    const w = paletteRef.current?.offsetWidth ?? PALETTE_WIDTH;
    const maxLeft = Math.max(SAFE_MARGIN, window.innerWidth - w - SAFE_MARGIN);
    const maxTop = Math.max(60, window.innerHeight - h - SAFE_MARGIN);
    return {
      left: Math.max(SAFE_MARGIN, Math.min(left, maxLeft)),
      top: Math.max(60, Math.min(top, maxTop)),
    };
  }, []);

  useEffect(() => {
    const onResize = () => setPos((prev) => clampPosition(prev.left, prev.top));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampPosition]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) window.clearTimeout(singleTapTimerRef.current);
      if (gestureRef.current?.longPressTimer != null) window.clearTimeout(gestureRef.current.longPressTimer);
    };
  }, []);

  const announce = (msg: string) => {
    setLiveMsg(msg);
    window.setTimeout(() => setLiveMsg(''), 1000);
  };

  const handleDockFlip = () => {
    const nextSide = dockSide === 'right' ? 'left' : 'right';
    const w = paletteRef.current?.offsetWidth ?? PALETTE_WIDTH;
    const targetLeft = nextSide === 'left' ? 16 : window.innerWidth - w - 16;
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
  };

  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = 15;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPos((p) => clampPosition(p.left - step, p.top)); announce('Palette moved left'); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setPos((p) => clampPosition(p.left + step, p.top)); announce('Palette moved right'); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPos((p) => clampPosition(p.left, p.top - step)); announce('Palette moved up'); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setPos((p) => clampPosition(p.left, p.top + step)); announce('Palette moved down'); }
  };

  const onPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const timer = window.setTimeout(() => {
      if (!gestureRef.current) return;
      gestureRef.current.longPressed = true;
      onLoopSection();
      onFeedback('Lặp phần · nhấn giữ');
    }, 350);
    gestureRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startMs: performance.now(),
      longPressTimer: timer,
      longPressed: false,
    };
  };

  const onPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.longPressed || g.longPressTimer == null) return;
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 12) {
      window.clearTimeout(g.longPressTimer);
      g.longPressTimer = null;
    }
  };

  const onPadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g) return;
    if (g.longPressTimer != null) window.clearTimeout(g.longPressTimer);
    if (g.longPressed) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX >= 32 || absY >= 32) {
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
    if (now - lastTapMsRef.current < 280) {
      lastTapMsRef.current = 0;
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      onStampAndAdvance();
      onFeedback('Chấm mốc · 2 chạm');
      return;
    }

    lastTapMsRef.current = now;
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      onTogglePlay();
      onFeedback(isPlaying ? 'Tạm dừng' : 'Phát beat');
    }, 220);
  };

  const actionBtn =
    'min-h-[44px] min-w-[44px] rounded-lg border border-[#353029] bg-[#141311]/95 hover:border-[#e09f3e]/60 active:scale-95 text-[#d7cfc0] flex flex-col items-center justify-center gap-0.5 text-[10px] font-mono transition-all';

  return (
    <>
      <div className="sr-only" aria-live="polite">{liveMsg}</div>
      <div
        ref={paletteRef}
        style={{ left: pos.left, top: pos.top, width: collapsed ? 172 : PALETTE_WIDTH }}
        className="fixed z-40 rounded-2xl border border-[#494238] bg-[#1b1915]/95 backdrop-blur-md shadow-[0_18px_42px_rgba(0,0,0,0.55)] ipad-no-select"
      >
        {feedback && (
          <div className="absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-full border border-[#e09f3e]/55 bg-[#191714]/95 text-[#f0be71] font-mono text-[10px] shadow-lg pointer-events-none">
            {feedback}
          </div>
        )}

        <div className="flex items-center justify-between gap-1 px-2 py-1.5 border-b border-[#2e2923]">
          <button
            ref={handleRef}
            type="button"
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            onLostPointerCapture={onDragEnd}
            onKeyDown={onHandleKeyDown}
            aria-label="Kéo thanh Apple Pencil. Dùng phím mũi tên để di chuyển."
            className={`min-h-[34px] min-w-[34px] flex items-center gap-1 px-1.5 rounded-lg touch-none text-[#a0988a] hover:text-[#efe9dc] hover:bg-[#2a2621] ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <GripHorizontal className="w-4 h-4" />
            <span className={`font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${pencilActive ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]' : 'border-[#332f29] text-[#756d61]'}`}>
              Pencil
            </span>
          </button>

          <div className="flex items-center gap-0.5">
            <button type="button" onClick={handleDockFlip} aria-label="Đổi bên trái hoặc phải" title="Đổi tay Trái / Phải" className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2a2621]">
              <MoveHorizontal className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setShowHelp((v) => !v)} aria-label="Hướng dẫn cử chỉ" className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[#8c8477] hover:text-[#e09f3e] hover:bg-[#2a2621]">
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Mở rộng bảng Pencil' : 'Thu gọn bảng Pencil'} className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2a2621]">
              {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="p-2 space-y-2">
            {/* Gesture Trackpad chuyên cho Apple Pencil */}
            <div
              onPointerDown={onPadDown}
              onPointerMove={onPadMove}
              onPointerUp={onPadUp}
              onPointerCancel={() => { if (gestureRef.current?.longPressTimer != null) window.clearTimeout(gestureRef.current.longPressTimer); gestureRef.current = null; }}
              className="h-16 rounded-xl border border-dashed border-[#494238] bg-[#141311]/90 flex flex-col items-center justify-center text-center touch-none cursor-pointer active:border-[#e09f3e]/65 active:bg-[#e09f3e]/10 transition-colors"
            >
              <span className="font-mono text-[10px] text-[#e09f3e]">BÀN CỬ CHỈ PENCIL</span>
              <span className="text-[10px] text-[#8c8477]">1 chạm: Phát · 2 chạm: Mốc · Vuốt</span>
            </div>

            {showHelp && (
              <div className="rounded-lg border border-[#353029] bg-[#141311] px-2.5 py-2 text-[10px] font-mono text-[#aba293] space-y-0.5 leading-relaxed">
                <div>· 1 chạm / 2 ngón: Play / Pause</div>
                <div>· 2 chạm nhanh: Chấm mốc câu</div>
                <div>· Vuốt ←/→: Lùi / Tiến 1 bar</div>
                <div>· Vuốt ↑/↓: Section trước / sau</div>
                <div>· Nhấn giữ: Lặp phần đang nghe</div>
                <div>· 3 ngón: Bật / Tắt tô vần</div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" onClick={() => onJumpBar(-1)} className={actionBtn} aria-label="Lùi 1 bar"><ChevronLeft className="w-4 h-4" /><span>-1B</span></button>
              <button type="button" onClick={onTogglePlay} className={`${actionBtn} border-[#e09f3e]/55 bg-[#e09f3e]/14 text-[#f0be71]`} aria-label={isPlaying ? 'Tạm dừng' : 'Phát beat'}>{isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}<span>{isPlaying ? 'Dừng' : 'Phát'}</span></button>
              <button type="button" onClick={() => onJumpBar(1)} className={actionBtn} aria-label="Tiến 1 bar"><ChevronRight className="w-4 h-4" /><span>+1B</span></button>
              <button type="button" onClick={onTapTempo} className={actionBtn} aria-label="Gõ nhịp"><Hand className="w-4 h-4" /><span>Nhịp</span></button>
              <button type="button" onClick={onStampAndAdvance} className={actionBtn} aria-label="Chấm mốc câu"><Crosshair className="w-4 h-4" /><span>Mốc</span></button>
              <button type="button" onClick={onLoopSection} className={actionBtn} aria-label="Lặp section"><Repeat className="w-4 h-4" /><span>Lặp</span></button>
              <button type="button" onClick={onToggleRhyme} className={`${actionBtn} ${rhymeHighlight ? 'border-[#81b29a]/60 bg-[#81b29a]/15 text-[#8fc2b1]' : ''}`} aria-label="Bật tắt tô vần"><Highlighter className="w-4 h-4" /><span>Vần</span></button>
              <button type="button" onClick={onToggleInk} className={`${actionBtn} ${inkOpen ? 'border-[#e09f3e]/70 bg-[#e09f3e]/18 text-[#e09f3e]' : ''}`} aria-label="Mở Sổ Bút viết tay"><PenTool className="w-4 h-4" /><span>Sổ Bút</span></button>
              <button type="button" onClick={onToggleRightDrawer} className={`${actionBtn} ${rightDrawerOpen ? 'border-[#e09f3e]/60 bg-[#e09f3e]/14 text-[#f0be71]' : ''}`} aria-label="Mở công cụ"><SlidersHorizontal className="w-4 h-4" /><span>Công cụ</span></button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
