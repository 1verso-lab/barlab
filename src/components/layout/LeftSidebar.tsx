import { useMemo, useState } from 'react';
import { Copy, CornerDownLeft, Disc3, Hash, Music2, Plus, Search, Trash2 } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';
import { countLineSyllables } from '../../lib/syllableCounter';
import { BeatVaultPanel } from '../vault/BeatVaultPanel';

interface LeftSidebarProps {
  onSelectSongMobile?: () => void;
}

export function LeftSidebar({ onSelectSongMobile }: LeftSidebarProps) {
  const {
    songs,
    activeSongId,
    punchlines,
    beats,
    selectSong,
    createSong,
    duplicateSong,
    deleteSong,
    addPunchline,
    deletePunchline,
    insertPunchlineToSong,
  } = useBarLabStore();

  const [tab, setTab] = useState<'songs' | 'vault' | 'beats'>('songs');
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [newPlText, setNewPlText] = useState('');
  const [newPlTags, setNewPlTags] = useState('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    punchlines.forEach((p) => p.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [punchlines]);

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.mood.toLowerCase().includes(q),
    );
  }, [songs, search]);

  const filteredPunchlines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return punchlines.filter((p) => {
      if (selectedTag && !p.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        p.text.toLowerCase().includes(q) ||
        p.note.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [punchlines, search, selectedTag]);

  const handleAddPunchline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlText.trim()) return;
    const tags = newPlTags
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    addPunchline(newPlText, '', tags);
    setNewPlText('');
    setNewPlTags('');
  };

  return (
    <aside className="flex flex-col h-full bg-[#191714] border-r border-[#332f29]">
      {/* Tab switcher: Bài | Kho | Beat */}
      <div className="grid grid-cols-3 border-b border-[#332f29] shrink-0">
        <button
          onClick={() => setTab('songs')}
          className={`py-2.5 text-[10px] font-mono tracking-wider uppercase border-b-2 transition-colors flex items-center justify-center gap-1 ${
            tab === 'songs'
              ? 'border-[#e09f3e] text-[#efe9dc] bg-[#211e1a]'
              : 'border-transparent text-[#8c8477] hover:text-[#efe9dc]'
          }`}
        >
          <Music2 className="w-3 h-3" />
          Bài ({songs.length})
        </button>
        <button
          onClick={() => setTab('vault')}
          className={`py-2.5 text-[10px] font-mono tracking-wider uppercase border-b-2 transition-colors flex items-center justify-center gap-1 ${
            tab === 'vault'
              ? 'border-[#e09f3e] text-[#efe9dc] bg-[#211e1a]'
              : 'border-transparent text-[#8c8477] hover:text-[#efe9dc]'
          }`}
        >
          <Hash className="w-3 h-3" />
          Kho ({punchlines.length})
        </button>
        <button
          onClick={() => setTab('beats')}
          className={`py-2.5 text-[10px] font-mono tracking-wider uppercase border-b-2 transition-colors flex items-center justify-center gap-1 ${
            tab === 'beats'
              ? 'border-[#e09f3e] text-[#efe9dc] bg-[#211e1a]'
              : 'border-transparent text-[#8c8477] hover:text-[#efe9dc]'
          }`}
        >
          <Disc3 className="w-3 h-3" />
          Beat ({beats.length})
        </button>
      </div>

      {/* Tìm kiếm */}
      {tab !== 'beats' && (
        <div className="p-2.5 border-b border-[#332f29] shrink-0">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#141311] border border-[#2c2822]">
            <Search className="w-3.5 h-3.5 text-[#6f685d] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'songs' ? 'Tìm bài hát...' : 'Tìm câu lẻ, tag...'}
              className="w-full bg-transparent text-xs text-[#efe9dc] placeholder:text-[#6f685d] focus:outline-none"
            />
          </div>
        </div>
      )}

      {tab === 'beats' ? (
        <BeatVaultPanel onAttachMobile={onSelectSongMobile} />
      ) : tab === 'songs' ? (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          <button
            onClick={() => {
              createSong();
              onSelectSongMobile?.();
            }}
            className="w-full py-2 px-3 rounded border border-dashed border-[#464037] hover:border-[#e09f3e]/60 bg-[#1f1c18] hover:bg-[#e09f3e]/10 text-[#e09f3e] text-xs font-mono flex items-center justify-center gap-1.5 transition-colors mb-2"
          >
            <Plus className="w-3.5 h-3.5" />
            BẢN NHÁP MỚI
          </button>

          {filteredSongs.map((song) => {
            const isActive = song.id === activeSongId;
            const totalLines = song.blocks.reduce(
              (acc, b) => acc + b.lines.filter((l) => (l.takes[l.activeTakeIndex]?.text ?? '').trim()).length,
              0,
            );
            const totalSyll = song.blocks.reduce(
              (acc, b) =>
                acc +
                b.lines.reduce((la, l) => la + countLineSyllables(l.takes[l.activeTakeIndex]?.text ?? ''), 0),
              0,
            );

            return (
              <div
                key={song.id}
                onClick={() => {
                  selectSong(song.id);
                  onSelectSongMobile?.();
                }}
                className={`group rounded border p-2.5 cursor-pointer transition-colors ${
                  isActive
                    ? 'border-[#e09f3e]/60 bg-[#24201b]'
                    : 'border-[#2c2822] bg-[#1c1a17] hover:border-[#3f3a32]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className={`text-sm font-medium truncate ${isActive ? 'text-[#efe9dc]' : 'text-[#d3cbbd]'}`}>
                      {song.title || 'Chưa đặt tên'}
                    </div>
                    <div className="flex items-center gap-2 mt-1 font-mono text-[10px] text-[#8c8477]">
                      <span className="text-[#e09f3e]/90">{song.bpm} BPM</span>
                      <span>·</span>
                      <span>{totalLines} câu</span>
                      <span>·</span>
                      <span>{totalSyll} âm</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateSong(song.id);
                      }}
                      className="p-1 rounded hover:bg-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                      title="Nhân bản"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSong(song.id);
                      }}
                      className="p-1 rounded hover:bg-[#d1603d]/20 text-[#a0988a] hover:text-[#d1603d]"
                      title="Xóa bài"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2.5">
          {/* Thêm nhanh punchline */}
          <form onSubmit={handleAddPunchline} className="space-y-1.5 p-2 rounded border border-[#332f29] bg-[#141311]">
            <textarea
              value={newPlText}
              onChange={(e) => setNewPlText(e.target.value)}
              rows={2}
              placeholder="Quăng nhanh câu lẻ / punchline..."
              className="w-full bg-transparent text-xs text-[#efe9dc] placeholder:text-[#6f685d] resize-none focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newPlTags}
                onChange={(e) => setNewPlTags(e.target.value)}
                placeholder="#flex #wordplay"
                className="flex-1 min-w-0 bg-[#1c1a17] border border-[#2c2822] rounded px-2 py-1 text-[11px] font-mono text-[#a0988a] placeholder:text-[#6f685d] focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 border border-[#e09f3e]/50 text-[#e09f3e] text-[11px] font-mono shrink-0"
              >
                LƯU
              </button>
            </div>
          </form>

          {/* Lọc theo tag */}
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setSelectedTag(null)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors ${
                  selectedTag === null
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
              >
                tất cả
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors ${
                    selectedTag === tag
                      ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                      : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {/* Danh sách punchlines */}
          <div className="space-y-2">
            {filteredPunchlines.map((p) => (
              <div
                key={p.id}
                className="group rounded border border-[#2c2822] bg-[#1c1a17] hover:border-[#464037] p-2.5 transition-colors"
              >
                <p className="text-xs leading-relaxed text-[#efe9dc]">{p.text}</p>
                {p.note && <p className="text-[11px] text-[#8c8477] mt-1 italic">{p.note}</p>}
                <div className="flex items-center justify-between gap-2 mt-2">
                  <div className="flex flex-wrap gap-1">
                    {p.tags.map((t) => (
                      <span key={t} className="text-[10px] font-mono text-[#a0988a]">
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        insertPunchlineToSong(p);
                        onSelectSongMobile?.();
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/15 hover:bg-[#6c9a8b]/25 text-[#81b29a] text-[10px] font-mono"
                      title="Chèn vào bài đang viết"
                    >
                      <CornerDownLeft className="w-2.5 h-2.5" />
                      Chèn
                    </button>
                    <button
                      onClick={() => deletePunchline(p.id)}
                      className="p-1 rounded hover:bg-[#d1603d]/20 text-[#6f685d] hover:text-[#d1603d]"
                      title="Xóa"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {filteredPunchlines.length === 0 && (
              <p className="text-xs text-[#6f685d] text-center py-6">Chưa có câu nào khớp bộ lọc.</p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
