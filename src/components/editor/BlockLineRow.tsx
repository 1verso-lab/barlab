import { useRef } from 'react';
import { Crosshair, Layers, X } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { RHYME_PALETTE, type HighlightToken } from '../../lib/rhymeHighlighter';
import type { LyricLine } from '../../types';

interface BlockLineRowProps {
  blockId: string;
  line: LyricLine;
  idx: number;
  text: string;
  syll: number;
  isFocused: boolean;
  isLinePlaying: boolean;
  isLongWarning: boolean;
  karaokeMode: boolean;
  rhymeHighlight: boolean;
  focusedRhymeGroup: number | null;
  tokens?: HighlightToken[];
  canDeleteLine: boolean;
  currentPlaybackSec: number;
  rowRef: (el: HTMLDivElement | null) => void;
  focusLineRef: (lineId: string, el: HTMLTextAreaElement | null) => void;
  onMoveFocus: (fromLineId: string, delta: -1 | 1) => void;
  onFocusLineId: (lineId: string) => void;
  onSetActive: () => void;
  onUpdateText: (text: string) => void;
  onAddLineAfter: () => string;
  onDeleteLine: () => void;
  onAddTake: () => void;
  onSwitchTake: (index: number) => void;
  onDeleteTake: (index: number) => void;
  onSetCue: (sec: number | null) => void;
  onSeekPause: (sec: number) => void;
  onStampAndAdvance: () => void;
  ipadMode?: boolean;
}

