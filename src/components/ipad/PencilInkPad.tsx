import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Grid, Highlighter, PenTool, Redo2, Trash2, Undo2, X } from 'lucide-react';
import { loadJson, saveJson } from '../../lib/storage';
import {
  drawPaper,
  drawStroke,
  strokeHit,
  type InkPoint,
  type InkStroke,
  type PaperStyle,
} from './inkCanvasHelpers';

type InkTool = 'pen' | 'highlighter' | 'eraser';

const INK_COLORS = [
  { hex: '#f3ede0', label: 'Kem' },
  { hex: '#e09f3e', label: 'Hổ phách' },
  { hex: '#e07a5f', label: 'Đất nung' },
  { hex: '#81b29a', label: 'Xanh rêu' },
] as const;

const PAPER_LABELS: Record<PaperStyle, string> = {
  ruled: 'Dòng kẻ',
  dot: 'Chấm lưới',
  blank: 'Trơn',
};

interface PencilInkPadProps {
  songId: string;
  songTitle?: string;
  pencilActive: boolean;
  onClose: () => void;
}

export function PencilInkPad({ songId, songTitle, pencilActive, onClose }: PencilInkPadProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<InkStroke[]>([]);
  const redoRef = useRef<InkStroke[]>([]);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [tool, setTool] = useState<InkTool>('pen');
  const [color, setColor] = useState<string>(INK_COLORS[0].hex);
  const [paper, setPaper] = useState<PaperStyle>('ruled');
  const [palmOnly, setPalmOnly] = useState<boolean>(pencilActive);
  const [historyMeta, setHistoryMeta] = useState({ undo: 0, redo: 0 });
  const [savedNotice, setSavedNotice] = useState(false);

  const syncHistoryMeta = () => {
    setHistoryMeta({ undo: strokesRef.current.length, redo: redoRef.current.length });
  };

  const renderAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaper(ctx, w, h, paper);
    for (const s of strokesRef.current) drawStroke(ctx, s);
    if (activeStrokeRef.current) drawStroke(ctx, activeStrokeRef.current);
    ctx.restore();
  }, [paper]);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void saveJson(`barlab_ink_${songId}`, strokesRef.current).then(() => {
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 900);
      });
    }, 450);
  }, [songId]);

  useEffect(() => {
    let alive = true;
    strokesRef.current = [];
    redoRef.current = [];
    syncHistoryMeta();
    void loadJson<InkStroke[]>(`barlab_ink_${songId}`).then((loaded) => {
      if (!alive || !Array.isArray(loaded)) return;
      strokesRef.current = loaded;
      syncHistoryMeta();
      renderAll();
    });
    return () => {
      alive = false;
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, [songId, renderAll]);

  useEffect(() => {
    const host = containerRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      renderAll();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    return () => ro.disconnect();
  }, [renderAll]);

  useEffect(() => {
    renderAll();
  }, [paper, renderAll]);

  const toCanvasPoint = (e: PointerEvent): InkPoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, p: e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5 };
  };

  const eraseAt = (x: number, y: number) => {
    const before = strokesRef.current.length;
    strokesRef.current = strokesRef.current.filter((s) => !strokeHit(s, x, y, 18));
    if (strokesRef.current.length !== before) {
      syncHistoryMeta();
      renderAll();
      scheduleSave();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen' && !palmOnly) setPalmOnly(true);
    if (palmOnly && e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasPoint(e.nativeEvent);
    if (tool === 'eraser') {
      eraseAt(pt.x, pt.y);
      return;
    }
    redoRef.current = [];
    activeStrokeRef.current = { tool, color, size: tool === 'highlighter' ? 16 : 2.2, points: [pt] };
    renderAll();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (palmOnly && e.pointerType === 'touch') return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    if (tool === 'eraser') {
      for (const ev of events) {
        const pt = toCanvasPoint(ev);
        eraseAt(pt.x, pt.y);
      }
      return;
    }
    if (!activeStrokeRef.current) return;
    for (const ev of events) activeStrokeRef.current.points.push(toCanvasPoint(ev));
    renderAll();
  };

  const handlePointerUp = () => {
    if (!activeStrokeRef.current) return;
    strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    activeStrokeRef.current = null;
    syncHistoryMeta();
    renderAll();
    scheduleSave();
  };

  const handleUndo = () => {
    const last = strokesRef.current[strokesRef.current.length - 1];
    if (!last) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    redoRef.current = [...redoRef.current, last];
    syncHistoryMeta();
    renderAll();
    scheduleSave();
  };

  const handleRedo = () => {
    const next = redoRef.current[redoRef.current.length - 1];
    if (!next) return;
    redoRef.current = redoRef.current.slice(0, -1);
    strokesRef.current = [...strokesRef.current, next];
    syncHistoryMeta();
    renderAll();
    scheduleSave();
  };

  const handleClear = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = [];
    redoRef.current = [];
    syncHistoryMeta();
    renderAll();
    scheduleSave();
  };

  const cyclePaper = () => setPaper((p) => (p === 'ruled' ? 'dot' : p === 'dot' ? 'blank' : 'ruled'));

  return (
    <aside className="h-full flex flex-col bg-[#171512] border-l border-[#332f29] ipad-no-select">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#2e2923] bg-[#1e1b17]">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#e09f3e]">
            Sổ Bút Apple Pencil
          </div>
          <div className="text-xs text-[#aba293] truncate">
            {songTitle || 'Bản nháp'} {savedNotice ? '· Đã lưu' : ''}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPalmOnly((v) => !v)}
            className={`px-2 py-1 min-h-[36px] rounded-md border font-mono text-[10px] transition-colors ${
              palmOnly
                ? 'border-[#e09f3e]/60 bg-[#e09f3e]/16 text-[#f0be71]'
                : 'border-[#3a342c] bg-[#141311] text-[#8c8477]'
            }`}
            title="Chống tì tay: khi bật chỉ nhận Apple Pencil, bỏ qua ngón tay/lòng bàn tay"
          >
            {palmOnly ? 'Chỉ bút' : 'Bút+Tay'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Sổ Bút"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2a2621]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#28241f] bg-[#1a1815]">
        <div className="flex items-center gap-1">
          {([
            { id: 'pen', icon: PenTool, label: 'Bút' },
            { id: 'highlighter', icon: Highlighter, label: 'Dạ quang' },
            { id: 'eraser', icon: Eraser, label: 'Tẩy nét' },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                onClick={() => setTool(item.id)}
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md border ${
                  active
                    ? 'border-[#e09f3e]/70 bg-[#e09f3e]/18 text-[#e09f3e]'
                    : 'border-[#332f29] bg-[#141311] text-[#a0988a]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
          <div className="flex items-center gap-1 pl-1">
            {INK_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                aria-label={`Màu ${c.label}`}
                onClick={() => {
                  setColor(c.hex);
                  if (tool === 'eraser') setTool('pen');
                }}
                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                  color === c.hex && tool !== 'eraser' ? 'border-[#efe9dc] scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={cyclePaper} aria-label="Đổi nền giấy" title={`Nền: ${PAPER_LABELS[paper]}`} className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded border border-[#332f29] bg-[#141311] text-[#a0988a]">
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={handleUndo} disabled={historyMeta.undo === 0} aria-label="Hoàn tác" className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded border border-[#332f29] bg-[#141311] text-[#a0988a] disabled:opacity-30">
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={handleRedo} disabled={historyMeta.redo === 0} aria-label="Làm lại" className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded border border-[#332f29] bg-[#141311] text-[#a0988a] disabled:opacity-30">
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={handleClear} disabled={historyMeta.undo === 0} aria-label="Xóa trang" className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded border border-[#332f29] bg-[#141311] text-[#a0988a] hover:text-[#e07a5f] disabled:opacity-30">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="flex-1 min-h-0 relative overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full block touch-none cursor-crosshair"
        />
      </div>
    </aside>
  );
}
