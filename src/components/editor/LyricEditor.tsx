import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AlignJustify,
  Crosshair,
  FolderOpen,
  Layers,
  ListPlus,
  Mic2,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';
import { BLOCK_TYPE_LABELS, type BlockType, type LyricBlock } from '../../types';
import { countLineSyllables, estimateBars } from '../../lib/syllableCounter';
import { analyzeSongRhymes, RHYME_PALETTE } from '../../lib/rhymeEngine';
import { formatTime } from '../../lib/audioEngine';
import { detectBlockCadence } from '../../lib/rhythmGrid';

const BLOCK_TYPES: BlockType[] = ['intro', 'verse', 'pre-hook', 'hook', 'chorus', 'bridge', 'outro'];

const BLOCK_BADGE_STYLES: Record<BlockType, string> = {
  intro: 'border-[#6c8ead]/50 text-[#84a9c9] bg-[#6c8ead]/10',
  verse: 'border-[#e09f3e]/50 text-[#e09f3e] bg-[#e09f3e]/10',
  'pre-hook': 'border-[#9b72aa]/50 text-[#b794c4] bg-[#9b72aa]/10',
  hook: 'border-[#d1603d]/50 text-[#e07a5f] bg-[#d1603d]/10',
  chorus: 'border-[#c97a40]/55 text-[#e69a5c] bg-[#c97a40]/12',
  bridge: 'border-[#6c9a8b]/50 text-[#81b29a] bg-[#6c9a8b]/10',
  outro: 'border-[#8c8477]/50 text-[#b5ad9e] bg-[#8c8477]/10',
};

