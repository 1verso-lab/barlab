import { Pencil, Repeat, Trash2, X } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { BLOCK_TYPE_LABELS, type BeatSection, type BlockType } from '../../types';
import { CustomSelect } from '../ui/CustomSelect';
import { ALL_SECTION_TYPES, SECTION_COLORS } from './beatConstants';

interface SectionEditorBarProps {
  sections: BeatSection[];
  bpm: number;
  currentTime: number;
  activeSectionId: string | null;
  editingSectionId: string | null;
  setEditingSectionId: React.Dispatch<React.SetStateAction<string | null>>;
  onUpdateSectionField: (secId: string, patch: Partial<BeatSection>) => void;
  onNudgeSectionEdge: (secId: string, edge: 'start' | 'end', targetSec: number) => void;
  onDeleteAndMergeSection: (secId: string) => void;
  onSeekTo: (sec: number, autoplay?: boolean) => void;
  onLoopSection: (startSec: number, endSec: number) => void;
}

export function SectionEditorBar({
  sections,
  bpm,
  currentTime,
  activeSectionId,
  editingSectionId,
  setEditingSectionId,
  onUpdateSectionField,
  onNudgeSectionEdge,
  onDeleteAndMergeSection,
  onSeekTo,
  onLoopSection,
}: SectionEditorBarProps) {
  const editingIdx = editingSectionId ? sections.findIndex((s) => s.id === editingSectionId) : -1;
  const editingSec = editingIdx >= 0 ? sections[editingIdx] : null;
  const barSec = (60 / Math.max(40, bpm)) * 4;

  return (
    <>
      {editingSec && (
        <div className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded border border-[#464037] bg-[#1d1a16] font-mono text-[10px]">
          <input
            type="text"
            value={editingSec.label}
            onChange={(e) => onUpdateSectionField(editingSec.id, { label: e.target.value })}
            className="bg-[#141311] border border-[#332f29] rounded px-2 py-0.5 text-[11px] text-[#efe9dc] w-28"
            aria-label="Tên phần"
          />
          <CustomSelect
            size="xs"
            value={editingSec.type}
            onChange={(val) => onUpdateSectionField(editingSec.id, { type: val as BlockType })}
            className="w-28"
            ariaLabel="Loại phần"
            options={ALL_SECTION_TYPES.map((t) => ({
              value: t,
              label: BLOCK_TYPE_LABELS[t],
            }))}
          />

          <div className="flex items-center gap-1">
            <span className="text-[#6f685d]">ĐẦU</span>
            <button
              onClick={() => onNudgeSectionEdge(editingSec.id, 'start', editingSec.startSec - barSec)}
              disabled={editingIdx === 0}
              className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
            >
              -1B
            </button>
            <span className="text-[#efe9dc]">{formatTime(editingSec.startSec)}</span>
            <button
              onClick={() => onNudgeSectionEdge(editingSec.id, 'start', editingSec.startSec + barSec)}
              disabled={editingIdx === 0}
              className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
            >
              +1B
            </button>
            <button
              onClick={() => onNudgeSectionEdge(editingSec.id, 'start', currentTime)}
              disabled={editingIdx === 0}
              className="px-1.5 py-0.5 rounded border border-[#6c9a8b]/50 text-[#8fc2b1] hover:bg-[#6c9a8b]/15 disabled:opacity-30"
              title="Đặt mốc đầu phần tại vị trí playhead"
            >
              Tại đây
            </button>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[#6f685d]">CUỐI</span>
            <button
              onClick={() => onNudgeSectionEdge(editingSec.id, 'end', editingSec.endSec - barSec)}
              disabled={editingIdx === sections.length - 1}
              className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
            >
              -1B
            </button>
            <span className="text-[#efe9dc]">{formatTime(editingSec.endSec)}</span>
            <button
              onClick={() => onNudgeSectionEdge(editingSec.id, 'end', editingSec.endSec + barSec)}
              disabled={editingIdx === sections.length - 1}
              className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
            >
              +1B
            </button>
          </div>

          <div className="flex items-center gap-1 ml-auto">
            {sections.length > 1 && (
              <button
                onClick={() => onDeleteAndMergeSection(editingSec.id)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#d1603d]/50 text-[#f2a089] hover:bg-[#d1603d]/15"
                title="Xóa ranh giới và gộp vào phần kế bên"
              >
                <Trash2 className="w-2.5 h-2.5" />
                Gộp
              </button>
            )}
            <button
              onClick={() => setEditingSectionId(null)}
              className="p-0.5 text-[#8c8477] hover:text-[#efe9dc]"
              title="Đóng chỉnh sửa"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {sections.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {sections.map((sec) => {
            const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
            const isActive = activeSectionId === sec.id;
            const isEditing = editingSectionId === sec.id;
            return (
              <div
                key={sec.id}
                className={`inline-flex items-center rounded border text-[10px] font-mono shrink-0 transition-all ${
                  isEditing
                    ? 'ring-1 ring-[#efe9dc]/70 brightness-125'
                    : isActive
                      ? 'brightness-125'
                      : 'opacity-85 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: col.fill,
                  borderColor: col.stroke,
                  color: col.text,
                }}
              >
                <button
                  onClick={() => onSeekTo(sec.startSec, false)}
                  className="px-2 py-0.5 flex items-center gap-1"
                  title={`Tua tới ${sec.label} (${formatTime(sec.startSec)})`}
                >
                  <span>{sec.label}</span>
                  <span className="opacity-70">{formatTime(sec.startSec)}</span>
                </button>
                <button
                  onClick={() => setEditingSectionId((prev) => (prev === sec.id ? null : sec.id))}
                  className="px-1 py-0.5 border-l border-current/25 hover:bg-black/20"
                  title={`Sửa tên / loại / mốc giờ ${sec.label}`}
                >
                  <Pencil className="w-2.5 h-2.5" />
                </button>
                <button
                  onClick={() => onLoopSection(sec.startSec, sec.endSec)}
                  className="px-1.5 py-0.5 border-l border-current/25 hover:bg-black/20"
                  title={`Lặp riêng ${sec.label}`}
                >
                  <Repeat className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
