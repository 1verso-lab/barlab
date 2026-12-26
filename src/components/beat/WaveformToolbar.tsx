import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Grid3x3,
  LayoutList,
  Loader2,
  Scissors,
  Target,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { getBarNumberAtTime } from '../../lib/beatAnalyzer';
import type { BeatSection } from '../../types';
import type { ZoomWindow } from './beatConstants';

interface WaveformToolbarProps {
  analyzing: boolean;
  analyzeError: string | null;
  bpmDraft: string;
  setBpmDraft: (val: string) => void;
  onCommitBpm: (raw: string) => void;
  bpm: number;
  beatsPerBar: 3 | 4;
  firstBeatSec: number;
  currentTime: number;
  effectiveDuration: number;
  currentBar: number;
  liveBeatInfo: { beatInBar: number; phase: number; isImpact: boolean };
  sections: BeatSection[];
  showBeatGrid: boolean;
  setShowBeatGrid: React.Dispatch<React.SetStateAction<boolean>>;
  isZoomed: boolean;
  viewSpan: number;
  followPlayhead: boolean;
  setFollowPlayhead: (val: boolean) => void;
  setZoomWindow: (val: ZoomWindow | null) => void;
  hoverTime: number | null;
  onToggleTimeSig: () => void;
  onHalfDoubleBpm: (factor: 0.5 | 2) => void;
  onReanalyze: () => void;
  onAddCustomSection: () => void;
  onApplySectionsToBlocks: (sections: BeatSection[]) => void;
  onSetDownbeatHere: () => void;
  onToggleZoomSection: () => void;
  onJumpBars: (deltaBars: number) => void;
  onCollapseWaveform: () => void;
}

