import { useState } from 'react';
import { Disc3, FolderOpen, LayoutList, SlidersHorizontal, X } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { useBarLabStore } from '../../store/useBarLabStore';

export function BeatPickerModal() {
  const {
    beatPickerOpen,
    setBeatPickerOpen,
    beats,
    songs,
    activeSongId,
    attachBeatToActiveSong,
    applySectionsToBlocks,
    setWorkspaceMode,
    setEditingBeatId,
  } = useBarLabStore();

  const [applyStructure, setApplyStructure] = useState(true);
  const activeSong = songs.find((s) => s.id === activeSongId);

  if (!beatPickerOpen) return null;

  const sortedBeats = [...beats].sort((a, b) => Number(Boolean(b.ready)) - Number(Boolean(a.ready)));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setBeatPickerOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#464037] bg-[#1b1916] shadow-2xl overflow-hidden flex flex-col max-h-[80dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#2c2822] flex items-center justify-between">
          <div className="font-mono text-xs uppercase tracking-wider text-[#e09f3e] flex items-center gap-2">
            <Disc3 className="w-4 h-4" />
            Chọn beat từ Kho Beat
          </div>
          <button
            onClick={() => setBeatPickerOpen(false)}
            className="text-[#8c8477] hover:text-[#efe9dc]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[#26231e] bg-[#161412] flex items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 text-[#d3cbbd] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={applyStructure}
              onChange={(e) => setApplyStructure(e.target.checked)}
              className="accent-[#e09f3e]"
            />
            <LayoutList className="w-3.5 h-3.5 text-[#e09f3e]" />
            Dựng lại Block theo cấu trúc beat
          </label>
          <button
            onClick={() => {
              setBeatPickerOpen(false);
              setWorkspaceMode('beats');
            }}
            className="inline-flex items-center gap-1 font-mono text-[10px] text-[#8fc2b1] hover:underline"
          >
            <FolderOpen className="w-3 h-3" />
            Quản lý Kho Beat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {sortedBeats.map((b) => {
            const isCurrent = activeSong?.beat.localBlobKey === b.blobKey;
            return (
              <div
                key={b.id}
                className={`rounded-lg border p-3 flex items-center justify-between gap-3 transition-colors ${
                  isCurrent
                    ? 'border-[#e09f3e]/60 bg-[#24201b]'
                    : 'border-[#2c2822] bg-[#141311] hover:border-[#464037]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#efe9dc] truncate">{b.title}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 font-mono text-[10px] text-[#8c8477]">
                    {b.ready ? (
                      <span className="text-[#8fc2b1]">SẴN SÀNG</span>
                    ) : (
                      <span className="text-[#d9ab62]">CHƯA CHỈNH</span>
                    )}
                    {b.bpm && <span className="text-[#e09f3e]">{b.bpm} BPM</span>}
                    {b.musicalKey && <span>{b.musicalKey}</span>}
                    {b.durationSec != null && <span>{formatTime(b.durationSec)}</span>}
                    {b.sections && <span>{b.sections.length} phần</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => {
                      setBeatPickerOpen(false);
                      setEditingBeatId(b.id);
                    }}
                    className="p-1.5 rounded border border-[#332f29] text-[#8c8477] hover:text-[#e09f3e]"
                    title="Chỉnh beat này trước"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      attachBeatToActiveSong(b.id);
                      if (applyStructure && b.sections && b.sections.length > 0) {
                        applySectionsToBlocks(b.sections);
                      }
                      setBeatPickerOpen(false);
                    }}
                    className="px-3 py-1.5 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/18 hover:bg-[#e09f3e]/28 text-[#e09f3e] font-mono text-[11px]"
                  >
                    {isCurrent ? 'Áp lại' : 'Chọn'}
                  </button>
                </div>
              </div>
            );
          })}

          {sortedBeats.length === 0 && (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs text-[#8c8477]">Kho Beat đang trống.</p>
              <button
                onClick={() => {
                  setBeatPickerOpen(false);
                  setWorkspaceMode('beats');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e] font-mono text-xs"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Mở Kho Beat để thêm file
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
