import { useEffect, useMemo, useRef } from 'react';
import { FolderOpen, ListPlus, Mic2 } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';
import { BLOCK_TYPE_LABELS, type BlockType } from '../../types';
import { countLineSyllables } from '../../lib/syllableCounter';
import { ScratchpadPanel } from '../tools/ScratchpadPanel';
import { BlockCard } from './BlockCard';
import { WorkspaceSubBar } from './WorkspaceSubBar';

const BLOCK_TYPES: BlockType[] = ['intro', 'verse', 'pre-hook', 'hook', 'chorus', 'bridge', 'outro'];

export function LyricEditor({
  onRequestOpenBeat,
  ipadMode = false,
  leftDrawerOpen = false,
  onToggleLeftDrawer,
  toolsDrawerOpen = false,
  onToggleToolsDrawer,
}: {
  onRequestOpenBeat?: () => void;
  ipadMode?: boolean;
  leftDrawerOpen?: boolean;
  onToggleLeftDrawer?: () => void;
  toolsDrawerOpen?: boolean;
  onToggleToolsDrawer?: () => void;
}) {
  const {
    songs,
    activeSongId,
    updateSongMeta,
    addBlock,
    rhymeHighlight,
    activeLine,
    setActiveLine,
    createStarterVerse,
    karaokeMode,
    toggleKaraokeMode,
    focusLineRequest,
    editorView,
    setEditorView,
  } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const lineRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const blockRefs = useRef<Map<string, HTMLElement>>(new Map());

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
  const scratchLineCount = song.scratchpad?.trim()
    ? song.scratchpad.split('\n').filter((l) => l.trim()).length
    : 0;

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
      const nextId = orderedLineIds[nextIdx];
      if (ipadMode) {
        const owner = song.blocks.find((b) => b.lines.some((l) => l.id === nextId));
        if (owner) setActiveLine({ blockId: owner.id, lineId: nextId });
      }
      window.requestAnimationFrame(() => focusLineById(nextId));
    }
  };

  const handleRef = (lineId: string, el: HTMLTextAreaElement | null) => {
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
    <div className="h-full flex flex-col studio-grid-bg">
      <WorkspaceSubBar
        editorView={editorView}
        onChangeView={setEditorView}
        scratchLineCount={scratchLineCount}
        title={song.title}
        titlePlaceholder="Tên bài hát..."
        onChangeTitle={(title) => updateSongMeta(song.id, { title })}
        leftOpen={leftDrawerOpen}
        onToggleLeft={onToggleLeftDrawer}
        leftTitle={leftDrawerOpen ? 'Ẩn danh sách bài hát' : 'Mở danh sách bài hát'}
        rightOpen={toolsDrawerOpen}
        onToggleRight={onToggleToolsDrawer}
        rightTitle={toolsDrawerOpen ? 'Ẩn công cụ' : 'Mở công cụ'}
        rightActions={
          editorView === 'verse' ? (
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#8c8477]">
              <button
                type="button"
                onClick={toggleKaraokeMode}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border transition-colors shrink-0 ${
                  karaokeMode
                    ? 'border-[#e09f3e]/65 bg-[#e09f3e]/16 text-[#f0be71]'
                    : 'border-[#332f29] bg-[#1a1815] text-[#a0988a] hover:text-[#efe9dc] hover:border-[#464037]'
                }`}
                title="Chế độ Karaoke / Teleprompter: tự phóng to & cuộn theo câu đang phát trên beat để kiểm tra flow"
              >
                <Mic2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Karaoke</span>
              </button>
              <span className="hidden xl:inline whitespace-nowrap">
                {song.blocks.length}B · {totalLines} câu · <span className="text-[#e09f3e]">{totalSyll} âm</span>
              </span>
            </div>
          ) : undefined
        }
      />

      <div className="flex-1 min-h-0">
        {editorView === 'scratchpad' ? (
          <div role="tabpanel" aria-labelledby="tab-scratchpad" className="h-full w-full">
            <ScratchpadPanel ipadMode={ipadMode} />
          </div>
        ) : (
          <main
            role="tabpanel"
            aria-labelledby="tab-verse"
            className={`h-full overflow-y-auto ${ipadMode ? 'px-5 sm:px-9 py-4 pb-32' : 'px-3 sm:px-6 py-4 pb-28'}`}
          >
            <div className={`${ipadMode ? 'max-w-[840px]' : 'max-w-4xl'} mx-auto ${ipadMode ? 'space-y-4' : 'space-y-5'}`}>
              {/* Thanh nhảy nhanh giữa các Section chỉ hiện trên iPad */}
              {ipadMode && song.blocks.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 ipad-no-select">
                  {song.blocks.map((blk) => (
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

              {/* Thông tin bài hát gọn (hiện ô tên bài trên mobile hẹp) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2b2722]">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
                  <input
                    type="text"
                    value={song.title}
                    onChange={(e) => updateSongMeta(song.id, { title: e.target.value })}
                    placeholder="Tên bài hát..."
                    aria-label="Tên bài hát"
                    className="sm:hidden font-display bg-transparent text-base font-medium text-[#f3ede0] placeholder:text-[#756d61] px-2 py-0.5 rounded border border-transparent focus:border-[#e09f3e]/50"
                  />
                  <input
                    type="text"
                    value={song.mood}
                    onChange={(e) => updateSongMeta(song.id, { mood: e.target.value })}
                    placeholder="Ghi chú vibe / mood (vd: boom bap · đêm mưa)..."
                    className="bg-transparent text-xs font-mono text-[#a0988a] placeholder:text-[#5e584e] px-2 py-1 rounded border border-transparent hover:border-[#332f29] focus:border-[#e09f3e]/50 w-72 max-w-full"
                  />
                </div>
                <span className="font-mono text-[11px] text-[#8c8477] xl:hidden whitespace-nowrap">
                  {song.blocks.length}B · {totalLines} câu · <span className="text-[#e09f3e]">{totalSyll} âm</span>
                </span>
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
                    ipadMode={ipadMode}
                    cardRef={(el) => {
                      if (el) blockRefs.current.set(block.id, el);
                      else blockRefs.current.delete(block.id);
                    }}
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
        )}
      </div>
    </div>
  );
}
