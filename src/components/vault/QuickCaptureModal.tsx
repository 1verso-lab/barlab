import { useState } from 'react';
import { Hash, Music2, Plus, X } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';

export function QuickCaptureModal() {
  const {
    quickCaptureOpen,
    setQuickCaptureOpen,
    songs,
    selectSong,
    addPunchline,
  } = useBarLabStore();

  const [text, setText] = useState('');
  const [tags, setTags] = useState('');

  if (!quickCaptureOpen) return null;

  const filteredSongs = text.trim()
    ? songs.filter((s) => s.title.toLowerCase().includes(text.trim().toLowerCase()))
    : songs.slice(0, 5);

  const handleSavePunchline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const tagList = tags
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    addPunchline(text, 'Quick capture (⌘K)', tagList);
    setText('');
    setTags('');
    setQuickCaptureOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-start justify-center pt-[14vh] px-4"
      onClick={() => setQuickCaptureOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-[#464037] bg-[#1c1a17] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#2c2822]">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#e09f3e]">
            Quick Capture · ⌘K
          </span>
          <button
            onClick={() => setQuickCaptureOpen(false)}
            className="text-[#8c8477] hover:text-[#efe9dc]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSavePunchline} className="p-3.5 space-y-2.5 border-b border-[#2c2822]">
          <input
            type="text"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Lưu nhanh 1 punchline hoặc gõ tên bài để mở..."
            className="w-full bg-[#141311] border border-[#332f29] focus:border-[#e09f3e]/60 rounded px-3 py-2 text-sm text-[#efe9dc] placeholder:text-[#6f685d]"
          />
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 flex-1 bg-[#141311] border border-[#2c2822] rounded px-2.5 py-1.5">
              <Hash className="w-3.5 h-3.5 text-[#6f685d]" />
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="tag: flex, wordplay, đêm..."
                className="w-full bg-transparent text-xs font-mono text-[#a0988a] placeholder:text-[#6f685d] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!text.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#e09f3e] font-mono text-xs disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Lưu vào Kho
            </button>
          </div>
        </form>

        <div className="p-2.5 max-h-56 overflow-y-auto space-y-1">
          <div className="px-2 py-1 font-mono text-[10px] text-[#6f685d] uppercase">
            Nhảy tới bài hát
          </div>
          {filteredSongs.map((song) => (
            <button
              key={song.id}
              onClick={() => {
                selectSong(song.id);
                setQuickCaptureOpen(false);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded hover:bg-[#24211c] text-left transition-colors"
            >
              <span className="flex items-center gap-2 text-xs text-[#efe9dc]">
                <Music2 className="w-3.5 h-3.5 text-[#8c8477]" />
                {song.title}
              </span>
              <span className="font-mono text-[10px] text-[#e09f3e]">{song.bpm} BPM</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
