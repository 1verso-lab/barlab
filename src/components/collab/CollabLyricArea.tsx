import { useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Download, Loader2, MessageSquare, Plus, Quote, RefreshCw, Save, Trash2,
} from 'lucide-react';
import { analyzeSongRhymes, RHYME_PALETTE } from '../../lib/rhymeHighlighter';
import { countLineSyllables, estimateBars } from '../../lib/syllableCounter';
import {
  BLOCK_TYPE_LABELS,
  type BlockType,
  type CollabMember,
  type CollabProjectDetail,
  type EditorView,
  type LyricBlock,
} from '../../types';
import { BlockLineRow } from '../editor/BlockLineRow';
import { WorkspaceSubBar } from '../editor/WorkspaceSubBar';
import { ScratchpadPanel } from '../tools/ScratchpadPanel';
import { CustomSelect } from '../ui/CustomSelect';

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

interface CollabLyricAreaProps {
  detail: CollabProjectDetail | null;
  loadingDetail: boolean;
  saving: boolean;
  error: string | null;
  notice: string | null;
  members: CollabMember[];
  rhymeHighlight: boolean;
  currentPlaybackSec: number;
  activeTarget: { blockId: string; lineId: string } | null;
  setActiveTarget: (target: { blockId: string; lineId: string } | null) => void;
  lineRefs: React.MutableRefObject<Map<string, HTMLTextAreaElement>>;
  onChangeTitle: (title: string) => void;
  onReload: () => void;
  onPullToPersonal: () => void;
  onSave: () => void;
  onUpdateBlock: (blockId: string, updater: (b: LyricBlock) => LyricBlock) => void;
  onAddBlock: (type: BlockType) => void;
  onMoveBlock: (blockId: string, dir: 'up' | 'down') => void;
  onDeleteBlock: (blockId: string) => void;
  onAddLineAfter: (blockId: string, afterLineId?: string) => string;
  onMoveFocus: (fromLineId: string, delta: -1 | 1) => void;
  onStampAndAdvance: () => void;
  onRequestSeek: (sec: number, autoplay?: boolean, applyPreRoll?: boolean, pause?: boolean) => void;
  onQuoteToChat: (target: { blockId: string; blockLabel: string; quoteText?: string }) => void;
  editorView: EditorView;
  onChangeView: (view: EditorView) => void;
  scratchpad: string;
  onChangeScratchpad: (val: string) => void;
  onInsertScratchToVerse: (text: string) => void;
  leftOpen?: boolean;
  onToggleLeft?: () => void;
  rightOpen?: boolean;
  onToggleRight?: () => void;
  ipadMode?: boolean;
}

