import {
  ChevronUp,
  Disc3,
  FolderOpen,
  Gauge,
  Link2,
  MapPin,
  Mic,
  Pause,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  Smartphone,
  Square,
} from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import type { BeatConfig } from '../../types';

interface TransportBarProps {
  beat: BeatConfig;
  bpm: number;
  localUrl: string | null;
  youtubeId: string | null;
  ytExpanded: boolean;
  setYtExpanded: (v: boolean) => void;
  setYtInputOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPlaying: boolean;
  metronomeOn: boolean;
  beatNumber: number;
  liveBeatInfo: { beatInBar: number; phase: number; isImpact: boolean };
  currentBar: number;
  currentTime: number;
  effectiveDuration: number;
  showWaveform: boolean;
  setShowWaveform: (v: boolean) => void;
  preRollBars: 0 | 1 | 2;
  activeLineLoopCount: 0 | 2 | 4 | 8;
  onApplyLineLoop: (lines: 2 | 4 | 8) => void;
  onExpandLoopEdge: (edge: 'in' | 'out', deltaBars: number) => void;
  playbackRate: number;
  hasOverride: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onLocalFile: (file: File) => void;
  onTogglePlay: () => void;
  onToggleMetronome: () => void;
  onStampCurrentTime: () => void;
  onStampAndAdvance: () => void;
  onCyclePreRoll: () => void;
  onCycleSpeed: () => void;
  onSetLoopPoint: (point: 'A' | 'B') => void;
  onRestartLoop?: () => void;
  onClearLoop: () => void;
  onOpenBeatPicker: () => void;
  onEditBeat: (beatItemId: string) => void;
  onTapTempo: () => void;
  recordingFreestyle: boolean;
  recElapsedSec: number;
  onToggleFreestyleRec: () => void;
  onOpenPocketMic: () => void;
  pocketConnected: boolean;
}

