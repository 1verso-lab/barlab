import {
  Cloud,
  CloudOff,
  Disc3,
  Download,
  Highlighter,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';

interface TopBarProps {
  onTapTempo: () => void;
  isPlaying: boolean;
}

export function TopBar({ onTapTempo, isPlaying }: TopBarProps) {
  const {
    songs,
    activeSongId,
    updateSongMeta,
    rhymeHighlight,
    toggleRhymeHighlight,
    setZenMode,
    leftOpen,
    rightOpen,
    setLeftOpen,
    setRightOpen,
    setActiveRightTab,
    setAuthModalOpen,
    setQuickCaptureOpen,
    workspaceMode,
    setWorkspaceMode,
    beats,
    user,
    syncStatus,
  } = useBarLabStore();

  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];

  return (
    <header className="h-13 shrink-0 border-b border-[#332f29] bg-[#181613]/95 backdrop-blur-sm px-3 flex items-center justify-between gap-2 select-none">
      {/* Trái: Nút sidebar + Logo cassette retro + Tên bài */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          onClick={() => setLeftOpen(!leftOpen)}
          className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded border border-transparent hover:border-[#332f29] hover:bg-[#23201c] text-[#a0988a] hover:text-[#efe9dc] transition-colors"
          title={leftOpen ? 'Ẩn cột trái' : 'Mở cột trái'}
        >
          {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
        </button>

        <div className="flex items-center gap-2 pr-2 border-r border-[#332f29] shrink-0">
          <div className="w-7 h-7 rounded border border-[#e09f3e]/50 bg-[#23201c] flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <rect x="2" y="5" width="20" height="14" rx="2" stroke="#efe9dc" strokeWidth="1.7" />
              <circle
                cx="8.5"
                cy="12"
                r="2.2"
                stroke="#e09f3e"
                strokeWidth="1.7"
                className={isPlaying ? 'origin-[8.5px_12px] animate-reel' : ''}
              />
              <circle
                cx="15.5"
                cy="12"
                r="2.2"
                stroke="#e09f3e"
                strokeWidth="1.7"
                className={isPlaying ? 'origin-[15.5px_12px] animate-reel' : ''}
              />
              <line x1="6" y1="16.5" x2="18" y2="16.5" stroke="#a0988a" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-mono font-semibold text-sm tracking-[0.14em] text-[#efe9dc] hidden sm:inline">
            BARLAB
          </span>
        </div>

        {/* Mode switcher: Kho Beat ↔ Phòng Viết */}
        <div className="flex items-center p-0.5 rounded-md border border-[#332f29] bg-[#141311] shrink-0 font-mono text-[10px]">
          <button
            onClick={() => setWorkspaceMode('beats')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors ${
              workspaceMode === 'beats'
                ? 'bg-[#25221d] text-[#e09f3e]'
                : 'text-[#8c8477] hover:text-[#efe9dc]'
            }`}
          >
            <Disc3 className="w-3 h-3" />
            <span className="hidden sm:inline">Kho Beat</span> ({beats.length})
          </button>
          <button
            onClick={() => setWorkspaceMode('studio')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors ${
              workspaceMode === 'studio'
                ? 'bg-[#25221d] text-[#e09f3e]'
                : 'text-[#8c8477] hover:text-[#efe9dc]'
            }`}
          >
            <PenLine className="w-3 h-3" />
            <span className="hidden sm:inline">Phòng Viết</span>
          </button>
          <button
            onClick={() => setWorkspaceMode('collab')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors ${
              workspaceMode === 'collab'
                ? 'bg-[#25221d] text-[#8fc2b1]'
                : 'text-[#8c8477] hover:text-[#efe9dc]'
            }`}
          >
            <Users className="w-3 h-3" />
            <span className="hidden sm:inline">Collab</span>
          </button>
        </div>

        {song && workspaceMode === 'studio' && (
          <input
            type="text"
            value={song.title}
            onChange={(e) => updateSongMeta(song.id, { title: e.target.value })}
            placeholder="Tên bài hát..."
            className="bg-transparent text-sm md:text-[15px] font-medium text-[#efe9dc] placeholder:text-[#6f685d] px-2 py-1 rounded border border-transparent hover:border-[#332f29] focus:border-[#e09f3e]/50 focus:bg-[#23201c] min-w-0 flex-1 max-w-[260px] transition-colors"
            aria-label="Tên bài hát"
          />
        )}

        {song && (
          <div className="hidden lg:flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] font-mono text-xs shrink-0">
            <span className="text-[#6f685d] text-[10px] tracking-wider">BPM</span>
            <input
              type="number"
              min={50}
              max={200}
              value={song.bpm}
              onChange={(e) =>
                updateSongMeta(song.id, {
                  bpm: Math.max(50, Math.min(200, Number(e.target.value) || 92)),
                })
              }
              className="w-11 bg-transparent text-center text-[#e09f3e] font-semibold focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              aria-label="BPM"
            />
            <button
              onClick={onTapTempo}
              className="px-1.5 py-0.5 text-[10px] rounded bg-[#2a2621] hover:bg-[#e09f3e]/20 text-[#a0988a] hover:text-[#e09f3e] border border-[#3a352e] transition-colors"
              title="Tap tempo (phím T)"
            >
              TAP
            </button>
          </div>
        )}
      </div>

      {/* Phải: Các công tắc nhanh */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => setQuickCaptureOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-8 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#464037] text-[#a0988a] hover:text-[#efe9dc] text-xs font-mono transition-colors"
          title="Tìm nhanh / Lưu Punchline (Ctrl+K)"
        >
          <span>⌘K</span>
        </button>

        <button
          onClick={toggleRhymeHighlight}
          className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded border text-xs font-mono transition-colors ${
            rhymeHighlight
              ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
              : 'border-[#332f29] bg-[#1f1c18] text-[#a0988a] hover:text-[#efe9dc]'
          }`}
          title="Bật/tắt tô màu vần (Ctrl+Shift+R)"
        >
          <Highlighter className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">VẦN {rhymeHighlight ? 'BẬT' : 'TẮT'}</span>
        </button>

        <button
          onClick={() => setZenMode(true)}
          className="inline-flex items-center justify-center w-8 h-8 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#464037] text-[#a0988a] hover:text-[#efe9dc] transition-colors"
          title="Chế độ Zen / Stage (đọc toàn màn hình)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => setActiveRightTab('export')}
          className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#464037] text-[#a0988a] hover:text-[#efe9dc] transition-colors"
          title="Xuất / Nhập file"
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => setAuthModalOpen(true)}
          className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded border text-xs font-mono transition-colors ${
            user
              ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#81b29a]'
              : 'border-[#332f29] bg-[#1f1c18] text-[#a0988a] hover:text-[#efe9dc]'
          }`}
          title="Đăng nhập & đồng bộ Cloudflare (D1 / KV / R2)"
        >
          {syncStatus === 'syncing' ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : user ? (
            <Cloud className="w-3.5 h-3.5" />
          ) : (
            <CloudOff className="w-3.5 h-3.5" />
          )}
          <span className="hidden lg:inline max-w-[110px] truncate">
            {user ? user.handle : 'Cloud'}
          </span>
        </button>

        <button
          onClick={() => setRightOpen(!rightOpen)}
          className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded border border-transparent hover:border-[#332f29] hover:bg-[#23201c] text-[#a0988a] hover:text-[#efe9dc] transition-colors"
          title={rightOpen ? 'Ẩn cột phải' : 'Mở cột phải'}
        >
          {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
