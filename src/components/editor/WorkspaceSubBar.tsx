import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  StickyNote,
} from 'lucide-react';
import type { EditorView } from '../../types';

interface WorkspaceSubBarProps {
  editorView: EditorView;
  onChangeView: (view: EditorView) => void;
  scratchLineCount: number;
  title: string;
  titlePlaceholder: string;
  onChangeTitle: (next: string) => void;
  leftOpen?: boolean;
  onToggleLeft?: () => void;
  leftTitle?: string;
  rightOpen?: boolean;
  onToggleRight?: () => void;
  rightTitle?: string;
  rightActions?: ReactNode;
}

export function WorkspaceSubBar({
  editorView,
  onChangeView,
  scratchLineCount,
  title,
  titlePlaceholder,
  onChangeTitle,
  leftOpen = false,
  onToggleLeft,
  leftTitle = 'Ẩn/mở cột trái',
  rightOpen = false,
  onToggleRight,
  rightTitle = 'Ẩn/mở cột phải',
  rightActions,
}: WorkspaceSubBarProps) {
  const tabVerseRef = useRef<HTMLButtonElement | null>(null);
  const tabScratchRef = useRef<HTMLButtonElement | null>(null);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const nextView: EditorView =
      e.key === 'Home'
        ? 'verse'
        : e.key === 'End'
          ? 'scratchpad'
          : editorView === 'verse'
            ? 'scratchpad'
            : 'verse';
    onChangeView(nextView);
    window.requestAnimationFrame(() => {
      (nextView === 'verse' ? tabVerseRef.current : tabScratchRef.current)?.focus();
    });
  };

  return (
    <div className="h-11 shrink-0 border-b border-[#2b2722] bg-[#161411]/95 px-2.5 sm:px-4 flex items-center justify-between gap-2 select-none">
      {/* Trái: Toggle cột trái + Switch Viết Verse ↔ Giấy nháp + Tên bài/project */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {onToggleLeft && (
          <button
            type="button"
            onClick={onToggleLeft}
            className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-transparent hover:border-[#353029] hover:bg-[#221f1a] text-[#9a9183] hover:text-[#f3ede0] transition-colors shrink-0"
            title={leftTitle}
            aria-label={leftTitle}
          >
            {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        )}

        <div
          role="tablist"
          aria-label="Chế độ viết"
          onKeyDown={handleTabKeyDown}
          className="inline-flex items-center p-0.5 rounded-lg border border-[#322d26] bg-[#12110f] shrink-0"
        >
          <button
            ref={tabVerseRef}
            id="tab-verse"
            type="button"
            role="tab"
            aria-selected={editorView === 'verse'}
            tabIndex={editorView === 'verse' ? 0 : -1}
            onClick={() => onChangeView('verse')}
            className={`relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors after:content-[''] after:absolute after:inset-x-2 after:bottom-0 after:border-b-2 ${
              editorView === 'verse'
                ? 'bg-[#25211b] text-[#f0be71] after:border-[#e2a241]'
                : 'text-[#9a9183] hover:text-[#efe9dc] after:border-transparent'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Viết Verse</span>
          </button>
          <button
            ref={tabScratchRef}
            id="tab-scratchpad"
            type="button"
            role="tab"
            aria-selected={editorView === 'scratchpad'}
            tabIndex={editorView === 'scratchpad' ? 0 : -1}
            onClick={() => onChangeView('scratchpad')}
            className={`relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors after:content-[''] after:absolute after:inset-x-2 after:bottom-0 after:border-b-2 ${
              editorView === 'scratchpad'
                ? 'bg-[#25211b] text-[#f0be71] after:border-[#e2a241]'
                : 'text-[#9a9183] hover:text-[#efe9dc] after:border-transparent'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Giấy nháp</span>
            {scratchLineCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#332d25] text-[#d8cfc0] leading-none">
                {scratchLineCount}
              </span>
            )}
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder={titlePlaceholder}
          aria-label={titlePlaceholder}
          className="hidden sm:block font-display bg-transparent text-sm font-medium text-[#f3ede0] placeholder:text-[#756d61] px-2 py-1 rounded-md border border-transparent hover:border-[#353029] focus:border-[#e2a241]/55 focus:bg-[#221f1a] min-w-0 w-36 md:w-48 lg:w-56 transition-colors"
        />
      </div>

      {/* Phải: Slot hành động theo ngữ cảnh + Toggle cột phải */}
      <div className="flex items-center gap-1.5 shrink-0">
        {rightActions}
        {onToggleRight && (
          <button
            type="button"
            onClick={onToggleRight}
            className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-transparent hover:border-[#353029] hover:bg-[#221f1a] text-[#9a9183] hover:text-[#f3ede0] transition-colors shrink-0"
            title={rightTitle}
            aria-label={rightTitle}
          >
            {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
