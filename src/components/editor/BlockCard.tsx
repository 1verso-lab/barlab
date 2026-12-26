import { useEffect, useMemo, useRef, useState } from 'react';
import { AlignJustify, ArrowDown, ArrowUp, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';
import { BLOCK_TYPE_LABELS, type BlockType, type LyricBlock } from '../../types';
import { countLineSyllables, estimateBars } from '../../lib/syllableCounter';
import { analyzeSongRhymes, RHYME_PALETTE } from '../../lib/rhymeEngine';
import { formatTime } from '../../lib/audioEngine';
import { detectBlockCadence } from '../../lib/lineCadence';
import { BlockLineRow } from './BlockLineRow';

const BLOCK_BADGE_STYLES: Record<BlockType, string> = {
  intro: 'border-[#6c8ead]/50 text-[#84a9c9] bg-[#6c8ead]/10',
  verse: 'border-[#e09f3e]/50 text-[#e09f3e] bg-[#e09f3e]/10',
  'pre-hook': 'border-[#9b72aa]/50 text-[#b794c4] bg-[#9b72aa]/10',
  hook: 'border-[#d1603d]/50 text-[#e07a5f] bg-[#d1603d]/10',
  chorus: 'border-[#c97a40]/55 text-[#e69a5c] bg-[#c97a40]/12',
  bridge: 'border-[#6c9a8b]/50 text-[#81b29a] bg-[#6c9a8b]/10',
  outro: 'border-[#8c8477]/50 text-[#b5ad9e] bg-[#8c8477]/10',
};

interface BlockCardProps {
  block: LyricBlock;
  bpm: number;
  rhymeHighlight: boolean;
  isFirst: boolean;
  isLast: boolean;
  focusLineRef: (lineId: string, el: HTMLTextAreaElement | null) => void;
  onMoveFocus: (fromLineId: string, delta: -1 | 1) => void;
  onFocusLineId: (lineId: string) => void;
  ipadMode?: boolean;
  cardRef?: (el: HTMLElement | null) => void;
}

export function BlockCard({
  block,
  bpm,
  rhymeHighlight,
  isFirst,
  isLast,
  focusLineRef,
  onMoveFocus,
  onFocusLineId,
  ipadMode = false,
  cardRef,
}: BlockCardProps) {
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
  const [focusedRhymeGroup, setFocusedRhymeGroup] = useState<number | null>(null);
  useEffect(() => {
    setLeadDraft(String(leadSeconds));
  }, [leadSeconds]);

  const isBlockActive = activeLine?.blockId === block.id;
  const hasLineCues = block.lines.some((l) => l.cueSec != null);
  const isBlockPlaying =
    block.startSec != null && block.endSec != null
      ? currentPlaybackSec >= block.startSec && currentPlaybackSec < block.endSec
      : hasLineCues;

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

  useEffect(() => {
    if (!karaokeMode || !isBlockPlaying || playingLineIdx < 0) return;
    const playingLine = block.lines[playingLineIdx];
    if (!playingLine) return;
    lineRowRefs.current.get(playingLine.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [karaokeMode, isBlockPlaying, playingLineIdx, block.lines]);

  const lineTexts = useMemo(
    () => block.lines.map((l) => l.takes[l.activeTakeIndex]?.text ?? ''),
    [block.lines],
  );
  const syllableCounts = useMemo(() => lineTexts.map((t) => countLineSyllables(t)), [lineTexts]);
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

  useEffect(() => {
    if (
      focusedRhymeGroup !== null &&
      (!rhymeAnalysis || !rhymeAnalysis.legend.some((g) => g.groupId === focusedRhymeGroup))
    ) {
      setFocusedRhymeGroup(null);
    }
  }, [focusedRhymeGroup, rhymeAnalysis]);

  return (
    <section
      ref={cardRef}
      className={`studio-card overflow-hidden transition-all scroll-mt-3 ${
        isBlockPlaying
          ? 'border-[#6f9e8e]/70 shadow-[0_12px_36px_rgba(0,0,0,0.4),0_0_0_1px_rgba(111,158,142,0.22)]'
          : isBlockActive
            ? 'block-card-active'
            : ''
      }`}
    >
      {/* Row 1: Identity + (on iPad consolidated cue/cadence) + Order */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#2a2520] bg-[#211e1a]/90">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase tracking-wider shrink-0 ${BLOCK_BADGE_STYLES[block.type]}`}
          >
            {BLOCK_TYPE_LABELS[block.type]}
          </span>
          <input
            type="text"
            value={block.label}
            onChange={(e) => updateBlockLabel(block.id, e.target.value)}
            className="font-display bg-transparent text-base font-medium text-[#f3ede0] px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#3c362e] focus:border-[#e2a241]/55 min-w-0 w-28 sm:w-40"
            aria-label="Tên block"
          />
          {ipadMode && block.startSec != null && (
            <div className="inline-flex items-center rounded border border-[#e09f3e]/45 bg-[#e09f3e]/10 font-mono text-[10px] text-[#e09f3e] shrink-0">
              <button
                onClick={() => requestSeek(block.startSec!, false, false, true)}
                className="inline-flex items-center gap-1 min-h-[30px] px-2 hover:bg-[#e09f3e]/20"
                title="Tua tới đầu phần & tạm dừng"
              >
                <Clock className="w-2.5 h-2.5" />
                {formatTime(block.startSec)}
              </button>
              {block.endSec != null && block.endSec > block.startSec && (
                <button
                  onClick={() => loopSection(block.startSec!, block.endSec!)}
                  className="min-h-[30px] px-2 border-l border-[#e09f3e]/30 hover:bg-[#e09f3e]/20"
                  title="Lặp riêng phần này"
                >
                  <Repeat className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          {ipadMode && cadence && (
            <button
              onClick={() => extrapolateBlockCues(block.id)}
              className="min-h-[30px] inline-flex items-center px-2 rounded border border-[#6c9a8b]/45 bg-[#6c9a8b]/10 text-[#8fc2b1] font-mono text-[10px] shrink-0"
            >
              Nối +{cadence.stepSec.toFixed(1).replace(/\.0$/, '')}s
            </button>
          )}
          <span className="font-mono text-[10px] text-[#8c8477] hidden sm:inline whitespace-nowrap">
            {block.lines.length} dòng · {totalSyllables} âm · ~{estBars} bar
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => moveBlock(block.id, 'up')}
            disabled={isFirst}
            className={`${ipadMode ? 'min-w-[32px] min-h-[32px] flex items-center justify-center' : 'p-1'} rounded text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2c2822] disabled:opacity-30`}
            title="Chuyển block lên"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => moveBlock(block.id, 'down')}
            disabled={isLast}
            className={`${ipadMode ? 'min-w-[32px] min-h-[32px] flex items-center justify-center' : 'p-1'} rounded text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2c2822] disabled:opacity-30`}
            title="Chuyển block xuống"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => deleteBlock(block.id)}
            className={`${ipadMode ? 'min-w-[32px] min-h-[32px] flex items-center justify-center' : 'p-1'} rounded text-[#8c8477] hover:text-[#d1603d] hover:bg-[#d1603d]/15`}
            title="Xóa block"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Beat & Timing sub-bar (ẩn trên iPad để nhường chỗ viết lời) */}
      {!ipadMode && (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-[#25221d] bg-[#191613]">
        <div className="flex flex-wrap items-center gap-1.5">
          {block.startSec != null && (
            <div className="inline-flex items-center rounded border border-[#e09f3e]/45 bg-[#e09f3e]/10 font-mono text-[10px] text-[#e09f3e] shrink-0">
              <button
                onClick={() => requestSeek(block.startSec!, false, false, true)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 hover:bg-[#e09f3e]/20"
                title="Tua tới đầu phần & tạm dừng để chỉnh"
              >
                <Clock className="w-2.5 h-2.5" />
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
        </div>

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
              if (e.key === 'Enter') e.currentTarget.blur();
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
      </div>
      )}

      {/* Legend vần nổi bật (bấm để lọc riêng 1 nhóm vần) */}
      {rhymeHighlight && rhymeAnalysis && rhymeAnalysis.legend.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-3.5 py-1.5 border-b border-[#25221d] bg-[#171512]">
          <span className="font-mono text-[10px] text-[#6f685d] mr-1">VẦN:</span>
          {rhymeAnalysis.legend.map((g) => {
            const pal = RHYME_PALETTE[(g.colorIdx ?? g.groupId) % RHYME_PALETTE.length];
            const isSelected = focusedRhymeGroup === g.groupId;
            return (
              <button
                key={g.groupId}
                type="button"
                onClick={() => setFocusedRhymeGroup((prev) => (prev === g.groupId ? null : g.groupId))}
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] border transition-all ${
                  isSelected
                    ? 'ring-1 ring-[#efe9dc]/60 brightness-110'
                    : focusedRhymeGroup !== null
                      ? 'opacity-40 hover:opacity-85'
                      : 'hover:brightness-110'
                }`}
                style={{ color: pal.color, backgroundColor: pal.bg, borderColor: pal.border }}
                title="Bấm để lọc riêng nhóm vần này (bấm lại để hiện tất cả)"
              >
                -{g.rime} ×{g.count}
              </button>
            );
          })}
          {focusedRhymeGroup !== null && (
            <button
              type="button"
              onClick={() => setFocusedRhymeGroup(null)}
              className="px-1.5 py-0.5 rounded font-mono text-[10px] text-[#8c8477] hover:text-[#efe9dc] border border-[#332f29]"
            >
              Bỏ lọc
            </button>
          )}
        </div>
      )}

      {/* Danh sách dòng */}
      <div className="divide-y divide-[#23201c]">
        {block.lines.map((line, idx) => {
          const syll = syllableCounts[idx];
          return (
            <BlockLineRow
              key={line.id}
              blockId={block.id}
              line={line}
              idx={idx}
              text={lineTexts[idx]}
              syll={syll}
              isFocused={activeLine?.blockId === block.id && activeLine?.lineId === line.id}
              isLinePlaying={isBlockPlaying && idx === playingLineIdx}
              isLongWarning={syll > 0 && avgSyll >= 5 && Math.abs(syll - avgSyll) >= 4.5}
              karaokeMode={karaokeMode}
              rhymeHighlight={rhymeHighlight}
              focusedRhymeGroup={focusedRhymeGroup}
              tokens={rhymeAnalysis?.lineTokens[idx]}
              canDeleteLine={block.lines.length > 1}
              currentPlaybackSec={currentPlaybackSec}
              rowRef={(el) => {
                if (el) lineRowRefs.current.set(line.id, el);
                else lineRowRefs.current.delete(line.id);
              }}
              focusLineRef={focusLineRef}
              onMoveFocus={onMoveFocus}
              onFocusLineId={onFocusLineId}
              onSetActive={() => setActiveLine({ blockId: block.id, lineId: line.id })}
              onBlurLine={() => setActiveLine(null)}
              onUpdateText={(val) => updateLineText(block.id, line.id, val)}
              onAddLineAfter={() => addLineAfter(block.id, line.id, '')}
              onDeleteLine={() => deleteLine(block.id, line.id)}
              onAddTake={() => addTake(block.id, line.id)}
              onSwitchTake={(tIdx) => switchTake(block.id, line.id, tIdx)}
              onDeleteTake={(tIdx) => deleteTake(block.id, line.id, tIdx)}
              onSetCue={(sec) => setLineCue(block.id, line.id, sec)}
              onSeekPause={(sec) => requestSeek(sec, false, false, true)}
              onStampAndAdvance={stampAndAdvanceLine}
              ipadMode={ipadMode}
            />
          );
        })}
      </div>

      {/* Footer: Thêm dòng + gợi ý phím tắt nhẹ 1 lần */}
      <div className="flex items-center justify-between gap-2 px-4 py-1.5 border-t border-[#25221d] bg-[#171512]">
        <button
          onClick={() => addLineAfter(block.id)}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#8c8477] hover:text-[#e09f3e] transition-colors py-0.5"
        >
          <Plus className="w-3 h-3" />
          Thêm câu
        </button>
        <span className="hidden sm:inline font-mono text-[10px] text-[#5e584e]">
          Tab: câu tiếp · Enter: thêm dòng · Alt+Enter: tap mốc
        </span>
      </div>
    </section>
  );
}
