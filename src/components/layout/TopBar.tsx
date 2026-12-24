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
  Search,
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
    <header className="h-14 shrink-0 border-b border-[#322d26] bg-[#171512]/96 backdrop-blur-sm px-3.5 flex items-center justify-between gap-2.5 select-none">
      {/* Trái: Sidebar toggle + Brand Fraunces + Mode switcher + Tên bài */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {workspaceMode === 'studio' && (
          <button
            onClick={() => setLeftOpen(!leftOpen)}
            className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-transparent hover:border-[#353029] hover:bg-[#221f1a] text-[#aba293] hover:text-[#f3ede0] transition-colors"
            title={leftOpen ? 'Ẩn cột trái' : 'Mở cột trái'}
          >
            {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        )}

        <div className="flex items-center gap-2.5 pr-3 border-r border-[#322d26] shrink-0">
          <div className="w-8 h-8 rounded-lg border border-[#e2a241]/45 bg-[#221f1a] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,244,224,0.06)]">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <rect x="2" y="5" width="20" height="14" rx="2" stroke="#f3ede0" strokeWidth="1.7" />
              <circle
                cx="8.5"
                cy="12"
                r="2.2"
                stroke="#e2a241"
                strokeWidth="1.7"
                className={isPlaying ? 'origin-[8.5px_12px] animate-reel' : ''}
              />
              <circle
                cx="15.5"
                cy="12"
                r="2.2"
                stroke="#e2a241"
                strokeWidth="1.7"
                className={isPlaying ? 'origin-[15.5px_12px] animate-reel' : ''}
              />
              <line x1="6" y1="16.5" x2="18" y2="16.5" stroke="#aba293" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-display font-semibold text-lg tracking-tight text-[#f3ede0] hidden sm:inline">
            BarLab
          </span>
        </div>

        {/* Mode switcher: Kho Beat | Phòng Viết | Collab */}
        <div className="flex items-center p-1 rounded-lg border border-[#322d26] bg-[#12110f] shrink-0 text-xs font-medium">
          <button
            onClick={() => setWorkspaceMode('beats')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
              workspaceMode === 'beats'
                ? 'bg-[#26221c] text-[#f0be71] shadow-sm'
                : 'text-[#9a9183] hover:text-[#f3ede0]'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Kho Beat</span>
            <span className="font-mono text-[11px] opacity-75">({beats.length})</span>
          </button>
          <button
            onClick={() => setWorkspaceMode('studio')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
              workspaceMode === 'studio'
                ? 'bg-[#26221c] text-[#f0be71] shadow-sm'
                : 'text-[#9a9183] hover:text-[#f3ede0]'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Phòng Viết</span>
          </button>
          <button
            onClick={() => setWorkspaceMode('collab')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
              workspaceMode === 'collab'
                ? 'bg-[#26221c] text-[#8fc2b1] shadow-sm'
                : 'text-[#9a9183] hover:text-[#f3ede0]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Collab</span>
          </button>
        </div>

        {song && workspaceMode === 'studio' && (
          <input
            type="text"
            value={song.title}
            onChange={(e) => updateSongMeta(song.id, { title: e.target.value })}
            placeholder="Tên bài hát..."
            className="font-display bg-transparent text-base md:text-[17px] font-medium text-[#f3ede0] placeholder:text-[#756d61] px-2.5 py-1 rounded-lg border border-transparent hover:border-[#353029] focus:border-[#e2a241]/55 focus:bg-[#221f1a] min-w-0 flex-1 max-w-[260px] transition-colors"
            aria-label="Tên bài hát"
          />
        )}

        {song && workspaceMode === 'studio' && (
          <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#322d26] bg-[#1e1b17] font-mono text-xs shrink-0">
            <span className="text-[#756d61] text-[10px] tracking-wider">BPM</span>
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
              className="w-11 bg-transparent text-center text-[#e2a241] font-semibold focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              aria-label="BPM"
            />
            <button
              onClick={onTapTempo}
              className="px-2 py-0.5 text-[10px] rounded-md bg-[#2a2620] hover:bg-[#e2a241]/20 text-[#aba293] hover:text-[#e2a241] border border-[#3d372f] transition-colors"
              title="Tap tempo (phím T)"
            >
              TAP
            </button>
          </div>
        )}
      </div>

      {/* Phải: Nút Tìm nhanh đẹp hơn + các công tắc studio */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => setQuickCaptureOpen(true)}
          className="hidden sm:inline-flex items-center gap-2 pl-2.5 pr-2 h-9 rounded-lg border border-[#38322a] bg-[#151310] hover:border-[#e2a241]/50 hover:bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0] text-xs transition-colors"
          title="Tìm nhanh bài hát hoặc lưu nhanh punchline (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 text-[#e2a241]" />
          <span className="hidden lg:inline">Tìm / Lưu nhanh</span>
          <kbd className="px-1.5 py-0.5 rounded bg-[#25211c] border border-[#3b352d] font-mono text-[10px] text-[#aba293]">
            Ctrl K
          </kbd>
        </button>

        {workspaceMode === 'studio' && (
          <>
            <button
              onClick={toggleRhymeHighlight}
              className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border text-xs font-medium transition-colors ${
                rhymeHighlight
                  ? 'border-[#e2a241]/55 bg-[#e2a241]/15 text-[#f0be71]'
                  : 'border-[#353029] bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0]'
              }`}
              title="Bật/tắt tô màu vần (Ctrl+Shift+R)"
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Vần {rhymeHighlight ? 'bật' : 'tắt'}</span>
            </button>

            <button
              onClick={() => setZenMode(true)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#353029] bg-[#1e1b17] hover:border-[#494238] text-[#aba293] hover:text-[#f3ede0] transition-colors"
              title="Chế độ Stage toàn màn hình"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveRightTab('export')}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#353029] bg-[#1e1b17] hover:border-[#494238] text-[#aba293] hover:text-[#f3ede0] transition-colors"
              title="Xuất / Nhập file"
            >
              <Download className="w-4 h-4" />
            </button>
          </>
        )}

        <button
          onClick={() => setAuthModalOpen(true)}
          className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border text-xs font-medium transition-colors ${
            user
              ? 'border-[#6f9e8e]/55 bg-[#6f9e8e]/14 text-[#93c6b5]'
              : 'border-[#353029] bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0]'
          }`}
          title="Tài khoản, đồng bộ & mã mời"
        >
          {syncStatus === 'syncing' ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : user ? (
            <Cloud className="w-3.5 h-3.5" />
          ) : (
            <CloudOff className="w-3.5 h-3.5" />
          )}
          <span className="hidden lg:inline max-w-[110px] truncate">
            {user ? user.displayName || user.handle : 'Cloud'}
          </span>
        </button>

        {workspaceMode === 'studio' && (
          <button
            onClick={() => setRightOpen(!rightOpen)}
            className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-transparent hover:border-[#353029] hover:bg-[#221f1a] text-[#aba293] hover:text-[#f3ede0] transition-colors"
            title={rightOpen ? 'Ẩn cột phải' : 'Mở cột phải'}
          >
            {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        )}
      </div>
    </header>
  );
}