export function TransportBar({
  beat,
  bpm,
  localUrl,
  youtubeId,
  ytExpanded,
  setYtExpanded,
  setYtInputOpen,
  isPlaying,
  metronomeOn,
  beatNumber,
  liveBeatInfo,
  currentBar,
  currentTime,
  effectiveDuration,
  showWaveform,
  setShowWaveform,
  preRollBars,
  activeLineLoopCount,
  onApplyLineLoop,
  onExpandLoopEdge,
  playbackRate,
  hasOverride,
  fileInputRef,
  onLocalFile,
  onTogglePlay,
  onToggleMetronome,
  onStampCurrentTime,
  onStampAndAdvance,
  onCyclePreRoll,
  onCycleSpeed,
  onSetLoopPoint,
  onRestartLoop,
  onClearLoop,
  onOpenBeatPicker,
  onEditBeat,
  onTapTempo,
  recordingFreestyle,
  recElapsedSec,
  onToggleFreestyleRec,
  onOpenPocketMic,
  pocketConnected,
}: TransportBarProps) {
  return (
    <footer className="h-14 border-t border-[#332f29] bg-[#181613] px-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onTogglePlay}
          className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
            isPlaying
              ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#e09f3e] shadow-[0_0_16px_rgba(224,159,62,0.2)]'
              : 'border-[#464037] bg-[#23201c] hover:border-[#e09f3e]/60 text-[#efe9dc]'
          }`}
          title="Phát / Dừng (Space)"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <div className="min-w-0 hidden sm:block">
          <div className="text-xs text-[#efe9dc] truncate max-w-[180px] flex items-center gap-1.5">
            <Disc3 className={`w-3.5 h-3.5 text-[#e09f3e] shrink-0 ${isPlaying ? 'animate-reel' : ''}`} />
            <span className="truncate">
              {beat.kind === 'local'
                ? beat.label || 'File local'
                : beat.kind === 'youtube'
                  ? beat.label || 'YouTube Beat'
                  : `Metronome · ${bpm} BPM`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            {[1, 2, 3, 4].map((dot) => {
              const activeDot =
                beat.kind === 'local' && localUrl
                  ? liveBeatInfo.beatInBar === dot
                  : metronomeOn && beatNumber === dot;
              return (
                <span
                  key={dot}
                  className={`w-2 h-2 rounded-full transition-all duration-75 ${
                    activeDot
                      ? dot === 1
                        ? 'bg-[#e09f3e] shadow-[0_0_8px_rgba(224,159,62,0.8)] scale-110'
                        : dot === 2 || dot === 4
                          ? 'bg-[#84a9c9] shadow-[0_0_6px_rgba(132,169,201,0.7)] scale-105'
                          : 'bg-[#d3cbbd]'
                      : 'bg-[#332f29]'
                  }`}
                />
              );
            })}
            {beat.kind === 'local' && (
              <span className="font-mono text-[10px] text-[#a0988a] ml-1">
                B{currentBar}.{liveBeatInfo.beatInBar || 1} · {formatTime(currentTime)}/{formatTime(effectiveDuration)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Single-line center transport controls */}
      <div className="flex-1 min-w-0 flex items-center justify-center overflow-x-auto">
        {beat.kind === 'local' && localUrl ? (
          <div className="flex items-center gap-1.5 font-mono text-[10px] whitespace-nowrap">
            {!showWaveform && (
              <button
                onClick={() => setShowWaveform(true)}
                className="inline-flex items-center gap-1 px-2 h-7 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e] whitespace-nowrap shrink-0"
              >
                <ChevronUp className="w-3 h-3" />
                Waveform
              </button>
            )}
            <button
              onClick={onStampCurrentTime}
              className="inline-flex items-center gap-1 px-2 h-7 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] whitespace-nowrap shrink-0"
              title="Gắn mốc thời gian hiện tại vào câu đang viết (phím M)"
            >
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="hidden md:inline">Gắn mốc</span>
            </button>
            <button
              onClick={onStampAndAdvance}
              className="hidden lg:inline-flex items-center gap-1 px-2 h-7 rounded border border-[#81b29a]/45 bg-[#1b211e] hover:bg-[#6c9a8b]/20 text-[#9fd1be] whitespace-nowrap shrink-0"
              title="Tap-to-Cue: Gắn mốc câu hiện tại & tự nhảy xuống câu tiếp (Alt+Enter khi đang gõ)"
            >
              Tap câu
            </button>
            <button
              onClick={onCyclePreRoll}
              className={`hidden md:inline-flex items-center px-2 h-7 rounded border transition-colors whitespace-nowrap shrink-0 ${
                preRollBars > 0
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                  : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
              title="Lấy đà trước khi vào câu: Tắt → -1 Bar → -2 Bar"
            >
              {preRollBars > 0 ? `-${preRollBars}B` : 'Đà'}
            </button>
            <div className="inline-flex items-center h-7 rounded border border-[#332f29] overflow-hidden shrink-0">
              {([2, 4, 8] as const).map((cnt) => (
                <button
                  key={cnt}
                  onClick={() => onApplyLineLoop(cnt)}
                  className={`px-1.5 h-full border-r last:border-r-0 border-[#332f29] transition-colors whitespace-nowrap ${
                    activeLineLoopCount === cnt
                      ? 'bg-[#e09f3e]/22 text-[#f0be71]'
                      : 'text-[#8c8477] hover:text-[#efe9dc]'
                  }`}
                  title={`Lặp ${cnt} câu tính từ câu đang đặt con trỏ (kéo 2 thanh trên waveform để chỉnh)`}
                >
                  {cnt}c
                </button>
              ))}
            </div>
            <button
              onClick={onCycleSpeed}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded border transition-colors whitespace-nowrap shrink-0 ${
                playbackRate !== 1
                  ? 'border-[#b794c4]/60 bg-[#b794c4]/16 text-[#e0c7ea]'
                  : 'border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]'
              }`}
              title="Đổi tốc độ beat (0.75× / 0.85× / 1× / 1.1×) giữ nguyên tông"
            >
              <Gauge className="w-3 h-3 shrink-0" />
              {playbackRate}×
            </button>
            <button
              onClick={() => onSetLoopPoint('A')}
              className={`px-1.5 h-7 rounded border whitespace-nowrap shrink-0 ${
                beat.loopStartSec != null
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                  : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
              title="Đặt điểm lặp A"
            >
              A{beat.loopStartSec != null ? `:${Math.floor(beat.loopStartSec)}s` : ''}
            </button>
            <button
              onClick={() => onSetLoopPoint('B')}
              className={`px-1.5 h-7 rounded border whitespace-nowrap shrink-0 ${
                beat.loopEndSec != null
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                  : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
              title="Đặt điểm lặp B"
            >
              B{beat.loopEndSec != null ? `:${Math.floor(beat.loopEndSec)}s` : ''}
            </button>
            {beat.loopStartSec != null && onRestartLoop && (
              <button
                onClick={onRestartLoop}
                className="inline-flex items-center justify-center h-7 px-1.5 rounded border border-[#e09f3e]/55 bg-[#e09f3e]/14 text-[#f0be71] hover:bg-[#e09f3e]/24 shrink-0"
                title="Quay lại từ đầu đoạn đang loop"
                aria-label="Quay lại đầu đoạn loop"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
            {beat.loopStartSec != null && beat.loopEndSec != null && (
              <>
                <button
                  onClick={() => onExpandLoopEdge('in', 1)}
                  className="px-1.5 h-7 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 text-[#8fc2b1] hover:bg-[#6c9a8b]/22 whitespace-nowrap shrink-0"
                  title="Mở rộng mép trái lùi 1 bar để lấy nhịp vào"
                >
                  ←1B
                </button>
                <button
                  onClick={() => onExpandLoopEdge('out', 1)}
                  className="px-1.5 h-7 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 text-[#8fc2b1] hover:bg-[#6c9a8b]/22 whitespace-nowrap shrink-0"
                  title="Mở rộng mép phải thêm 1 bar để lấy nhịp ra"
                >
                  1B→
                </button>
              </>
            )}
            {(beat.loopStartSec != null || beat.loopEndSec != null) && (
              <button
                onClick={onClearLoop}
                className="p-1.5 h-7 rounded text-[#8c8477] hover:text-[#d1603d] shrink-0"
                title="Xóa loop"
              >
                <Square className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        ) : youtubeId && !ytExpanded ? (
          <button
            onClick={() => setYtExpanded(true)}
            className="mx-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#332f29] bg-[#211e1a] text-[11px] font-mono text-[#e09f3e]"
          >
            <ChevronUp className="w-3 h-3" />
            Mở YouTube Beat
          </button>
        ) : (
          <div className="hidden md:flex items-center justify-center gap-2 text-[10px] font-mono text-[#6f685d] w-full">
            <span>KÉO THẢ MP3/WAV ĐỂ TỰ NHẬN DIỆN NHỊP &amp; TÁCH PHẦN</span>
          </div>
        )}
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLocalFile(f);
            e.target.value = '';
          }}
          className="hidden"
        />
        <button
          onClick={onOpenBeatPicker}
          className="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e] font-mono text-[10px]"
          title="Chọn / đổi beat từ Kho Beat"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">{hasOverride ? 'Nạp Beat' : 'Đổi Beat'}</span>
        </button>

        {beat.kind === 'local' && beat.beatItemId && (
          <button
            onClick={() => onEditBeat(beat.beatItemId!)}
            className="inline-flex items-center gap-1 px-2 h-8 rounded border border-[#3a342c] bg-[#1f1c18] hover:border-[#e09f3e]/50 text-[#d3cbbd] hover:text-[#e09f3e] font-mono text-[10px]"
            title="Mở Beat Prep Studio để chỉnh preset beat này"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Chỉnh</span>
          </button>
        )}

        <button
          onClick={() => setYtInputOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2 h-8 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#464037] text-[#a0988a] hover:text-[#efe9dc] font-mono text-[10px]"
          title="Nhúng link YouTube beat"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">YT</span>
        </button>

        <button
          onClick={onToggleMetronome}
          className={`inline-flex items-center gap-1 px-2 h-8 rounded border font-mono text-[10px] transition-colors ${
            metronomeOn
              ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#81b29a]'
              : 'border-[#332f29] bg-[#1f1c18] text-[#a0988a] hover:text-[#efe9dc]'
          }`}
          title="Bật/tắt metronome"
        >
          <Repeat className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">CLICK</span>
        </button>

        <button
          onClick={onTapTempo}
          className="lg:hidden px-2 h-8 rounded border border-[#332f29] bg-[#1f1c18] text-[#e09f3e] font-mono text-[10px]"
          title="Tap tempo"
        >
          {bpm}
        </button>

        <button
          onClick={onOpenPocketMic}
          className={`inline-flex items-center gap-1 px-2 h-8 rounded border font-mono text-[10px] transition-colors ${
            pocketConnected
              ? 'border-[#6c9a8b]/65 bg-[#6c9a8b]/18 text-[#8fc2b1]'
              : 'border-[#332f29] bg-[#1f1c18] text-[#a0988a] hover:text-[#efe9dc]'
          }`}
          title={
            pocketConnected
              ? 'Mic Điện Thoại Live đang mở 100% — bấm REC để cắt đoạn thu tức thì!'
              : 'Mở Mic Điện Thoại Live (WebRTC P2P qua Wi-Fi)'
          }
        >
          {pocketConnected && <span className="w-1.5 h-1.5 rounded-full bg-[#81b29a] animate-pulse shrink-0" />}
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">{pocketConnected ? 'Live ĐT' : 'Mic ĐT'}</span>
        </button>

        <button
          onClick={onToggleFreestyleRec}
          className={`inline-flex items-center gap-1.5 px-2 h-8 rounded border font-mono text-[10px] transition-colors ${
            recordingFreestyle
              ? 'border-[#d1603d] bg-[#d1603d]/25 text-[#f7c0b0]'
              : 'border-[#d1603d]/50 bg-[#d1603d]/15 hover:bg-[#d1603d]/25 text-[#f2a089]'
          }`}
          title={
            recordingFreestyle
              ? 'Dừng & lưu đoạn freestyle gắn vào mốc beat'
              : pocketConnected
                ? 'Thu trực tiếp từ Mic Điện Thoại Live (0s chờ upload!)'
                : 'Thu freestyle ngay theo thời gian thực cùng beat (1 chạm)'
          }
        >
          {recordingFreestyle ? (
            <>
              <span className="w-2 h-2 rounded-full bg-[#e05b3f] animate-rec shrink-0" />
              <span>{formatTime(recElapsedSec)}</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{pocketConnected ? 'REC·ĐT' : 'REC'}</span>
            </>
          )}
        </button>
      </div>
    </footer>
  );
}