export function CollabLyricArea({
  detail, loadingDetail, saving, error, notice, members, rhymeHighlight,
  currentPlaybackSec, activeTarget, setActiveTarget, lineRefs, onChangeTitle,
  onReload, onPullToPersonal, onSave, onUpdateBlock, onAddBlock, onMoveBlock,
  onDeleteBlock, onAddLineAfter, onMoveFocus, onStampAndAdvance, onRequestSeek,
  onQuoteToChat, editorView, onChangeView, scratchpad, onChangeScratchpad,
  onInsertScratchToVerse, leftOpen = false, onToggleLeft, rightOpen = false, onToggleRight,
  ipadMode = false,
}: CollabLyricAreaProps) {
  const blockRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [focusedRhymeByBlock, setFocusedRhymeByBlock] = useState<Record<string, number | null>>({});

  const totalLines = detail
    ? detail.blocks.reduce(
        (acc, b) => acc + b.lines.filter((l) => (l.takes[l.activeTakeIndex]?.text ?? '').trim()).length,
        0,
      )
    : 0;
  const totalSyll = detail
    ? detail.blocks.reduce(
        (acc, b) =>
          acc + b.lines.reduce((la, l) => la + countLineSyllables(l.takes[l.activeTakeIndex]?.text ?? ''), 0),
        0,
      )
    : 0;

  const focusLineById = (lineId: string) => {
    const el = lineRefs.current.get(lineId);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const scratchLineCount = scratchpad.trim()
    ? scratchpad.split('\n').filter((l) => l.trim()).length
    : 0;

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col studio-grid-bg">
      {detail && (
        <WorkspaceSubBar
          editorView={editorView}
          onChangeView={onChangeView}
          scratchLineCount={scratchLineCount}
          title={detail.title}
          titlePlaceholder="Tên project collab..."
          onChangeTitle={onChangeTitle}
          leftOpen={leftOpen}
          onToggleLeft={onToggleLeft}
          leftTitle={leftOpen ? 'Ẩn danh sách project' : 'Mở danh sách project'}
          rightOpen={rightOpen}
          onToggleRight={onToggleRight}
          rightTitle={rightOpen ? 'Ẩn Trao đổi & Vần' : 'Mở Trao đổi & Vần'}
          rightActions={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onReload}
                className="w-8 h-8 flex items-center justify-center rounded-md border border-[#353029] bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0]"
                title="Tải mới từ D1"
                aria-label="Tải mới từ D1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onPullToPersonal}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-[#353029] bg-[#1e1b17] text-[#d8d0c2] hover:border-[#6f9e8e]/60 text-xs"
                title="Chép bản này về Phòng Viết cá nhân"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Về cá nhân</span>
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="btn-primary h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md text-xs whitespace-nowrap"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Lưu chung</span>
              </button>
            </div>
          }
        />
      )}

      {detail && editorView === 'scratchpad' ? (
        <div role="tabpanel" aria-labelledby="tab-scratchpad" className="flex-1 min-h-0 w-full">
          <ScratchpadPanel
            ipadMode={ipadMode}
            valueOverride={scratchpad}
            onChangeOverride={onChangeScratchpad}
            onInsertToVerseOverride={onInsertScratchToVerse}
          />
        </div>
      ) : (
        <main
          role="tabpanel"
          aria-labelledby="tab-verse"
          className={`flex-1 min-h-0 overflow-y-auto ${ipadMode ? 'px-5 sm:px-9 py-4 pb-32' : 'px-3 sm:px-6 py-4 pb-20'}`}
        >
          {loadingDetail ? (
            <div className="py-20 flex items-center justify-center gap-2 font-mono text-xs text-[#aba293]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang tải project chung...
            </div>
          ) : !detail ? (
            <div className="py-20 text-center text-sm text-[#756d61]">
              Chọn hoặc tạo 1 project collab {ipadMode ? 'từ nút Ô trái trên bảng nổi' : 'bên trái'} để bắt đầu làm chung.
            </div>
          ) : (
            <div className={`${ipadMode ? 'max-w-[840px] space-y-4' : 'max-w-4xl space-y-5'} mx-auto`}>
              {ipadMode && detail.blocks.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 ipad-no-select">
                  {detail.blocks.map((blk) => (
                    <button
                      key={blk.id}
                      type="button"
                      onClick={() => blockRefs.current.get(blk.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="min-h-[34px] px-3 rounded-full border border-[#3a342c] bg-[#1a1815] active:border-[#e09f3e]/65 active:text-[#f0be71] font-mono text-[11px] text-[#cfc6b6] whitespace-nowrap shrink-0"
                    >
                      {blk.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2b2722]">
                <input
                  type="text"
                  value={detail.title}
                  onChange={(e) => onChangeTitle(e.target.value)}
                  placeholder="Tên project collab..."
                  aria-label="Tên project collab"
                  className="sm:hidden font-display bg-transparent text-base font-medium text-[#f3ede0] px-1.5 py-0.5 rounded border border-transparent focus:border-[#e2a241]/55 min-w-0 flex-1"
                />
                <div className="flex items-center gap-2 font-mono text-[11px] text-[#9a9183]">
                  <span className="px-2 py-0.5 rounded bg-[#221f1a] border border-[#353029] text-[#e2a241]">
                    {detail.bpm} BPM
                  </span>
                  <span>
                    {detail.blocks.length}B · {totalLines} câu · <span className="text-[#e09f3e]">{totalSyll} âm</span>
                  </span>
                </div>
              </div>

              {error && <div className="p-2.5 rounded-lg border border-[#d46642]/50 bg-[#d46642]/10 text-xs text-[#f2a089]">{error}</div>}
              {notice && <div className="p-2.5 rounded-lg border border-[#6f9e8e]/50 bg-[#6f9e8e]/10 text-xs text-[#a5d2c0]">{notice}</div>}

          <div className="space-y-4">
            {detail.blocks.map((block, bIdx) => {
              const lineTexts = block.lines.map((l) => l.takes[l.activeTakeIndex]?.text ?? '');
              const syllCounts = lineTexts.map((t) => countLineSyllables(t));
              const blkSyll = syllCounts.reduce((a, b) => a + b, 0);
              const nonEmpty = syllCounts.filter((c) => c > 0);
              const avgSyll = nonEmpty.length ? nonEmpty.reduce((a, b) => a + b, 0) / nonEmpty.length : 0;
              const estBars = estimateBars(blkSyll, detail.bpm);
              const rhymeAnalysis = rhymeHighlight ? analyzeSongRhymes(lineTexts) : null;
              const rawFocus = focusedRhymeByBlock[block.id] ?? null;
              const focusedRhymeGroup =
                rawFocus !== null && rhymeAnalysis?.legend.some((g) => g.groupId === rawFocus) ? rawFocus : null;
              const isBlockFocused = activeTarget?.blockId === block.id;

              return (
                <section
                  key={block.id}
                  ref={(el) => {
                    if (el) blockRefs.current.set(block.id, el);
                    else blockRefs.current.delete(block.id);
                  }}
                  className={`studio-card overflow-hidden transition-all scroll-mt-3 ${isBlockFocused ? 'block-card-active' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#2e2923] bg-[#211e1a]/90">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase tracking-wider shrink-0 ${BLOCK_BADGE_STYLES[block.type] ?? BLOCK_BADGE_STYLES.verse}`}>
                        {BLOCK_TYPE_LABELS[block.type] ?? 'Verse'}
                      </span>
                      <input
                        type="text"
                        value={block.label}
                        onChange={(e) => onUpdateBlock(block.id, (b) => ({ ...b, label: e.target.value }))}
                        className="font-display bg-transparent text-base font-medium text-[#f3ede0] px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#3c362e] focus:border-[#e2a241]/55 min-w-0 w-28 sm:w-40"
                      />
                      <span className="font-mono text-[10px] text-[#9a9183] hidden sm:inline whitespace-nowrap">
                        {block.lines.length} dòng · {blkSyll} âm · ~{estBars} bar
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <CustomSelect
                        size="xs"
                        value={block.assignee ?? ''}
                        onChange={(val) => onUpdateBlock(block.id, (b) => ({ ...b, assignee: val || undefined }))}
                        placeholder="Phân vai"
                        className="min-w-[116px]"
                        ariaLabel="Phân vai người phụ trách block"
                        options={[
                          { value: '', label: 'Chưa phân vai' },
                          ...members.map((m) => ({ value: m.handle, label: `@${m.handle}`, meta: m.role })),
                        ]}
                      />
                      <button
                        onClick={() => onQuoteToChat({ blockId: block.id, blockLabel: block.label })}
                        className={`${ipadMode ? 'min-w-[32px] min-h-[32px]' : 'px-2 py-1'} inline-flex items-center justify-center rounded-md border border-[#353029] text-[#aba293] hover:text-[#f0be71]`}
                        title="Góp ý cho block này"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => onMoveBlock(block.id, 'up')} disabled={bIdx === 0} className={`${ipadMode ? 'min-w-[32px] min-h-[32px] flex items-center justify-center' : 'p-1'} rounded text-[#8c8477] hover:text-[#f3ede0] disabled:opacity-30`}>
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => onMoveBlock(block.id, 'down')} disabled={bIdx === detail.blocks.length - 1} className={`${ipadMode ? 'min-w-[32px] min-h-[32px] flex items-center justify-center' : 'p-1'} rounded text-[#8c8477] hover:text-[#f3ede0] disabled:opacity-30`}>
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => onDeleteBlock(block.id)} className={`${ipadMode ? 'min-w-[32px] min-h-[32px] flex items-center justify-center' : 'p-1'} rounded text-[#8c8477] hover:text-[#f2a089]`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {rhymeHighlight && rhymeAnalysis && rhymeAnalysis.legend.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 px-4 py-1.5 border-b border-[#26231e] bg-[#171512]">
                      <span className="font-mono text-[10px] text-[#756d61] mr-1">VẦN:</span>
                      {rhymeAnalysis.legend.map((g) => {
                        const pal = RHYME_PALETTE[(g.colorIdx ?? g.groupId) % RHYME_PALETTE.length];
                        const isSelected = focusedRhymeGroup === g.groupId;
                        return (
                          <button
                            key={g.groupId}
                            type="button"
                            onClick={() => setFocusedRhymeByBlock((prev) => ({ ...prev, [block.id]: isSelected ? null : g.groupId }))}
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] border transition-all ${
                              isSelected ? 'ring-1 ring-[#efe9dc]/60 brightness-110' : focusedRhymeGroup !== null ? 'opacity-40' : ''
                            }`}
                            style={{ color: pal.color, backgroundColor: pal.bg, borderColor: pal.border }}
                          >
                            -{g.rime} ×{g.count}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="divide-y divide-[#23201c]">
                    {block.lines.map((line, lIdx) => {
                      const text = lineTexts[lIdx];
                      const syll = syllCounts[lIdx];
                      return (
                        <BlockLineRow
                          key={line.id}
                          blockId={block.id}
                          line={line}
                          idx={lIdx}
                          text={text}
                          syll={syll}
                          isFocused={activeTarget?.blockId === block.id && activeTarget?.lineId === line.id}
                          isLinePlaying={false}
                          isLongWarning={syll > 0 && avgSyll >= 5 && Math.abs(syll - avgSyll) >= 4.5}
                          karaokeMode={false}
                          rhymeHighlight={rhymeHighlight}
                          focusedRhymeGroup={focusedRhymeGroup}
                          tokens={rhymeAnalysis?.lineTokens[lIdx]}
                          canDeleteLine={block.lines.length > 1}
                          currentPlaybackSec={currentPlaybackSec}
                          rowRef={() => undefined}
                          focusLineRef={(id, el) => {
                            if (el) lineRefs.current.set(id, el);
                            else lineRefs.current.delete(id);
                          }}
                          onMoveFocus={onMoveFocus}
                          onFocusLineId={focusLineById}
                          onSetActive={() => setActiveTarget({ blockId: block.id, lineId: line.id })}
                          onBlurLine={() => setActiveTarget(null)}
                          onUpdateText={(val) =>
                            onUpdateBlock(block.id, (b) => ({
                              ...b,
                              lines: b.lines.map((l) =>
                                l.id === line.id
                                  ? { ...l, takes: l.takes.map((t, ti) => (ti === l.activeTakeIndex ? { ...t, text: val } : t)) }
                                  : l,
                              ),
                            }))
                          }
                          onAddLineAfter={() => onAddLineAfter(block.id, line.id)}
                          onDeleteLine={() =>
                            onUpdateBlock(block.id, (b) => ({ ...b, lines: b.lines.filter((l) => l.id !== line.id) }))
                          }
                          onAddTake={() =>
                            onUpdateBlock(block.id, (b) => ({
                              ...b,
                              lines: b.lines.map((l) => {
                                if (l.id !== line.id) return l;
                                const cur = l.takes[l.activeTakeIndex]?.text ?? '';
                                const nextTakes = [...l.takes, { id: `tk_${Date.now()}`, text: cur, createdAt: new Date().toISOString() }];
                                return { ...l, takes: nextTakes, activeTakeIndex: nextTakes.length - 1 };
                              }),
                            }))
                          }
                          onSwitchTake={(tIdx) =>
                            onUpdateBlock(block.id, (b) => ({
                              ...b,
                              lines: b.lines.map((l) => (l.id === line.id ? { ...l, activeTakeIndex: tIdx } : l)),
                            }))
                          }
                          onDeleteTake={(tIdx) =>
                            onUpdateBlock(block.id, (b) => ({
                              ...b,
                              lines: b.lines.map((l) => {
                                if (l.id !== line.id || l.takes.length <= 1) return l;
                                const nextTakes = l.takes.filter((_, i) => i !== tIdx);
                                return { ...l, takes: nextTakes, activeTakeIndex: Math.min(l.activeTakeIndex, nextTakes.length - 1) };
                              }),
                            }))
                          }
                          onSetCue={(sec) =>
                            onUpdateBlock(block.id, (b) => ({
                              ...b,
                              lines: b.lines.map((l) => (l.id === line.id ? { ...l, cueSec: sec } : l)),
                            }))
                          }
                          onSeekPause={(sec) => onRequestSeek(sec, false, false, true)}
                          onStampAndAdvance={onStampAndAdvance}
                          ipadMode={ipadMode}
                          extraAction={
                            text.trim() ? (
                              <button
                                type="button"
                                onClick={() => onQuoteToChat({ blockId: block.id, blockLabel: block.label, quoteText: text.trim() })}
                                className={ipadMode ? 'min-h-[36px] px-2 inline-flex items-center gap-1 rounded-lg border border-[#3a342c] bg-[#1b1915] text-[11px] font-mono text-[#f0be71]' : 'p-1 rounded text-[#8c8477] hover:text-[#f0be71]'}
                                title="Trích dẫn câu này vào Trao đổi"
                              >
                                <Quote className="w-3.5 h-3.5" />
                                {ipadMode && <span>Trích</span>}
                              </button>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </div>

                  <div className="px-4 py-2 border-t border-[#26231e] bg-[#171512]">
                    <button onClick={() => onAddLineAfter(block.id)} className="inline-flex items-center gap-1 text-xs text-[#9a9183] hover:text-[#e2a241] transition-colors">
                      <Plus className="w-3.5 h-3.5" />
                      Thêm câu
                    </button>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-[#756d61] mr-1">+ THÊM BLOCK:</span>
            {BLOCK_TYPES.map((t) => (
              <button key={t} onClick={() => onAddBlock(t)} className="px-2.5 py-1 rounded-lg border border-[#353029] bg-[#1a1815] hover:border-[#e2a241]/60 hover:text-[#f0be71] text-[#aba293] font-mono text-[11px] transition-colors">
                + {BLOCK_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          </div>
        )}
      </main>
      )}
    </div>
  );
}
