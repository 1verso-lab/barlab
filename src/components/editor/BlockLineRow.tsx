import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Crosshair, Layers, Plus, Trash2, X } from 'lucide-react';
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
  onBlurLine?: () => void;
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
  extraAction?: React.ReactNode;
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
  onBlurLine,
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
  extraAction,
}: BlockLineRowProps) {
  const tapStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasAnyRhymeToken = Boolean(tokens?.some((t) => t.groupId !== null));

  const scribbleActive = ipadMode && isFocused;
  const scribbleInactive = ipadMode && !isFocused;

  useEffect(() => {
    if (scribbleActive && textareaRef.current) {
      textareaRef.current.focus({ preventScroll: true });
    }
  }, [scribbleActive]);

  const textMetrics = scribbleActive
    ? 'text-[18px] leading-[1.65]'
    : ipadMode
      ? karaokeMode && isLinePlaying
        ? 'text-[18.5px] leading-[1.5] font-medium tracking-[0.01em]'
        : 'text-[16.5px] leading-[1.6]'
      : karaokeMode && isLinePlaying
        ? 'text-[17px] leading-[1.45] font-medium tracking-[0.01em]'
        : 'text-[14.5px] leading-[1.55]';

  const padClass = scribbleActive ? 'min-h-[92px] px-3.5 py-3.5' : ipadMode ? 'min-h-[42px] py-2.5' : 'py-0.5';

  const renderHighlightedText = (visibleText: boolean) =>
    rhymeHighlight && hasAnyRhymeToken && tokens
      ? tokens.map((tok, tIdx) => {
          if (tok.groupId === null) {
            return <span key={tIdx}>{tok.text}</span>;
          }
          const pal = RHYME_PALETTE[(tok.colorIdx ?? tok.groupId) % RHYME_PALETTE.length];
          const isDimmed = focusedRhymeGroup !== null && focusedRhymeGroup !== tok.groupId;
          return (
            <mark
              key={tIdx}
              className={`${visibleText ? 'text-inherit' : 'text-transparent'} rounded-[3px]`}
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
      : text;

  const handleInactivePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    tapStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };

  const handleInactivePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = tapStartRef.current;
    tapStartRef.current = null;
    if (!start) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const elapsed = performance.now() - start.t;
    // Chỉ kích hoạt sửa khi chạm chủ đích — bỏ qua nét bút viết tràn từ dòng trên
    if (dist <= 10 && elapsed < 380) {
      onSetActive();
    }
  };

  const scribbleBtn =
    'min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-[#3a342c] bg-[#1b1915] active:bg-[#2a2621] text-[11px] font-mono text-[#d7cfc0]';

  return (
    <div
      ref={rowRef}
      className={`group px-3 sm:px-4 transition-all border-l-2 ${
        scribbleActive
          ? 'py-3 border-l-[#e2a241] bg-[#211e19]'
          : karaokeMode && isLinePlaying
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
        <div className={`${ipadMode ? 'pt-1.5 ipad-no-select' : 'pt-0.5'} flex items-center gap-1 shrink-0 font-mono text-[11px] select-none justify-end`}>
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
              {!ipadMode && (
                <button
                  onClick={() => onSetCue(currentPlaybackSec)}
                  className="hidden group-hover:inline-flex group-focus-within:inline-flex p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] transition-colors"
                  title="Cập nhật lại mốc câu này theo vị trí beat hiện tại"
                >
                  <Crosshair className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ) : (
            !ipadMode && (
              <button
                onClick={() => onSetCue(currentPlaybackSec)}
                className="p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                title="Gắn mốc thời gian beat hiện tại vào câu này (phím M)"
              >
                <Crosshair className="w-3 h-3" />
              </button>
            )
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

        {/* Chế độ iPad: dòng không chọn là <div> tĩnh để Apple Pencil không nhảy sang dòng dưới */}
        {scribbleInactive ? (
          <div
            role="button"
            tabIndex={0}
            onPointerDown={handleInactivePointerDown}
            onPointerUp={handleInactivePointerUp}
            onPointerCancel={() => { tapStartRef.current = null; }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSetActive(); } }}
            className={`font-lyric flex-1 min-w-0 whitespace-pre-wrap break-words cursor-text ipad-no-select ${padClass} ${textMetrics} ${
              text ? 'text-[#f3ede0]' : 'text-[#665e53]'
            }`}
          >
            {text ? renderHighlightedText(true) : idx === 0 ? 'Chạm để viết với Apple Pencil...' : '\u200B'}
          </div>
        ) : (
          <div className={`relative flex-1 min-w-0 grid ${scribbleActive ? 'rounded-xl bg-[#161411] border border-[#e2a241]/60' : ''}`}>
            <div
              aria-hidden="true"
              className={`font-lyric col-start-1 row-start-1 pointer-events-none select-none whitespace-pre-wrap break-words ${padClass} text-transparent ${textMetrics}`}
            >
              {renderHighlightedText(false)}
              {'\u200B'}
            </div>

            <textarea
              ref={(el) => {
                textareaRef.current = el;
                focusLineRef(line.id, el);
              }}
              rows={1}
              value={text}
              onFocus={onSetActive}
              onChange={(e) => onUpdateText(e.target.value.replace(/[\r\n]+/g, ' '))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.nativeEvent.isComposing) return;
                if (e.key === 'Tab') { e.preventDefault(); onMoveFocus(line.id, e.shiftKey ? -1 : 1); }
                else if (e.key === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !e.metaKey && (e.currentTarget.clientHeight <= 32 || e.currentTarget.selectionEnd === text.length)) { e.preventDefault(); onMoveFocus(line.id, 1); }
                else if (e.key === 'ArrowUp' && !e.shiftKey && !e.ctrlKey && !e.metaKey && (e.currentTarget.clientHeight <= 32 || e.currentTarget.selectionStart === 0)) { e.preventDefault(); onMoveFocus(line.id, -1); }
                else if (e.key === 'Enter' && e.altKey) { e.preventDefault(); onStampAndAdvance(); }
                else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const newId = onAddLineAfter(); window.requestAnimationFrame(() => onFocusLineId(newId)); }
                else if (e.key === 'Backspace' && text === '' && canDeleteLine) { e.preventDefault(); onMoveFocus(line.id, -1); onDeleteLine(); }
              }}
              placeholder={idx === 0 ? (ipadMode ? 'Viết chữ trực tiếp vào ô này...' : 'Viết câu mở đầu...') : scribbleActive ? 'Viết chữ bằng Apple Pencil...' : ''}
              className={`font-lyric col-start-1 row-start-1 relative z-10 w-full resize-none overflow-hidden bg-transparent whitespace-pre-wrap break-words ${padClass} focus:outline-none placeholder:text-[#665e53] ${textMetrics} ${
                karaokeMode && isLinePlaying ? 'text-[#fff9ec]' : 'text-[#f3ede0]'
              }`}
            />
          </div>
        )}

        {!scribbleActive && (
          <div className={`pt-0.5 items-center gap-1 shrink-0 ${line.takes.length > 1 ? 'flex' : isFocused ? 'flex' : 'hidden group-hover:flex group-focus-within:flex'}`}>
            {line.takes.length > 1 && (
              <div className="flex items-center gap-0.5 bg-[#141311] border border-[#332f29] rounded p-0.5">
                {line.takes.map((tk, tIdx) => (
                  <button key={tk.id} onClick={() => onSwitchTake(tIdx)} className={`px-1.5 py-0.5 rounded font-mono text-[9px] transition-colors ${tIdx === line.activeTakeIndex ? 'bg-[#e09f3e]/25 text-[#e09f3e]' : 'text-[#8c8477] hover:text-[#efe9dc]'}`} title={`Take ${String.fromCharCode(65 + tIdx)}`}>
                    {String.fromCharCode(65 + tIdx)}
                  </button>
                ))}
                <button onClick={() => onDeleteTake(line.activeTakeIndex)} className="px-1 text-[#6f685d] hover:text-[#d1603d]" title="Xóa take đang chọn"><X className="w-2.5 h-2.5" /></button>
              </div>
            )}
            <button onClick={onAddTake} className={`inline-flex items-center gap-0.5 ${ipadMode ? 'min-h-[36px] px-2' : 'px-1.5 py-0.5'} rounded border border-[#332f29] bg-[#141311] hover:border-[#e09f3e]/50 text-[#8c8477] hover:text-[#e09f3e] font-mono text-[10px]`} title="Tạo bản nháp mới (Take B/C) cho câu này">
              <Layers className="w-2.5 h-2.5" />+T
            </button>
            {canDeleteLine && (
              <button onClick={onDeleteLine} className="p-1 rounded text-[#6f685d] hover:text-[#d1603d]" title="Xóa dòng"><X className="w-3 h-3" /></button>
            )}
            {extraAction}
          </div>
        )}
      </div>

      {/* Thanh điều khiển 1 chạm ngay dưới ô Scribble trên iPad */}
      {scribbleActive && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 ipad-no-select">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => onMoveFocus(line.id, -1)} className={scribbleBtn}><ChevronLeft className="w-3.5 h-3.5" />Trước</button>
            <button type="button" onClick={() => onMoveFocus(line.id, 1)} className={scribbleBtn}>Tiếp<ChevronRight className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => { const newId = onAddLineAfter(); window.requestAnimationFrame(() => onFocusLineId(newId)); }} className={scribbleBtn}><Plus className="w-3.5 h-3.5" />Dòng</button>
            <button type="button" onClick={() => onSetCue(currentPlaybackSec)} className={scribbleBtn}><Crosshair className="w-3.5 h-3.5" />Mốc</button>
            <button type="button" onClick={onAddTake} className={scribbleBtn}><Layers className="w-3.5 h-3.5" />+T</button>
            {extraAction}
            {canDeleteLine && (
              <button
                type="button"
                onClick={() => {
                  onMoveFocus(line.id, idx > 0 ? -1 : 1);
                  onDeleteLine();
                }}
                className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-[#d1603d]/45 bg-[#1b1915] active:bg-[#d1603d]/20 text-[11px] font-mono text-[#e89178]"
                aria-label="Xóa dòng này"
              >
                <Trash2 className="w-3.5 h-3.5" />Xóa
              </button>
            )}
          </div>
          {onBlurLine && (
            <button type="button" onClick={onBlurLine} className="min-h-[36px] px-3 rounded-lg border border-[#e09f3e]/60 bg-[#e09f3e]/16 text-[#f0be71] font-mono text-[11px]">
              Xong
            </button>
          )}
        </div>
      )}
    </div>
  );
}
