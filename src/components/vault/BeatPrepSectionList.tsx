import { Loader2, Play, Repeat, Tag, Trash2 } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { detectTagsFromTitleAndBpm, PRESET_BEAT_TAGS } from '../../lib/beatTagger';
import { askAiAssist } from '../../lib/sync';
import { BLOCK_TYPE_LABELS, type BeatItem, type BeatSection, type BlockType } from '../../types';
import { ALL_SECTION_TYPES, SECTION_COLORS } from '../beat/beatConstants';
import { CustomSelect } from '../ui/CustomSelect';

interface BeatPrepMetadataProps {
  item: BeatItem;
  bpm: number;
  tagsDraft: string;
  setTagsDraft: (val: string) => void;
  tagging: boolean;
  setTagging: (val: boolean) => void;
  openRouterKey: string;
  aiModel: string;
  onSavePatch: (patch: Partial<BeatItem>) => void;
}

export function BeatPrepMetadata({
  item,
  bpm,
  tagsDraft,
  setTagsDraft,
  tagging,
  setTagging,
  openRouterKey,
  aiModel,
  onSavePatch,
}: BeatPrepMetadataProps) {
  const currentTags = tagsDraft
    .split(',')
    .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
    .filter(Boolean);

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-4">
          <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Tên Beat</label>
          <input
            type="text"
            value={item.title}
            onChange={(e) => onSavePatch({ title: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc]"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Producer</label>
          <input
            type="text"
            value={item.producer ?? ''}
            onChange={(e) => onSavePatch({ producer: e.target.value })}
            placeholder="vd: prod. xyz"
            className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc] placeholder:text-[#5e584e]"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Tone / Key</label>
          <input
            type="text"
            value={item.musicalKey ?? ''}
            onChange={(e) => onSavePatch({ musicalKey: e.target.value })}
            placeholder="Am / C#"
            className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs font-mono text-[#e09f3e] placeholder:text-[#5e584e]"
          />
        </div>
        <div className="sm:col-span-3">
          <div className="flex items-center justify-between mb-1">
            <label className="font-mono text-[9px] text-[#8c8477] uppercase">Tags</label>
            <button
              type="button"
              disabled={tagging}
              onClick={async () => {
                setTagging(true);
                const localTags = detectTagsFromTitleAndBpm(`${item.title} ${item.producer ?? ''}`, bpm);
                const aiRes = await askAiAssist(
                  `${item.title} ${item.producer ?? ''} (${bpm} BPM)`,
                  'suggest_tags',
                  'ngắn gọn',
                  { openRouterKey, model: aiModel },
                );
                let merged = [...localTags];
                if (aiRes.ok && aiRes.text) {
                  const aiTags = aiRes.text
                    .split(/[,\n]+/)
                    .map((t) => t.trim().toLowerCase().replace(/^#/, '').replace(/[^a-z0-9&-]+/g, ''))
                    .filter((t) => t.length >= 2 && t.length <= 18);
                  merged = Array.from(new Set([...localTags, ...aiTags])).slice(0, 6);
                }
                setTagsDraft(merged.join(', '));
                onSavePatch({ tags: merged });
                setTagging(false);
              }}
              className="inline-flex items-center gap-1 font-mono text-[9px] text-[#e09f3e] hover:underline disabled:opacity-50"
              title="Tự nhận diện tag từ tên beat & BPM (kèm AI nếu sẵn sàng)"
            >
              {tagging ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Tag className="w-2.5 h-2.5" />}
              Đề xuất tag
            </button>
          </div>
          <input
            type="text"
            value={tagsDraft}
            onChange={(e) => setTagsDraft(e.target.value)}
            onBlur={() => onSavePatch({ tags: currentTags })}
            placeholder="boombap, freestyle, jazz..."
            className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#a0988a] placeholder:text-[#5e584e]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {PRESET_BEAT_TAGS.map((tag) => {
          const active = currentTags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => {
                const next = active ? currentTags.filter((t) => t !== tag) : [...currentTags, tag];
                setTagsDraft(next.join(', '));
                onSavePatch({ tags: next });
              }}
              className={`px-2 py-0.5 rounded-full font-mono text-[9px] border transition-colors ${
                active
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/18 text-[#e09f3e]'
                  : 'border-[#2c2822] text-[#6f685d] hover:text-[#d3cbbd]'
              }`}
            >
              #{tag}
            </button>
          );
        })}
      </div>
    </>
  );
}

