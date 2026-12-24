import { useEffect, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus, X } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';

export function ZenStageMode() {
  const { zenMode, setZenMode, songs, activeSongId } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];

  const [fontSize, setFontSize] = useState(28);
  const [autoScroll, setAutoScroll] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!zenMode || !autoScroll || !scrollRef.current) return;
    const speedPxPerTick = Math.max(0.6, (song?.bpm ?? 92) / 90);
    const id = window.setInterval(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop += speedPxPerTick;
      }
    }, 30);
    return () => window.clearInterval(id);
  }, [zenMode, autoScroll, song?.bpm]);

  if (!zenMode || !song) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0f0e0c] text-[#f3ede0] flex flex-col">
      {/* Thanh điều khiển nổi gọn */}
      <div className="h-14 shrink-0 border-b border-[#25221d] px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-xs text-[#e09f3e] tracking-widest uppercase">
            STAGE MODE
          </span>
          <span className="text-sm text-[#a0988a] truncate">{song.title}</span>
          <span className="font-mono text-xs text-[#6f685d] hidden sm:inline">
            {song.bpm} BPM
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setFontSize((s) => Math.max(18, s - 4))}
            className="p-1.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
            title="Giảm cỡ chữ"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-xs text-[#a0988a] w-8 text-center">{fontSize}</span>
          <button
            onClick={() => setFontSize((s) => Math.min(52, s + 4))}
            className="p-1.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
            title="Tăng cỡ chữ"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setAutoScroll((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-mono text-xs ${
              autoScroll
                ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                : 'border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]'
            }`}
          >
            {autoScroll ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            AUTO SCROLL
          </button>

          <button
            onClick={() => setZenMode(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] font-mono text-xs"
            title="Thoát (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            ESC
          </button>
        </div>
      </div>

      {/* Vùng lời phóng lớn */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-12">
        <div className="max-w-3xl mx-auto space-y-12 pb-[40vh]">
          {song.blocks.map((block) => (
            <section key={block.id} className="space-y-4">
              <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#e09f3e]/80">
                [{block.label}]
              </div>
              <div className="space-y-3">
                {block.lines.map((line) => {
                  const text = line.takes[line.activeTakeIndex]?.text ?? '';
                  if (!text.trim()) return null;
                  return (
                    <p
                      key={line.id}
                      style={{ fontSize: `${fontSize}px` }}
                      className="leading-[1.45] font-medium tracking-[-0.01em] text-[#f3ede0]"
                    >
                      {text}
                    </p>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
