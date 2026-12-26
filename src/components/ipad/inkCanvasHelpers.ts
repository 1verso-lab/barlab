export type PaperStyle = 'ruled' | 'dot' | 'blank';

export interface InkPoint {
  x: number;
  y: number;
  p: number;
}

export interface InkStroke {
  tool: 'pen' | 'highlighter';
  color: string;
  size: number;
  points: InkPoint[];
}

function distToSegment(px: number, py: number, a: InkPoint, b: InkPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export function strokeHit(stroke: InkStroke, x: number, y: number, radius: number): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) return Math.hypot(x - pts[0].x, y - pts[0].y) <= radius;
  for (let i = 1; i < pts.length; i++) {
    if (distToSegment(x, y, pts[i - 1], pts[i]) <= radius) return true;
  }
  return false;
}

export function drawPaper(ctx: CanvasRenderingContext2D, w: number, h: number, style: PaperStyle) {
  ctx.fillStyle = '#171512';
  ctx.fillRect(0, 0, w, h);
  if (style === 'blank') return;

  if (style === 'ruled') {
    ctx.strokeStyle = 'rgba(243, 237, 224, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 38; y < h; y += 34) {
      ctx.moveTo(16, y);
      ctx.lineTo(w - 16, y);
    }
    ctx.stroke();
    return;
  }

  ctx.fillStyle = 'rgba(243, 237, 224, 0.14)';
  for (let y = 24; y < h; y += 26) {
    for (let x = 24; x < w; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: InkStroke) {
  const pts = stroke.points;
  if (pts.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.globalAlpha = stroke.tool === 'highlighter' ? 0.28 : 0.96;

  if (pts.length === 1) {
    const r = Math.max(0.9, stroke.size * (0.65 + pts[0].p * 0.55) * 0.5);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (stroke.tool === 'highlighter') {
    ctx.lineWidth = stroke.size;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Bút thường: nội suy mượt bậc 2 kèm độ dày theo lực nhấn Apple Pencil
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const pressure = (prev.p + cur.p) * 0.5;
    ctx.lineWidth = Math.max(0.9, stroke.size * (0.45 + pressure * 1.15));
    const mx = (prev.x + cur.x) * 0.5;
    const my = (prev.y + cur.y) * 0.5;
    ctx.beginPath();
    ctx.moveTo(
      i === 1 ? prev.x : (pts[i - 2].x + prev.x) * 0.5,
      i === 1 ? prev.y : (pts[i - 2].y + prev.y) * 0.5,
    );
    ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
    ctx.stroke();
  }
  ctx.restore();
}