interface BeatPrepSectionListProps {
  sections: BeatSection[];
  barSec: number;
  notes: string;
  onSaveSections: (sections: BeatSection[]) => void;
  onMoveBoundary: (boundaryIdx: number, rawSec: number, disableSnap: boolean) => void;
  onSeekTo: (sec: number, play?: boolean) => void;
  onLoopSection: (range: { start: number; end: number }) => void;
  onMergeDelete: (secId: string) => void;
  onChangeNotes: (notes: string) => void;
}

export function BeatPrepSectionList({
  sections,
  barSec,
  notes,
  onSaveSections,
  onMoveBoundary,
  onSeekTo,
  onLoopSection,
  onMergeDelete,
  onChangeNotes,
}: BeatPrepSectionListProps) {
  return (
    <>
      <div className="space-y-1.5">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#8c8477]">
          Cấu trúc bài ({sections.length} phần)
        </div>
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {sections.map((sec, idx) => {
            const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
            const bars = Math.max(1, Math.round((sec.endSec - sec.startSec) / barSec));
            return (
              <div
                key={sec.id}
                className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded border border-[#2c2822] bg-[#141311] font-mono text-[10px]"
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: col.stroke }} />
                <input
                  type="text"
                  value={sec.label}
                  onChange={(e) =>
                    onSaveSections(sections.map((s) => (s.id === sec.id ? { ...s, label: e.target.value } : s)))
                  }
                  className="bg-[#1c1a17] border border-[#332f29] rounded px-2 py-0.5 text-[11px] text-[#efe9dc] w-28"
                />
                <CustomSelect
                  size="xs"
                  value={sec.type}
                  onChange={(val) =>
                    onSaveSections(
                      sections.map((s) => (s.id === sec.id ? { ...s, type: val as BlockType } : s)),
                    )
                  }
                  className="w-28"
                  ariaLabel="Loại phần"
                  options={ALL_SECTION_TYPES.map((t) => ({ value: t, label: BLOCK_TYPE_LABELS[t] }))}
                />

                <span className="text-[#8c8477]">
                  {formatTime(sec.startSec)} → {formatTime(sec.endSec)}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#23201c] text-[#e09f3e]">{bars} bar</span>

                <div className="flex items-center gap-1 ml-auto">
                  {idx > 0 && (
                    <>
                      <button
                        onClick={() => onMoveBoundary(idx - 1, sec.startSec - barSec, true)}
                        className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                        title="Mở rộng đầu -1 bar"
                      >
                        -1B
                      </button>
                      <button
                        onClick={() => onMoveBoundary(idx - 1, sec.startSec + barSec, true)}
                        className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                        title="Thu gọn đầu +1 bar"
                      >
                        +1B
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => onSeekTo(sec.startSec, true)}
                    className="p-1 rounded border border-[#332f29] text-[#efe9dc] hover:border-[#e09f3e]/60"
                    title="Nghe từ đầu phần"
                  >
                    <Play className="w-2.5 h-2.5" />
                  </button>
                  <button
                    onClick={() => onLoopSection({ start: sec.startSec, end: sec.endSec })}
                    className="p-1 rounded border border-[#332f29] text-[#a0988a] hover:text-[#e09f3e]"
                    title="Lặp riêng phần này"
                  >
                    <Repeat className="w-2.5 h-2.5" />
                  </button>
                  {sections.length > 1 && (
                    <button
                      onClick={() => onMergeDelete(sec.id)}
                      className="p-1 rounded border border-[#332f29] text-[#8c8477] hover:text-[#f2a089] hover:border-[#d1603d]/50"
                      title="Xóa & gộp phần"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">
          Ghi chú cho beat (vibe, reference, hướng flow...)
        </label>
        <input
          type="text"
          value={notes}
          onChange={(e) => onChangeNotes(e.target.value)}
          placeholder="vd: Hợp verse tự sự chậm, bỏ trống 4 bar đầu..."
          className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc] placeholder:text-[#5e584e]"
        />
      </div>
    </>
  );
}
