import {
  Cloud,
  CloudOff,
  Disc3,
  Highlighter,
  Maximize2,
  PenLine,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';

interface TopBarProps {
  isPlaying: boolean;
}

export function TopBar({ isPlaying }: TopBarProps) {
  const {
    rhymeHighlight,
    toggleRhymeHighlight,
    setZenMode,
    setAuthModalOpen,
    setQuickCaptureOpen,
    workspaceMode,
    setWorkspaceMode,
    beats,
    user,
    syncStatus,
  } = useBarLabStore();

  return (
    <header className="h-12 shrink-0 border-b border-[#322d26] bg-[#171512]/96 backdrop-blur-sm px-3 sm:px-4 flex items-center justify-between gap-2 select-none">
      {/* Cụm trái cố định tuyệt đối trên mọi tab & view */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-2.5 border-r border-[#322d26] shrink-0">
          <div className="w-7 h-7 rounded-lg border border-[#e2a241]/45 bg-[#221f1a] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,244,224,0.06)]">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none">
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
          <span className="font-display font-semibold text-base tracking-tight text-[#f3ede0] hidden md:inline">
            BarLab
          </span>
        </div>

        <nav className="flex items-center p-0.5 rounded-lg border border-[#322d26] bg-[#12110f] shrink-0 text-xs font-medium">
          <button
            type="button"
            onClick={() => setWorkspaceMode('beats')}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md transition-colors whitespace-nowrap ${
              workspaceMode === 'beats'
                ? 'bg-[#26221c] text-[#f0be71] shadow-sm'
                : 'text-[#9a9183] hover:text-[#f3ede0]'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Kho Beat</span>
            <span className="font-mono text-[10px] opacity-75">({beats.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('studio')}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md transition-colors whitespace-nowrap ${
              workspaceMode === 'studio'
                ? 'bg-[#26221c] text-[#f0be71] shadow-sm'
                : 'text-[#9a9183] hover:text-[#f3ede0]'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Phòng Viết</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('collab')}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md transition-colors whitespace-nowrap ${
              workspaceMode === 'collab'
                ? 'bg-[#26221c] text-[#8fc2b1] shadow-sm'
                : 'text-[#9a9183] hover:text-[#f3ede0]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Collab</span>
          </button>
        </nav>
      </div>

      {/* Cụm phải cố định 100% vị trí & kích thước trên mọi tab & view */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setQuickCaptureOpen(true)}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#353029] bg-[#1e1b17] hover:border-[#e2a241]/55 text-[#aba293] hover:text-[#f3ede0] transition-colors"
          title="Tìm / Lưu nhanh (Ctrl+K)"
          aria-label="Tìm hoặc lưu nhanh"
        >
          <Search className="w-3.5 h-3.5 text-[#e2a241]" />
        </button>

        <button
          type="button"
          onClick={toggleRhymeHighlight}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
            rhymeHighlight
              ? 'border-[#e2a241]/55 bg-[#e2a241]/15 text-[#f0be71]'
              : 'border-[#353029] bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0]'
          }`}
          title="Bật/tắt tô màu vần (Ctrl+Shift+R)"
        >
          <Highlighter className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Vần</span>
        </button>

        <button
          type="button"
          onClick={() => setZenMode(true)}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#353029] bg-[#1e1b17] hover:border-[#494238] text-[#aba293] hover:text-[#f3ede0] transition-colors"
          title="Chế độ Stage toàn màn hình"
          aria-label="Chế độ Stage toàn màn hình"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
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
          <span className="hidden lg:inline max-w-[96px] truncate">
            {user ? user.displayName || user.handle : 'Cloud'}
          </span>
        </button>
      </div>
    </header>
  );
}
