import { useState } from 'react';
import { Disc3, Hash, Music2, Plus, Search, Users, X } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';

export function QuickCaptureModal() {
  const {
    quickCaptureOpen,
    setQuickCaptureOpen,
    songs,
    selectSong,
    addPunchline,
    setWorkspaceMode,
  } = useBarLabStore();

  const [text, setText] = useState('');
  const [tags, setTags] = useState('');

  if (!quickCaptureOpen) return null;

  const filteredSongs = text.trim()
    ? songs.filter((s) => s.title.toLowerCase().includes(text.trim().toLowerCase()))
    : songs.slice(0, 6);

  const handleSavePunchline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const tagList = tags
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    addPunchline(text, 'Lưu nhanh (Ctrl+K)', tagList);
    setText('');
    setTags('');
    setQuickCaptureOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setQuickCaptureOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#494238] bg-[#1b1915] shadow-[0_28px_80px_rgba(0,0,0,0.72)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2e2922]">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#e2a241]" />
            <span className="font-display text-base font-medium text-[#f3ede0]">
              Tìm &amp; Lưu nhanh
            </span>
          </div>
          <button
            onClick={() => setQuickCaptureOpen(false)}
            className="p-1 rounded-lg text-[#9a9183] hover:text-[#f3ede0] hover:bg-[#2a2620]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSavePunchline} className="p-4 space-y-3 border-b border-[#2e2922]">
          <input
            type="text"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Quăng nhanh 1 câu punchline hoặc gõ tên bài hát để nhảy tới..."
            className="w-full bg-[#13120f] border border-[#38322a] focus:border-[#e2a241]/70 rounded-xl px-3.5 py-2.5 text-[15px] text-[#f3ede0] placeholder:text-[#756d61]"
          />
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 flex-1 bg-[#13120f] border border-[#2e2922] rounded-lg px-3 py-2">
              <Hash className="w-3.5 h-3.5 text-[#756d61]" />
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Gắn tag: flex, wordplay, đêm..."
                className="w-full bg-transparent text-xs text-[#aba293] placeholder:text-[#756d61] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!text.trim()}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Lưu vào Kho
            </button>
          </div>
        </form>

        {/* Chuyển nhanh không gian */}
        <div className="px-4 py-2.5 border-b border-[#2a2620] flex items-center gap-2">
          <span className="text-[11px] font-mono text-[#756d61] uppercase">Đi tới:</span>
          <button
            onClick={() => {
              setWorkspaceMode('beats');
              setQuickCaptureOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#353029] bg-[#151310] hover:border-[#e2a241]/50 text-xs text-[#d8d0c2]"
          >
            <Disc3 className="w-3.5 h-3.5 text-[#e2a241]" />
            Kho Beat
          </button>
          <button
            onClick={() => {
              setWorkspaceMode('collab');
              setQuickCaptureOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#353029] bg-[#151310] hover:border-[#6f9e8e]/60 text-xs text-[#d8d0c2]"
          >
            <Users className="w-3.5 h-3.5 text-[#8fc2b1]" />
            Collab
          </button>
        </div>

        <div className="p-3 max-h-64 overflow-y-auto space-y-1">
          <div className="px-2.5 py-1 font-mono text-[11px] text-[#756d61] uppercase">
            Bài hát của bạn
          </div>
          {filteredSongs.map((song) => (
            <button
              key={song.id}
              onClick={() => {
                selectSong(song.id);
                setWorkspaceMode('studio');
                setQuickCaptureOpen(false);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-[#26221c] text-left transition-colors"
            >
              <span className="flex items-center gap-2.5 text-sm text-[#f3ede0]">
                <Music2 className="w-4 h-4 text-[#9a9183]" />
                {song.title}
              </span>
              <span className="font-mono text-xs text-[#e2a241]">{song.bpm} BPM</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
