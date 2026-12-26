import { Crosshair, Layers, X } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { RHYME_PALETTE, type analyzeSongRhymes } from '../../lib/rhymeEngine';
import type { LyricLine } from '../../types';

type LineRhymeTokens = ReturnType<typeof analyzeSongRhymes>['lineTokens'][number];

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
  tokens?: LineRhymeTokens;
  canDeleteLine: boolean;
  currentPlaybackSec: number;
  rowRef: (el: HTMLDivElement | null) => void;
  focusLineRef: (lineId: string, el: HTMLInputElement | null) => void;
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
}: BlockLineRowProps) {
  const hasAnyRhymeToken = Boolean(tokens?.some((t) => t.groupId !== null));

  return (
    <div
      ref={rowRef}
      className={`group px-4 transition-all border-l-2 ${
        karaokeMode && isLinePlaying
          ? 'py-3.5 border-l-[#e09f3e] bg-[#e09f3e]/14 shadow-[inset_0_0_24px_rgba(224,159,62,0.08)]'
          : karaokeMode
            ? 'py-2 border-l-transparent opacity-50 hover:opacity-85'
            : isLinePlaying
              ? 'py-2.5 border-l-[#8fc2b1] bg-[#6f9e8e]/12'
              : isFocused
                ? 'py-2.5 border-l-[#e2a241]/75 bg-[#23201b]/85'
                : 'py-2.5 border-l-transparent hover:bg-[#1f1c18]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] select-none justify-end">
          {line.cueSec != null ? (
            <div className="inline-flex items-center gap-0.5">
              <button
                onClick={() => onSeekPause(line.cueSec!)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onSetCue(null);
                }}
                className="px-1.5 py-0.5 rounded text-[9px] border border-[#6c9a8b]/45 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] transition-colors"
                title={`Tua tới mốc ${formatTime(line.cueSec)} & tạm dừng · chuột phải để xóa mốc`}
              >
                {formatTime(line.cueSec)}
              </button>
              <button
                onClick={() => onSetCue(currentPlaybackSec)}
                className="p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                title="Cập nhật lại mốc câu này theo vị trí beat hiện tại"
              >
                <Crosshair className="w-2.5 h-2.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => onSetCue(currentPlaybackSec)}
              className="p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] opacity-0 group-hover:opacity-100 transition-opacity"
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

        <input
          ref={(el) => focusLineRef(line.id, el)}
          type="text"
          value={text}
          onFocus={onSetActive}
          onChange={(e) => onUpdateText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              onMoveFocus(line.id, e.shiftKey ? -1 : 1);
            } else if (e.key === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              onMoveFocus(line.id, 1);
            } else if (e.key === 'ArrowUp' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              onMoveFocus(line.id, -1);
            } else if (e.key === 'Enter' && e.altKey) {
              e.preventDefault();
              onStampAndAdvance();
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const newId = onAddLineAfter();
              window.requestAnimationFrame(() => onFocusLineId(newId));
            } else if (e.key === 'Backspace' && text === '' && canDeleteLine) {
              e.preventDefault();
              onMoveFocus(line.id, -1);
              onDeleteLine();
            }
          }}
          placeholder={idx === 0 ? 'Viết câu mở đầu...' : ''}
          className={`flex-1 min-w-0 bg-transparent leading-relaxed placeholder:text-[#665e53] py-0.5 focus:outline-none transition-all ${
            karaokeMode && isLinePlaying
              ? 'text-[19px] font-medium text-[#fff9ec] tracking-[0.01em]'
              : 'text-[16px] text-[#f3ede0]'
          }`}
        />

        <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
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
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#332f29] bg-[#141311] hover:border-[#e09f3e]/50 text-[#8c8477] hover:text-[#e09f3e] font-mono text-[10px]"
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

      {rhymeHighlight && hasAnyRhymeToken && tokens && (
        <div className="mt-1 pl-16 pr-2 text-[13px] leading-relaxed flex flex-wrap gap-y-0.5">
          {tokens.map((tok, tIdx) => {
            if (tok.groupId === null) {
              return (
                <span key={tIdx} className="text-[#8a8275] whitespace-pre">
                  {tok.text}
                </span>
              );
            }
            const pal = RHYME_PALETTE[tok.groupId % RHYME_PALETTE.length];
            return (
              <span
                key={tIdx}
                className="px-1 -mx-0.5 rounded-[3px] whitespace-pre font-medium"
                style={{
                  color: pal.color,
                  backgroundColor: pal.bg,
                  boxShadow: `inset 0 -1px 0 ${pal.border}`,
                }}
              >
                {tok.text}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
