import { useRef, useState } from 'react';
import { ArrowLeftToLine, BookmarkPlus, Clock, CornerDownLeft } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { countLineSyllables } from '../../lib/syllableCounter';
import { useBarLabStore } from '../../store/useBarLabStore';

interface ScratchpadPanelProps {
  ipadMode?: boolean;
  valueOverride?: string;
  onChangeOverride?: (next: string) => void;
  onInsertToVerseOverride?: (text: string) => void;
}

export function ScratchpadPanel({
  ipadMode = false,
  valueOverride,
  onChangeOverride,
  onInsertToVerseOverride,
}: ScratchpadPanelProps) {
  const {
    songs,
    activeSongId,
    currentPlaybackSec,
    updateSongMeta,
    insertTextIntoActiveLine,
    addPunchline,
  } = useBarLabStore();

  const activeSong = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const isControlled = valueOverride !== undefined;
  const value = isControlled ? valueOverride : activeSong?.scratchpad ?? '';
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const setScratchValue = (next: string) => {
    if (onChangeOverride) onChangeOverride(next);
    else if (activeSong) updateSongMeta(activeSong.id, { scratchpad: next });
  };

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 1600);
  };

  const getSelectedOrCurrentLine = (): string => {
    const el = textareaRef.current;
    if (!el) return '';
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) {
      return el.value.slice(start, end).trim();
    }
    const lineStart = el.value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const rawEnd = el.value.indexOf('\n', start);
    const lineEnd = rawEnd === -1 ? el.value.length : rawEnd;
    return el.value.slice(lineStart, lineEnd).trim();
  };

  const handleInsertNewline = () => {
    const el = textareaRef.current;
    if (!el) {
      setScratchValue(`${value}\n`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const nextVal = `${value.slice(0, start)}\n${value.slice(end)}`;
    setScratchValue(nextVal);
    window.requestAnimationFrame(() => {
      const pos = start + 1;
      el.focus();
      el.setSelectionRange(pos, pos);
      if (pos >= nextVal.length - 2) {
        el.scrollTop = el.scrollHeight;
      }
    });
  };

  const handleStampTime = () => {
    const el = textareaRef.current;
    const tag = `[${formatTime(currentPlaybackSec)}] `;
    if (!el) {
      setScratchValue(`${value}${value ? '\n' : ''}${tag}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const prefix = start > 0 && value[start - 1] !== '\n' ? '\n' : '';
    const insertion = `${prefix}${tag}`;
    const nextVal = value.slice(0, start) + insertion + value.slice(end);
    setScratchValue(nextVal);
    window.requestAnimationFrame(() => {
      const pos = start + insertion.length;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const handleInsertToVerse = () => {
    const text = getSelectedOrCurrentLine();
    if (!text) {
      flashNotice('Chưa có chữ để chèn');
      return;
    }
    if (onInsertToVerseOverride) onInsertToVerseOverride(text);
    else insertTextIntoActiveLine(text, 'newline');
    flashNotice('Đã chèn vào Verse');
  };

  const handleSavePunchline = () => {
    const text = getSelectedOrCurrentLine();
    if (!text) {
      flashNotice('Chưa có chữ để lưu');
      return;
    }
    addPunchline(text, '', ['nháp']);
    flashNotice('Đã lưu vào kho Punchline');
  };

  const lines = value ? value.split('\n') : [];
  const lineCount = lines.filter((l) => l.trim()).length;
  const syllCount = lines.reduce((acc, l) => acc + countLineSyllables(l), 0);
  const btnHeight = ipadMode ? 'min-h-[38px]' : 'min-h-[34px]';

  return (
    <div className="h-full w-full flex flex-col bg-[#141311]">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => setScratchValue(e.target.value)}
        placeholder="Ghi tự do bất cứ câu, vần, flow hay ý tưởng nào đang nảy ra khi phiêu nhạc..."
        spellCheck={false}
        className={`font-lyric flex-1 w-full resize-none bg-[#141311] text-[#efe9dc] placeholder:text-[#665e53] focus:outline-none px-4 sm:px-8 lg:px-12 py-4 sm:py-6 ${
          ipadMode ? 'text-[18px] leading-[1.9] pb-28' : 'text-[16px] sm:text-[17px] leading-[1.85] pb-10'
        }`}
      />

      <div className="px-3 sm:px-6 lg:px-10 py-2.5 border-t border-[#2c2822] bg-[#191714] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={handleInsertNewline}
            className={`inline-flex items-center gap-1.5 ${btnHeight} px-3 py-1.5 rounded-md border border-[#e09f3e]/55 bg-[#e09f3e]/15 hover:bg-[#e09f3e]/25 text-[#f0be71] font-mono text-[11px] transition-colors`}
            title="Chèn xuống dòng tại vị trí con trỏ (tiện cho Apple Pencil Scribble trên iPad)"
          >
            <CornerDownLeft className="w-3.5 h-3.5" />
            Xuống dòng
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={handleStampTime}
            className={`inline-flex items-center gap-1.5 ${btnHeight} px-3 py-1.5 rounded-md border border-[#332f29] bg-[#1f1c18] hover:border-[#6c9a8b]/60 text-[#8fc2b1] font-mono text-[11px] transition-colors`}
            title="Chèn mốc thời gian beat hiện tại vào nháp"
          >
            <Clock className="w-3.5 h-3.5" />
            @ Mốc
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={handleInsertToVerse}
            className={`inline-flex items-center gap-1.5 ${btnHeight} px-3 py-1.5 rounded-md border border-[#332f29] bg-[#1f1c18] hover:border-[#e09f3e]/55 text-[#d3cbbd] hover:text-[#f0be71] font-mono text-[11px] transition-colors`}
            title="Chèn đoạn đang bôi đen (hoặc dòng con trỏ) xuống Verse đang mở"
          >
            <ArrowLeftToLine className="w-3.5 h-3.5" />
            Chèn vào Verse
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={handleSavePunchline}
            className={`inline-flex items-center gap-1.5 ${btnHeight} px-3 py-1.5 rounded-md border border-[#332f29] bg-[#1f1c18] hover:border-[#81b29a]/55 text-[#d3cbbd] hover:text-[#8fc2b1] font-mono text-[11px] transition-colors`}
            title="Lưu đoạn đang bôi đen (hoặc dòng con trỏ) vào kho Punchline"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Punchline
          </button>
        </div>

        <div className="font-mono text-[11px] truncate">
          {notice ? (
            <span className="text-[#8fc2b1]">{notice}</span>
          ) : (
            <span className="text-[#8c8477]">
              {lineCount} dòng · <span className="text-[#e09f3e]">{syllCount} âm tiết</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
