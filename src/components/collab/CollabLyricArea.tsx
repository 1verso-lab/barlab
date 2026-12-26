import {
  ArrowDown,
  ArrowUp,
  Download,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  Quote,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { analyzeSongRhymes, RHYME_PALETTE } from '../../lib/rhymeEngine';
import { countLineSyllables, estimateBars } from '../../lib/syllableCounter';
import {
  BLOCK_TYPE_LABELS,
  type BlockType,
  type CollabMember,
  type CollabProjectDetail,
  type LyricBlock,
} from '../../types';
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
  activeTarget: { blockId: string; lineId: string } | null;
  setActiveTarget: (target: { blockId: string; lineId: string } | null) => void;
  lineRefs: React.MutableRefObject<Map<string, HTMLInputElement>>;
  onChangeTitle: (title: string) => void;
  onReload: () => void;
  onPullToPersonal: () => void;
  onSave: () => void;
  onUpdateBlock: (blockId: string, updater: (b: LyricBlock) => LyricBlock) => void;
  onAddBlock: (type: BlockType) => void;
  onMoveBlock: (blockId: string, dir: 'up' | 'down') => void;
  onDeleteBlock: (blockId: string) => void;
  onAddLineAfter: (blockId: string, afterLineId?: string) => void;
  onMoveFocus: (fromLineId: string, delta: -1 | 1) => void;
  onRequestSeek: (sec: number, autoplay?: boolean, applyPreRoll?: boolean) => void;
  onQuoteToChat: (target: { blockId: string; blockLabel: string; quoteText?: string }) => void;
}