export function BlockLineRow({
  line,
  idx,
  text,
  syll,
  isFocused,
  isLinePlaying,
  isLongWarning,
  karaokeMode,
  rhymeHighlight,
  focusedRhymeGroup,
  tokens,
  canDeleteLine,
  currentPlaybackSec,
  rowRef,
  focusLineRef,
  onMoveFocus,
  onFocusLineId,
  onSetActive,
  onUpdateText,
  onAddLineAfter,
  onDeleteLine,
  onAddTake,
  onSwitchTake,
  onDeleteTake,
  onSetCue,
  onSeekPause,
  onStampAndAdvance,
  ipadMode = false,
}: BlockLineRowProps) {
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const hasAnyRhymeToken = Boolean(tokens?.some((t) => t.groupId !== null));
  const textMetrics = ipadMode
    ? karaokeMode && isLinePlaying
      ? 'text-[18px] leading-[1.45] font-medium tracking-[0.01em]'
      : 'text-[16px] leading-[1.55]'
    : karaokeMode && isLinePlaying
      ? 'text-[17px] leading-[1.45] font-medium tracking-[0.01em]'
      : 'text-[14.5px] leading-[1.55]';
  const verticalPad = ipadMode ? 'min-h-[44px] py-2' : 'py-0.5';

  const handleCueSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ipadMode) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCueSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ipadMode || !swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dy) >= 24 || Math.abs(dx) < 36) return;
    if (dx > 0) {
      onSetCue(currentPlaybackSec);
    } else if (line.takes.length <= 1) {
      onAddTake();
    } else {
      onSwitchTake((line.activeTakeIndex + 1) % line.takes.length);
    }
  };

  return (
    <div
      ref={rowRef}
      className={`group px-3 sm:px-4 transition-all border-l-2 ${
        karaokeMode && isLinePlaying
          ? 'py-3 border-l-[#e09f3e] bg-[#e09f3e]/14 shadow-[inset_0_0_24px_rgba(224,159,62,0.08)]'
          : karaokeMode
            ? 'py-2 border-l-transparent opacity-50 hover:opacity-85'
            : isLinePlaying
              ? 'py-2 border-l-[#8fc2b1] bg-[#6f9e8e]/12'
              : isFocused
                ? 'py-2 border-l-[#e2a241]/75 bg-[#23201b]/85'
                : 'py-2 border-l-transparent hover:bg-[#1f1c18]'
      }`}
    >
      <div className="flex items-start gap-2">
        <div
          onPointerDown={handleCueSwipeDown}
          onPointerUp={handleCueSwipeUp}
          onPointerCancel={() => { swipeStartRef.current = null; }}
          className={`${ipadMode ? 'pt-1.5 touch-pan-y ipad-no-select' : 'pt-0.5'} flex items-center gap-1 shrink-0 font-mono text-[11px] select-none justify-end`}
          title={ipadMode ? 'Vuốt phải: chấm mốc · Vuốt trái: thêm/đổi Take' : undefined}
        >
          {line.cueSec != null ? (
            <div className="inline-flex items-center gap-0.5">
              <button
                onClick={() => onSeekPause(line.cueSec!)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onSetCue(null);
                }}
                className={`${ipadMode ? 'min-h-[36px] px-2 text-[10px]' : 'px-1.5 py-0.5 text-[9px]'} rounded border border-[#6c9a8b]/45 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] transition-colors`}
                title={`Tua tới mốc ${formatTime(line.cueSec)} & tạm dừng · chuột phải để xóa mốc`}
              >
                {formatTime(line.cueSec)}
              </button>
              <button
                onClick={() => onSetCue(currentPlaybackSec)}
                className="hidden group-hover:inline-flex group-focus-within:inline-flex p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] transition-colors"
                title="Cập nhật lại mốc câu này theo vị trí beat hiện tại"
              >
                <Crosshair className="w-2.5 h-2.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => onSetCue(currentPlaybackSec)}
              className="p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
              title="Gắn mốc thời gian beat hiện tại vào câu này (phím M)"
            >
              <Crosshair className="w-3 h-3" />
            </button>
          )}
          <span className="text-[#6c6459] w-4 text-right">{String(idx + 1).padStart(2, '0')}</span>
          <span
            className={`min-w-[22px] text-center px-1 rounded text-[10px] border ${
              syll === 0
                ? 'text-[#5a5349] border-transparent'
                : isLongWarning
                  ? 'text-[#e07a5f] border-[#d1603d]/50 bg-[#d1603d]/10'
                  : 'text-[#a89f90] border-[#332f29] bg-[#141311]'
            }`}
            title={isLongWarning ? 'Câu này hơi dài/ngắn so với nhịp trung bình của block' : 'Số âm tiết'}
          >
            {syll > 0 ? String(syll).padStart(2, '0') : '--'}
          </span>
        </div>

        {/* Auto-growing CSS Grid textarea + pixel-matched inline rhyme backdrop mirror */}
        <div className="relative flex-1 min-w-0 grid">
          <div
            aria-hidden="true"
            className={`col-start-1 row-start-1 pointer-events-none select-none whitespace-pre-wrap break-words ${verticalPad} text-transparent ${textMetrics}`}
          >
            {rhymeHighlight && hasAnyRhymeToken && tokens
              ? tokens.map((tok, tIdx) => {
                  if (tok.groupId === null) {
                    return <span key={tIdx}>{tok.text}</span>;
                  }
                  const pal = RHYME_PALETTE[(tok.colorIdx ?? tok.groupId) % RHYME_PALETTE.length];
                  const isDimmed = focusedRhymeGroup !== null && focusedRhymeGroup !== tok.groupId;
                  return (
                    <mark
                      key={tIdx}
                      className="text-transparent rounded-[3px]"
                      style={{
                        backgroundColor: pal.bg,
                        boxShadow: `inset 0 -2px 0 ${pal.border}`,
                        opacity: isDimmed ? 0.18 : 1,
                      }}
                    >
                      {tok.text}
                    </mark>
                  );
                })
              : text}
            {'\u200B'}
          </div>

          <textarea
            ref={(el) => focusLineRef(line.id, el)}
            rows={1}
            value={text}
            onFocus={onSetActive}
            onChange={(e) => onUpdateText(e.target.value.replace(/[\r\n]+/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.nativeEvent.isComposing) return;
              if (e.key === 'Tab') {
                e.preventDefault();
                onMoveFocus(line.id, e.shiftKey ? -1 : 1);
              } else if (
                e.key === 'ArrowDown' &&
                !e.shiftKey &&
                !e.ctrlKey &&
                !e.metaKey &&
                (e.currentTarget.clientHeight <= 32 || e.currentTarget.selectionEnd === text.length)
              ) {
                e.preventDefault();
                onMoveFocus(line.id, 1);
              } else if (
                e.key === 'ArrowUp' &&
                !e.shiftKey &&
                !e.ctrlKey &&
                !e.metaKey &&
                (e.currentTarget.clientHeight <= 32 || e.currentTarget.selectionStart === 0)
              ) {
                e.preventDefault();
                onMoveFocus(line.id, -1);
              } else if (e.key === 'Enter' && e.altKey) {
                e.preventDefault();
                onStampAndAdvance();
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const newId = onAddLineAfter();
                window.requestAnimationFrame(() => onFocusLineId(newId));
              } else if (e.key === 'Backspace' && text === '' && canDeleteLine) {
                e.preventDefault();
                onMoveFocus(line.id, -1);
                onDeleteLine();
              }
            }}
            placeholder={idx === 0 ? (ipadMode ? 'Viết hoặc dùng Apple Pencil Scribble...' : 'Viết câu mở đầu...') : ''}
            className={`col-start-1 row-start-1 relative z-10 w-full resize-none overflow-hidden bg-transparent whitespace-pre-wrap break-words ${verticalPad} focus:outline-none placeholder:text-[#665e53] ${textMetrics} ${
              karaokeMode && isLinePlaying ? 'text-[#fff9ec]' : 'text-[#f3ede0]'
            }`}
          />
        </div>

        <div
          className={`pt-0.5 items-center gap-1 shrink-0 ${
            line.takes.length > 1
              ? 'flex'
              : isFocused
                ? 'flex'
                : 'hidden group-hover:flex group-focus-within:flex'
          }`}
        >
          {line.takes.length > 1 && (
            <div className="flex items-center gap-0.5 bg-[#141311] border border-[#332f29] rounded p-0.5">
              {line.takes.map((tk, tIdx) => (
                <button
                  key={tk.id}
                  onClick={() => onSwitchTake(tIdx)}
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] transition-colors ${
                    tIdx === line.activeTakeIndex
                      ? 'bg-[#e09f3e]/25 text-[#e09f3e]'
                      : 'text-[#8c8477] hover:text-[#efe9dc]'
                  }`}
                  title={`Take ${String.fromCharCode(65 + tIdx)}`}
                >
                  {String.fromCharCode(65 + tIdx)}
                </button>
              ))}
              <button
                onClick={() => onDeleteTake(line.activeTakeIndex)}
                className="px-1 text-[#6f685d] hover:text-[#d1603d]"
                title="Xóa take đang chọn"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          )}

          <button
            onClick={onAddTake}
            className={`inline-flex items-center gap-0.5 ${ipadMode ? 'min-h-[36px] px-2' : 'px-1.5 py-0.5'} rounded border border-[#332f29] bg-[#141311] hover:border-[#e09f3e]/50 text-[#8c8477] hover:text-[#e09f3e] font-mono text-[10px]`}
            title="Tạo bản nháp mới (Take B/C) cho câu này"
          >
            <Layers className="w-2.5 h-2.5" />
            +T
          </button>

          {canDeleteLine && (
            <button
              onClick={onDeleteLine}
              className="p-1 rounded text-[#6f685d] hover:text-[#d1603d]"
              title="Xóa dòng"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