function BlockCard({
  block,
  bpm,
  rhymeHighlight,
  isFirst,
  isLast,
  focusLineRef,
  onMoveFocus,
  onFocusLineId,
}: {
  block: LyricBlock;
  bpm: number;
  rhymeHighlight: boolean;
  isFirst: boolean;
  isLast: boolean;
  focusLineRef: (lineId: string, el: HTMLInputElement | null) => void;
  onMoveFocus: (fromLineId: string, delta: -1 | 1) => void;
  onFocusLineId: (lineId: string) => void;
}) {
  const {
    activeLine,
    setActiveLine,
    updateBlockLabel,
    moveBlock,
    deleteBlock,
    updateLineText,
    addLineAfter,
    deleteLine,
    addTake,
    switchTake,
    deleteTake,
    setLineCue,
    requestSeek,
    loopSection,
    autoSpaceBlockLineCues,
    extrapolateBlockCues,
    currentPlaybackSec,
    leadSeconds,
    setLeadSeconds,
    karaokeMode,
    stampAndAdvanceLine,
  } = useBarLabStore();

  const [leadDraft, setLeadDraft] = useState(String(leadSeconds));
  useEffect(() => {
    setLeadDraft(String(leadSeconds));
  }, [leadSeconds]);

  const isBlockActive = activeLine?.blockId === block.id;
  const hasLineCues = block.lines.some((l) => l.cueSec != null);
  const isBlockPlaying =
    block.startSec != null && block.endSec != null
      ? currentPlaybackSec >= block.startSec && currentPlaybackSec < block.endSec
      : hasLineCues;

  // Follow Playhead: tìm dòng gần nhất đã đi qua cueSec (chạy mượt kể cả khi block chưa gán startSec/endSec)
  const playingLineIdx = useMemo(() => {
    let best = -1;
    let bestSec = -1;
    block.lines.forEach((l, i) => {
      if (l.cueSec != null && l.cueSec <= currentPlaybackSec + 0.08 && l.cueSec >= bestSec) {
        best = i;
        bestSec = l.cueSec;
      }
    });
    if (block.endSec != null && currentPlaybackSec >= block.endSec) return -1;
    return best;
  }, [block.lines, block.endSec, currentPlaybackSec]);

  const lineRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Tự động cuộn mượt dòng đang hát vào giữa màn hình khi bật Karaoke / Teleprompter
  useEffect(() => {
    if (!karaokeMode || !isBlockPlaying || playingLineIdx < 0) return;
    const playingLine = block.lines[playingLineIdx];
    if (!playingLine) return;
    const rowEl = lineRowRefs.current.get(playingLine.id);
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [karaokeMode, isBlockPlaying, playingLineIdx, block.lines]);

  const lineTexts = useMemo(
    () => block.lines.map((l) => l.takes[l.activeTakeIndex]?.text ?? ''),
    [block.lines],
  );

  const syllableCounts = useMemo(
    () => lineTexts.map((t) => countLineSyllables(t)),
    [lineTexts],
  );

  const totalSyllables = syllableCounts.reduce((a, b) => a + b, 0);
  const nonEmptyCounts = syllableCounts.filter((c) => c > 0);
  const avgSyll = nonEmptyCounts.length
    ? nonEmptyCounts.reduce((a, b) => a + b, 0) / nonEmptyCounts.length
    : 0;
  const estBars = estimateBars(totalSyllables, bpm);

  const cadence = useMemo(() => detectBlockCadence(block.lines), [block.lines]);

  const rhymeAnalysis = useMemo(
    () => (rhymeHighlight ? analyzeSongRhymes(lineTexts) : null),
    [rhymeHighlight, lineTexts],
  );

  return (
    <section
      className={`studio-card overflow-hidden transition-all ${
        isBlockPlaying
          ? 'border-[#6f9e8e]/70 shadow-[0_12px_36px_rgba(0,0,0,0.4),0_0_0_1px_rgba(111,158,142,0.22)]'
          : isBlockActive
            ? 'block-card-active'
            : ''
      }`}
    >
      {/* Header block */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#2e2923] bg-[#211e1a]/90">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase tracking-wider shrink-0 ${BLOCK_BADGE_STYLES[block.type]}`}
          >
            {BLOCK_TYPE_LABELS[block.type]}
          </span>
          <input
            type="text"
            value={block.label}
            onChange={(e) => updateBlockLabel(block.id, e.target.value)}
            className="font-display bg-transparent text-base font-medium text-[#f3ede0] px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#3c362e] focus:border-[#e2a241]/55 min-w-0 w-36 sm:w-44"
            aria-label="Tên block"
          />

          {block.startSec != null && (
            <div className="inline-flex items-center rounded border border-[#e09f3e]/45 bg-[#e09f3e]/10 font-mono text-[10px] text-[#e09f3e] shrink-0">
              <button
                onClick={() => requestSeek(block.startSec!, true, false)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 hover:bg-[#e09f3e]/20"
                title="Tua tới đúng đầu phần này & phát"
              >
                <Play className="w-2.5 h-2.5" />
                {formatTime(block.startSec)}
              </button>
              {block.endSec != null && block.endSec > block.startSec && (
                <>
                  <button
                    onClick={() => loopSection(block.startSec!, block.endSec!)}
                    className="px-1.5 py-0.5 border-l border-[#e09f3e]/30 hover:bg-[#e09f3e]/20"
                    title="Lặp riêng phần này"
                  >
                    <Repeat className="w-2.5 h-2.5" />
                  </button>
                  <button
                    onClick={() => autoSpaceBlockLineCues(block.id)}
                    className="px-1.5 py-0.5 border-l border-[#e09f3e]/30 hover:bg-[#e09f3e]/20"
                    title="Chia đều mốc giờ cho từng câu trong block"
                  >
                    <AlignJustify className="w-2.5 h-2.5" />
                  </button>
                </>
              )}
            </div>
          )}

          {cadence && (
            <button
              onClick={() => extrapolateBlockCues(block.id)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#6c9a8b]/45 bg-[#6c9a8b]/10 hover:bg-[#6c9a8b]/22 text-[#8fc2b1] font-mono text-[10px] shrink-0 transition-colors"
              title={`Tự nối mốc các câu còn lại cách nhau ${cadence.stepSec}s theo nhịp câu hiện tại`}
            >
              <span>Nối +{cadence.stepSec.toFixed(1).replace(/\.0$/, '')}s</span>
            </button>
          )}

          {/* Cụm tiến/lùi tương đối từ mốc đang phát hiện tại (tách riêng để không nhầm với mốc đầu Block) */}
          <div
            className="inline-flex items-center rounded border border-[#3a342c] bg-[#161412] font-mono text-[10px] text-[#a0988a] shrink-0"
            title="Tiến / lùi tính từ vị trí beat đang phát hiện tại"
          >
            <button
              onClick={() => requestSeek(Math.max(0, currentPlaybackSec - leadSeconds), true, false)}
              className="px-1.5 py-0.5 hover:bg-[#2a2621] hover:text-[#efe9dc] border-r border-[#2d2923]"
              title={`Lùi ${leadSeconds}s từ mốc đang phát`}
            >
              -{leadSeconds}s
            </button>
            <input
              type="text"
              inputMode="numeric"
              value={leadDraft}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                setLeadDraft(raw);
                const parsed = parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 1) {
                  setLeadSeconds(Math.min(30, parsed));
                }
              }}
              onBlur={() => {
                const parsed = parseInt(leadDraft, 10);
                if (Number.isNaN(parsed) || parsed < 1) {
                  setLeadDraft(String(leadSeconds));
                } else {
                  const clamped = Math.min(30, parsed);
                  setLeadSeconds(clamped);
                  setLeadDraft(String(clamped));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="w-7 px-0.5 py-0.5 bg-transparent text-center text-[10px] text-[#e09f3e] focus:outline-none"
              aria-label="Số giây tiến lùi"
            />
            <button
              onClick={() => requestSeek(currentPlaybackSec + leadSeconds, true, false)}
              className="px-1.5 py-0.5 hover:bg-[#2a2621] hover:text-[#efe9dc] border-l border-[#2d2923]"
              title={`Tiến ${leadSeconds}s từ mốc đang phát`}
            >
              +{leadSeconds}s
            </button>
          </div>

          <span className="font-mono text-[10px] text-[#8c8477] hidden sm:inline">
            {block.lines.length} dòng · {totalSyllables} âm · ~{estBars} bar
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => moveBlock(block.id, 'up')}
            disabled={isFirst}
            className="p-1 rounded text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2c2822] disabled:opacity-30"
            title="Chuyển block lên"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => moveBlock(block.id, 'down')}
            disabled={isLast}
            className="p-1 rounded text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2c2822] disabled:opacity-30"
            title="Chuyển block xuống"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => deleteBlock(block.id)}
            className="p-1 rounded text-[#8c8477] hover:text-[#d1603d] hover:bg-[#d1603d]/15"
            title="Xóa block"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Legend vần nổi bật */}
      {rhymeHighlight && rhymeAnalysis && rhymeAnalysis.legend.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-3.5 py-1.5 border-b border-[#25221d] bg-[#171512]">
          <span className="font-mono text-[10px] text-[#6f685d] mr-1">VẦN:</span>
          {rhymeAnalysis.legend.map((g) => {
            const pal = RHYME_PALETTE[g.groupId % RHYME_PALETTE.length];
            return (
              <span
                key={g.groupId}
                className="px-1.5 py-0.5 rounded font-mono text-[10px] border"
                style={{
                  color: pal.color,
                  backgroundColor: pal.bg,
                  borderColor: pal.border,
                }}
              >
                -{g.rime} ×{g.count}
              </span>
            );
          })}
        </div>
      )}

      {/* Danh sách dòng */}
      <div className="divide-y divide-[#23201c]">
        {block.lines.map((line, idx) => {
          const text = lineTexts[idx];
          const syll = syllableCounts[idx];
          const isFocused = activeLine?.blockId === block.id && activeLine?.lineId === line.id;
          const isLinePlaying = isBlockPlaying && idx === playingLineIdx;
          const isLongWarning = syll > 0 && avgSyll >= 5 && Math.abs(syll - avgSyll) >= 4.5;
          const tokens = rhymeAnalysis?.lineTokens[idx];
          const hasAnyRhymeToken = Boolean(tokens?.some((t) => t.groupId !== null));

          return (
            <div
              key={line.id}
              ref={(el) => {
                if (el) lineRowRefs.current.set(line.id, el);
                else lineRowRefs.current.delete(line.id);
              }}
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
                {/* Mốc tua / số dòng / số âm tiết */}
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] select-none justify-end">
                  {line.cueSec != null ? (
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        onClick={() => requestSeek(line.cueSec!, true, true)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setLineCue(block.id, line.id, null);
                        }}
                        className="px-1.5 py-0.5 rounded text-[9px] border border-[#6c9a8b]/45 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] transition-colors"
                        title={`Tua tới câu này (${formatTime(line.cueSec)}) · chuột phải để xóa mốc`}
                      >
                        {formatTime(line.cueSec)}
                      </button>
                      <button
                        onClick={() => setLineCue(block.id, line.id, currentPlaybackSec)}
                        className="p-0.5 rounded text-[#554f46] hover:text-[#e09f3e] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                        title="Cập nhật lại mốc câu này theo vị trí beat hiện tại"
                      >
                        <Crosshair className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setLineCue(block.id, line.id, currentPlaybackSec)}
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

                {/* Ô nhập liệu (giữ input gốc để IME tiếng Việt gõ mượt 100%, không lệch con trỏ) */}
                <input
                  ref={(el) => focusLineRef(line.id, el)}
                  type="text"
                  value={text}
                  onFocus={() => setActiveLine({ blockId: block.id, lineId: line.id })}
                  onChange={(e) => updateLineText(block.id, line.id, e.target.value)}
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
                      stampAndAdvanceLine();
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      const newId = addLineAfter(block.id, line.id, '');
                      window.requestAnimationFrame(() => onFocusLineId(newId));
                    } else if (e.key === 'Backspace' && text === '' && block.lines.length > 1) {
                      e.preventDefault();
                      onMoveFocus(line.id, -1);
                      deleteLine(block.id, line.id);
                    }
                  }}
                  placeholder={idx === 0 ? 'Gõ câu mở đầu... (Tab xuống câu tiếp, Enter thêm bar, Alt+Enter tap mốc)' : 'Tab: câu tiếp · Enter: thêm dòng · Alt+Enter: tap mốc'}
                  className={`flex-1 min-w-0 bg-transparent leading-relaxed placeholder:text-[#665e53] py-0.5 focus:outline-none transition-all ${
                    karaokeMode && isLinePlaying
                      ? 'text-[19px] font-medium text-[#fff9ec] tracking-[0.01em]'
                      : 'text-[16px] text-[#f3ede0]'
                  }`}
                />

                {/* Multi-Take & xóa dòng */}
                <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                  {line.takes.length > 1 && (
                    <div className="flex items-center gap-0.5 bg-[#141311] border border-[#332f29] rounded p-0.5">
                      {line.takes.map((tk, tIdx) => (
                        <button
                          key={tk.id}
                          onClick={() => switchTake(block.id, line.id, tIdx)}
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
                        onClick={() => deleteTake(block.id, line.id, line.activeTakeIndex)}
                        className="px-1 text-[#6f685d] hover:text-[#d1603d]"
                        title="Xóa take đang chọn"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => addTake(block.id, line.id)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#332f29] bg-[#141311] hover:border-[#e09f3e]/50 text-[#8c8477] hover:text-[#e09f3e] font-mono text-[10px]"
                    title="Tạo bản nháp mới (Take B/C) cho câu này"
                  >
                    <Layers className="w-2.5 h-2.5" />
                    +T
                  </button>

                  {block.lines.length > 1 && (
                    <button
                      onClick={() => deleteLine(block.id, line.id)}
                      className="p-1 rounded text-[#6f685d] hover:text-[#d1603d]"
                      title="Xóa dòng"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Dải tô màu vần trực quan (hiển thị ngay dưới dòng khi bật Rhyme Highlighter & có khớp vần) */}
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
        })}
      </div>

      {/* Nút thêm dòng */}
      <div className="px-3 py-1.5 border-t border-[#25221d] bg-[#171512]">
        <button
          onClick={() => addLineAfter(block.id)}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#8c8477] hover:text-[#e09f3e] transition-colors py-0.5"
        >
          <Plus className="w-3 h-3" />
          Thêm câu
        </button>
      </div>
    </section>
  );
}

export function LyricEditor({ onRequestOpenBeat }: { onRequestOpenBeat?: () => void }) {
  const {
    songs,
    activeSongId,
    updateSongMeta,
    addBlock,
    rhymeHighlight,
    activeLine,
    createStarterVerse,
    karaokeMode,
    toggleKaraokeMode,
    focusLineRequest,
  } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const lineRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  useEffect(() => {
    if (!focusLineRequest) return;
    const el = lineRefs.current.get(focusLineRequest.lineId);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [focusLineRequest]);

  if (!song) return null;

  const isEmptyDraft =
    song.blocks.length === 1 &&
    song.blocks[0].lines.length === 1 &&
    !(song.blocks[0].lines[0].takes[0]?.text ?? '').trim();

  const totalLines = song.blocks.reduce(
    (acc, b) => acc + b.lines.filter((l) => (l.takes[l.activeTakeIndex]?.text ?? '').trim()).length,
    0,
  );
  const totalSyll = song.blocks.reduce(
    (acc, b) =>
      acc + b.lines.reduce((la, l) => la + countLineSyllables(l.takes[l.activeTakeIndex]?.text ?? ''), 0),
    0,
  );

  const orderedLineIds = useMemo(
    () => song.blocks.flatMap((b) => b.lines.map((l) => l.id)),
    [song.blocks],
  );

  const focusLineById = (lineId: string) => {
    const el = lineRefs.current.get(lineId);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const handleMoveFocus = (fromLineId: string, delta: -1 | 1) => {
    const idx = orderedLineIds.indexOf(fromLineId);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < orderedLineIds.length) {
      focusLineById(orderedLineIds[nextIdx]);
    }
  };

  const handleRef = (lineId: string, el: HTMLInputElement | null) => {
    if (el) {
      lineRefs.current.set(lineId, el);
      if (activeLine?.lineId === lineId && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        // Không cướp focus khi người dùng đang thao tác ngoài editor
      }
    } else {
      lineRefs.current.delete(lineId);
    }
  };

  return (
    <main className="h-full overflow-y-auto studio-grid-bg px-3 sm:px-6 py-5 pb-28">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Thông tin bài hát dạng nhãn băng cassette tối giản */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2b2722]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <input
              type="text"
              value={song.mood}
              onChange={(e) => updateSongMeta(song.id, { mood: e.target.value })}
              placeholder="Ghi chú vibe / mood (vd: boom bap · đêm mưa)..."
              className="bg-transparent text-xs font-mono text-[#a0988a] placeholder:text-[#5e584e] px-2 py-1 rounded border border-transparent hover:border-[#332f29] focus:border-[#e09f3e]/50 w-64 max-w-full"
            />
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-[#8c8477]">
            <button
              onClick={toggleKaraokeMode}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors ${
                karaokeMode
                  ? 'border-[#e09f3e]/65 bg-[#e09f3e]/16 text-[#f0be71]'
                  : 'border-[#332f29] bg-[#1a1815] text-[#a0988a] hover:text-[#efe9dc] hover:border-[#464037]'
              }`}
              title="Chế độ Karaoke / Teleprompter: tự phóng to & cuộn theo câu đang phát trên beat để kiểm tra flow"
            >
              <Mic2 className="w-3 h-3" />
              <span>Karaoke</span>
            </button>
            <span>{song.blocks.length} BLOCK</span>
            <span>·</span>
            <span>{totalLines} CÂU</span>
            <span>·</span>
            <span className="text-[#e09f3e]">{totalSyll} ÂM TIẾT</span>
          </div>
        </div>

        {/* Danh sách các block */}
        <div className="space-y-4">
          {song.blocks.map((block, idx) => (
            <BlockCard
              key={block.id}
              block={block}
              bpm={song.bpm}
              rhymeHighlight={rhymeHighlight}
              isFirst={idx === 0}
              isLast={idx === song.blocks.length - 1}
              focusLineRef={handleRef}
              onMoveFocus={handleMoveFocus}
              onFocusLineId={focusLineById}
            />
          ))}
        </div>

        {/* Gợi ý bắt đầu nhanh cho bản nháp mới */}
        {isEmptyDraft && (
          <div className="rounded-lg border border-dashed border-[#464037] bg-[#1a1815]/70 px-4 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#b5ad9e] leading-relaxed">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#e09f3e] mb-0.5">
                Phòng thu sẵn sàng
              </div>
              Nạp beat để BarLab tự nhận diện BPM, tách <span className="text-[#efe9dc]">Intro / Verse / Hook</span> và gắn mốc tua từng câu.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onRequestOpenBeat && (
                <button
                  onClick={onRequestOpenBeat}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/15 hover:bg-[#e09f3e]/25 text-[#e09f3e] font-mono text-[11px]"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Chọn từ Kho Beat
                </button>
              )}
              <button
                onClick={() => createStarterVerse(8)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#3a342c] bg-[#211e1a] hover:border-[#6c9a8b]/60 text-[#d3cbbd] hover:text-[#8fc2b1] font-mono text-[11px]"
              >
                <ListPlus className="w-3.5 h-3.5" />
                Khung Verse 8 câu
              </button>
            </div>
          </div>
        )}

        {/* Thêm Block mới */}
        <div className="pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-[#6f685d] mr-1">+ THÊM BLOCK:</span>
            {BLOCK_TYPES.map((t) => (
              <button
                key={t}
                onClick={() => addBlock(t)}
                className="px-2.5 py-1 rounded border border-[#332f29] bg-[#1a1815] hover:border-[#e09f3e]/60 hover:text-[#e09f3e] text-[#a0988a] font-mono text-[11px] transition-colors"
              >
                + {BLOCK_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