export function WaveformToolbar({
  analyzing,
  analyzeError,
  bpmDraft,
  setBpmDraft,
  onCommitBpm,
  bpm,
  beatsPerBar,
  firstBeatSec,
  currentTime,
  effectiveDuration,
  currentBar,
  liveBeatInfo,
  sections,
  showBeatGrid,
  setShowBeatGrid,
  isZoomed,
  viewSpan,
  followPlayhead,
  setFollowPlayhead,
  setZoomWindow,
  hoverTime,
  onToggleTimeSig,
  onHalfDoubleBpm,
  onReanalyze,
  onAddCustomSection,
  onApplySectionsToBlocks,
  onSetDownbeatHere,
  onToggleZoomSection,
  onJumpBars,
  onCollapseWaveform,
}: WaveformToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
      <div className="flex flex-wrap items-center gap-1.5">
        {analyzing ? (
          <span className="inline-flex items-center gap-1.5 text-[#e09f3e]">
            <Loader2 className="w-3 h-3 animate-spin" />
            Đang nhận diện nhịp &amp; tách phần...
          </span>
        ) : (
          <>
            <div
              className="inline-flex items-center rounded bg-[#23201c] border border-[#3a342c] focus-within:border-[#e09f3e]/70 px-1.5 py-0.5"
              title="Bấm để sửa trực tiếp BPM chuẩn của beat (Enter để áp dụng)"
            >
              <input
                type="text"
                inputMode="numeric"
                value={bpmDraft}
                onChange={(e) => setBpmDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                onBlur={() => onCommitBpm(bpmDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onCommitBpm(bpmDraft);
                    e.currentTarget.blur();
                  }
                }}
                className="w-7 bg-transparent text-center text-[10px] font-mono text-[#e09f3e] focus:outline-none"
                aria-label="Chỉnh BPM"
              />
              <span className="text-[9px] text-[#8c8477]">BPM</span>
            </div>
            <button
              onClick={onToggleTimeSig}
              className="px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#84a9c9]/60 text-[#a9cbe8] bg-[#191b1f]"
              title="Chuyển nhịp 4/4 (rap/boombap/trap) hoặc 3/4 (ballad/waltz/jazz kiểu Laufey)"
            >
              {beatsPerBar}/4
            </button>
            <button
              onClick={() => onHalfDoubleBpm(0.5)}
              className="px-1 py-0.5 rounded border border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]"
              title="Giảm nửa nhịp (half-time)"
            >
              ÷2
            </button>
            <button
              onClick={() => onHalfDoubleBpm(2)}
              className="px-1 py-0.5 rounded border border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]"
              title="Nhân đôi nhịp (double-time)"
            >
              ×2
            </button>
            <button
              onClick={onReanalyze}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#e09f3e]/50 text-[#a0988a] hover:text-[#e09f3e]"
              title="Phân tích lại BPM & cấu trúc bài"
            >
              <Activity className="w-2.5 h-2.5" />
              Phân tích
            </button>
            <button
              onClick={onAddCustomSection}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#6c9a8b]/60 text-[#a0988a] hover:text-[#81b29a]"
              title="Cắt thêm mốc phần mới ngay tại playhead"
            >
              <Scissors className="w-2.5 h-2.5" />
              +Phần
            </button>
            {sections.length > 0 && (
              <button
                onClick={() => onApplySectionsToBlocks(sections)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e]"
                title="Tạo khung Block lời rap khớp đúng các phần beat đã tách (kèm mốc tua từng dòng)"
              >
                <LayoutList className="w-2.5 h-2.5" />
                Tạo Block theo Beat
              </button>
            )}
            <button
              onClick={() => setShowBeatGrid((v) => !v)}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border transition-colors ${
                showBeatGrid
                  ? 'border-[#e09f3e]/55 bg-[#e09f3e]/12 text-[#f0be71]'
                  : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
              title="Hiện / ẩn Lưới Phách 1–2–3–4 (vàng: Phách 1 đầu ô nhịp · xanh: Phách 2 & 4 snare)"
            >
              <Grid3x3 className="w-2.5 h-2.5" />
              Lưới phách
            </button>
            <button
              onClick={onSetDownbeatHere}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#e09f3e]/55 text-[#a0988a] hover:text-[#f0be71]"
              title="Đặt lại Phách 1 (B1) ngay tại vị trí playhead để khớp khít 100% lưới nhịp"
            >
              <Target className="w-2.5 h-2.5" />
              Đặt B1
            </button>
            <div
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] bg-[#12110f]"
              title="Bộ đếm phách trực quan 1–2–3–4 đồng bộ theo BPM & Phách 1 (vàng: Phách 1 · xanh: Phách 2 & 4)"
            >
              <span className="text-[9px] text-[#8c8477] mr-0.5">B{currentBar}</span>
              {Array.from({ length: beatsPerBar }, (_, i) => i + 1).map((b) => {
                const active = liveBeatInfo.beatInBar === b;
                const isImpact = active && liveBeatInfo.isImpact;
                const activeStyle =
                  b === 1
                    ? 'bg-[#e09f3e] text-[#141311] border-[#f0be71] shadow-[0_0_10px_rgba(224,159,62,0.65)]'
                    : b === 2 || b === 4
                      ? 'bg-[#84a9c9] text-[#141311] border-[#a9cbe8] shadow-[0_0_10px_rgba(132,169,201,0.55)]'
                      : 'bg-[#d3cbbd] text-[#141311] border-[#efe9dc]';
                return (
                  <span
                    key={b}
                    className={`w-4 h-4 rounded-sm border flex items-center justify-center font-mono text-[9px] font-semibold transition-transform duration-75 ${
                      active
                        ? `${activeStyle} ${isImpact ? 'scale-110' : 'scale-100'}`
                        : 'border-[#2c2822] bg-[#1b1815] text-[#6f685d]'
                    }`}
                  >
                    {b}
                  </span>
                );
              })}
            </div>
            <button
              onClick={onToggleZoomSection}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border transition-colors ${
                isZoomed
                  ? 'border-[#84a9c9]/60 bg-[#84a9c9]/15 text-[#a9cbe8]'
                  : 'border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]'
              }`}
              title="Phóng to riêng phần beat đang viết (hoặc cuộn chuột trên waveform)"
            >
              {isZoomed ? <ZoomOut className="w-2.5 h-2.5" /> : <ZoomIn className="w-2.5 h-2.5" />}
              {isZoomed ? 'Thu nhỏ' : 'Zoom phần'}
            </button>
            {isZoomed && (
              <button
                onClick={() => {
                  setFollowPlayhead(true);
                  if (effectiveDuration > 0) {
                    const nextStart = Math.max(0, Math.min(effectiveDuration - viewSpan, currentTime - viewSpan * 0.2));
                    setZoomWindow({ start: nextStart, end: nextStart + viewSpan });
                  }
                }}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border transition-colors ${
                  followPlayhead
                    ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1]'
                    : 'border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]'
                }`}
                title="Tự động kéo khung zoom theo vị trí đang phát"
              >
                Theo phát
              </button>
            )}
            {showBeatGrid && isZoomed && (
              <span className="hidden xl:inline-flex items-center gap-2 text-[9px] text-[#8c8477] ml-1">
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#e09f3e]" />
                  Phách 1
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#84a9c9]" />
                  Phách 2 &amp; 4
                </span>
              </span>
            )}
          </>
        )}
        {analyzeError && <span className="text-[#e07a5f]">{analyzeError}</span>}
      </div>

      <div className="flex items-center gap-1">
        {hoverTime != null && (
          <span className="text-[#a0988a] mr-1 hidden sm:inline">
            {formatTime(hoverTime)} · B{getBarNumberAtTime(hoverTime, bpm, firstBeatSec)}
          </span>
        )}
        <button
          onClick={() => onJumpBars(-4)}
          className="px-1.5 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
          title="Lùi 4 bar (Shift+←)"
        >
          -4B
        </button>
        <button
          onClick={() => onJumpBars(-1)}
          className="px-1 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
          title="Lùi 1 bar (←)"
        >
          <ChevronLeft className="w-3 h-3" />
        </button>
        <button
          onClick={() => onJumpBars(1)}
          className="px-1 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
          title="Tới 1 bar (→)"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
        <button
          onClick={() => onJumpBars(4)}
          className="px-1.5 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
          title="Tới 4 bar (Shift+→)"
        >
          +4B
        </button>
        <button
          onClick={onCollapseWaveform}
          className="p-0.5 text-[#6f685d] hover:text-[#efe9dc] ml-1"
          title="Thu gọn waveform"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