export function CollabLyricArea({
  detail,
  loadingDetail,
  saving,
  error,
  notice,
  members,
  rhymeHighlight,
  activeTarget,
  setActiveTarget,
  lineRefs,
  onChangeTitle,
  onReload,
  onPullToPersonal,
  onSave,
  onUpdateBlock,
  onAddBlock,
  onMoveBlock,
  onDeleteBlock,
  onAddLineAfter,
  onMoveFocus,
  onRequestSeek,
  onQuoteToChat,
}: CollabLyricAreaProps) {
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

  return (
    <main className="flex-1 min-w-0 overflow-y-auto studio-grid-bg px-3 sm:px-6 py-5 pb-20">
      {loadingDetail ? (
        <div className="py-20 flex items-center justify-center gap-2 font-mono text-xs text-[#aba293]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Đang tải project chung...
        </div>
      ) : !detail ? (
        <div className="py-20 text-center text-sm text-[#756d61]">
          Chọn hoặc tạo 1 project collab bên trái để bắt đầu làm chung.
        </div>
      ) : (
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2e2923]">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <input
                type="text"
                value={detail.title}
                onChange={(e) => onChangeTitle(e.target.value)}
                className="font-display bg-transparent text-xl font-semibold text-[#f3ede0] px-1.5 py-0.5 rounded-lg border border-transparent hover:border-[#353029] focus:border-[#e2a241]/55 min-w-0 w-52 sm:w-64"
              />
              <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-[#221f1a] border border-[#353029] text-[#e2a241]">
                {detail.bpm} BPM
              </span>
              <span className="font-mono text-[11px] text-[#9a9183] hidden sm:inline">
                {detail.blocks.length} block · {totalLines} câu · {totalSyll} âm
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onReload}
                className="p-2 rounded-lg border border-[#353029] bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0]"
                title="Tải mới từ D1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onPullToPersonal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#353029] bg-[#1e1b17] text-[#d8d0c2] hover:border-[#6f9e8e]/60 text-xs"
                title="Chép bản này về Phòng Viết cá nhân"
              >
                <Download className="w-3.5 h-3.5" />
                Về cá nhân
              </button>
              <button
                onClick={onSave}
                disabled={saving}
                className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Lưu chung
              </button>
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg border border-[#d46642]/50 bg-[#d46642]/10 text-xs text-[#f2a089]">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-2.5 rounded-lg border border-[#6f9e8e]/50 bg-[#6f9e8e]/10 text-xs text-[#a5d2c0]">
              {notice}
            </div>
          )}

          <div className="space-y-4">
            {detail.blocks.map((block, bIdx) => {
              const lineTexts = block.lines.map((l) => l.takes[l.activeTakeIndex]?.text ?? '');
              const syllCounts = lineTexts.map((t) => countLineSyllables(t));
              const blkSyll = syllCounts.reduce((a, b) => a + b, 0);
              const nonEmpty = syllCounts.filter((c) => c > 0);
              const avgSyll = nonEmpty.length ? nonEmpty.reduce((a, b) => a + b, 0) / nonEmpty.length : 0;
              const estBars = estimateBars(blkSyll, detail.bpm);
              const rhymeAnalysis = rhymeHighlight ? analyzeSongRhymes(lineTexts) : null;
              const isBlockFocused = activeTarget?.blockId === block.id;

              return (
                <section
                  key={block.id}
                  className={`studio-card overflow-hidden transition-all ${isBlockFocused ? 'block-card-active' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#2e2923] bg-[#211e1a]/90">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase tracking-wider shrink-0 ${
                          BLOCK_BADGE_STYLES[block.type] ?? BLOCK_BADGE_STYLES.verse
                        }`}
                      >
                        {BLOCK_TYPE_LABELS[block.type] ?? 'Verse'}
                      </span>
                      <input
                        type="text"
                        value={block.label}
                        onChange={(e) => onUpdateBlock(block.id, (b) => ({ ...b, label: e.target.value }))}
                        className="font-display bg-transparent text-base font-medium text-[#f3ede0] px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#3c362e] focus:border-[#e2a241]/55 min-w-0 w-32 sm:w-40"
                      />
                      <span className="font-mono text-[10px] text-[#9a9183] hidden sm:inline">
                        {block.lines.length} dòng · {blkSyll} âm · ~{estBars} bar
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <CustomSelect
                        size="xs"
                        value={block.assignee ?? ''}
                        onChange={(val) => onUpdateBlock(block.id, (b) => ({ ...b, assignee: val || undefined }))}
                        placeholder="Phân vai"
                        className="min-w-[125px]"
                        ariaLabel="Phân vai người phụ trách block"
                        options={[
                          { value: '', label: 'Chưa phân vai' },
                          ...members.map((m) => ({ value: m.handle, label: `@${m.handle}`, meta: m.role })),
                        ]}
                      />
                      <button
                        onClick={() => onQuoteToChat({ blockId: block.id, blockLabel: block.label })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#353029] text-[#aba293] hover:text-[#f0be71] text-[11px]"
                        title="Góp ý cho block này"
                      >
                        <MessageSquare className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => onMoveBlock(block.id, 'up')}
                        disabled={bIdx === 0}
                        className="p-1 rounded text-[#8c8477] hover:text-[#f3ede0] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onMoveBlock(block.id, 'down')}
                        disabled={bIdx === detail.blocks.length - 1}
                        className="p-1 rounded text-[#8c8477] hover:text-[#f3ede0] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteBlock(block.id)}
                        className="p-1 rounded text-[#8c8477] hover:text-[#f2a089]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {rhymeHighlight && rhymeAnalysis && rhymeAnalysis.legend.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 px-4 py-1.5 border-b border-[#26231e] bg-[#171512]">
                      <span className="font-mono text-[10px] text-[#756d61] mr-1">VẦN:</span>
                      {rhymeAnalysis.legend.map((g) => {
                        const pal = RHYME_PALETTE[g.groupId % RHYME_PALETTE.length];
                        return (
                          <span
                            key={g.groupId}
                            className="px-1.5 py-0.5 rounded font-mono text-[10px] border"
                            style={{ color: pal.color, backgroundColor: pal.bg, borderColor: pal.border }}
                          >
                            -{g.rime} ×{g.count}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="divide-y divide-[#23201c]">
                    {block.lines.map((line, lIdx) => {
                      const text = lineTexts[lIdx];
                      const syll = syllCounts[lIdx];
                      const isFocused = activeTarget?.blockId === block.id && activeTarget?.lineId === line.id;
                      const isLongWarning = syll > 0 && avgSyll >= 5 && Math.abs(syll - avgSyll) >= 4.5;
                      const tokens = rhymeAnalysis?.lineTokens[lIdx];
                      const hasRhyme = Boolean(tokens?.some((t) => t.groupId !== null));

                      return (
                        <div
                          key={line.id}
                          className={`group px-4 py-2.5 transition-colors border-l-2 ${
                            isFocused ? 'border-l-[#e2a241]/75 bg-[#23201b]/85' : 'border-l-transparent hover:bg-[#1f1c18]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] select-none">
                              {line.cueSec != null && (
                                <button
                                  onClick={() => onRequestSeek(line.cueSec!, true, true)}
                                  className="px-1.5 py-0.5 rounded text-[9px] border border-[#6c9a8b]/45 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] transition-colors"
                                  title={`Tua tới câu này (${formatTime(line.cueSec)})`}
                                >
                                  {formatTime(line.cueSec)}
                                </button>
                              )}
                              <span className="text-[#6c6459] w-4 text-right">{String(lIdx + 1).padStart(2, '0')}</span>
                              <span
                                className={`min-w-[22px] text-center px-1 rounded text-[10px] border ${
                                  syll === 0
                                    ? 'text-[#5a5349] border-transparent'
                                    : isLongWarning
                                      ? 'text-[#e07a5f] border-[#d1603d]/50 bg-[#d1603d]/10'
                                      : 'text-[#a89f90] border-[#332f29] bg-[#141311]'
                                }`}
                              >
                                {syll > 0 ? String(syll).padStart(2, '0') : '--'}
                              </span>
                            </div>

                            <input
                              ref={(el) => {
                                if (el) lineRefs.current.set(line.id, el);
                                else lineRefs.current.delete(line.id);
                              }}
                              type="text"
                              value={text}
                              onFocus={() => setActiveTarget({ blockId: block.id, lineId: line.id })}
                              onChange={(e) => {
                                const val = e.target.value;
                                onUpdateBlock(block.id, (b) => ({
                                  ...b,
                                  lines: b.lines.map((l) =>
                                    l.id === line.id
                                      ? { ...l, takes: l.takes.map((t, ti) => (ti === l.activeTakeIndex ? { ...t, text: val } : t)) }
                                      : l,
                                  ),
                                }));
                              }}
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
                                } else if (e.key === 'Enter') {
                                  e.preventDefault();
                                  onAddLineAfter(block.id, line.id);
                                } else if (e.key === 'Backspace' && text === '' && block.lines.length > 1) {
                                  e.preventDefault();
                                  onMoveFocus(line.id, -1);
                                  onUpdateBlock(block.id, (b) => ({ ...b, lines: b.lines.filter((l) => l.id !== line.id) }));
                                }
                              }}
                              placeholder={lIdx === 0 ? 'Viết câu mở đầu... (Tab xuống câu tiếp)' : '...'}
                              className="flex-1 min-w-0 bg-transparent text-[16px] leading-relaxed text-[#f3ede0] placeholder:text-[#665e53] py-0.5 focus:outline-none"
                            />

                            <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                              {line.takes.length > 1 && (
                                <div className="flex items-center gap-0.5 bg-[#141311] border border-[#332f29] rounded p-0.5">
                                  {line.takes.map((tk, tIdx) => (
                                    <button
                                      key={tk.id}
                                      onClick={() =>
                                        onUpdateBlock(block.id, (b) => ({
                                          ...b,
                                          lines: b.lines.map((l) => (l.id === line.id ? { ...l, activeTakeIndex: tIdx } : l)),
                                        }))
                                      }
                                      className={`px-1.5 py-0.5 rounded font-mono text-[9px] ${
                                        tIdx === line.activeTakeIndex ? 'bg-[#e2a241]/25 text-[#e2a241]' : 'text-[#8c8477] hover:text-[#f3ede0]'
                                      }`}
                                    >
                                      {String.fromCharCode(65 + tIdx)}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <button
                                onClick={() =>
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
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#332f29] bg-[#141311] text-[#8c8477] hover:text-[#e2a241] font-mono text-[10px]"
                                title="Thêm Take mới cho câu này"
                              >
                                <Layers className="w-2.5 h-2.5" />
                                +T
                              </button>
                              {text.trim() && (
                                <button
                                  onClick={() => onQuoteToChat({ blockId: block.id, blockLabel: block.label, quoteText: text.trim() })}
                                  className="p-1 rounded text-[#8c8477] hover:text-[#f0be71]"
                                  title="Trích dẫn câu này vào Trao đổi"
                                >
                                  <Quote className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {rhymeHighlight && hasRhyme && tokens && (
                            <div className="mt-1 pl-12 pr-2 text-[13px] leading-relaxed flex flex-wrap gap-y-0.5">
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
                                    style={{ color: pal.color, backgroundColor: pal.bg, boxShadow: `inset 0 -1px 0 ${pal.border}` }}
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

                  <div className="px-4 py-2 border-t border-[#26231e] bg-[#171512]">
                    <button
                      onClick={() => onAddLineAfter(block.id)}
                      className="inline-flex items-center gap-1 text-xs text-[#9a9183] hover:text-[#e2a241] transition-colors"
                    >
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
              <button
                key={t}
                onClick={() => onAddBlock(t)}
                className="px-2.5 py-1 rounded-lg border border-[#353029] bg-[#1a1815] hover:border-[#e2a241]/60 hover:text-[#f0be71] text-[#aba293] font-mono text-[11px] transition-colors"
              >
                + {BLOCK_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
