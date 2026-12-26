import { useState } from 'react';
import {
  Activity, ChevronDown, ChevronUp, FolderOpen, Gauge, Link2, Mic,
  MoreHorizontal, Pause, Pencil, Play, Repeat, RotateCcw, Smartphone, Square,
} from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import type { BeatConfig } from '../../types';

interface IpadTransportBarProps {
  beat: BeatConfig;
  bpm: number;
  localUrl: string | null;
  youtubeId: string | null;
  ytExpanded: boolean;
  setYtExpanded: (v: boolean) => void;
  setYtInputOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPlaying: boolean;
  metronomeOn: boolean;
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
  onCyclePreRoll: () => void;
  onCycleSpeed: () => void;
  onSetLoopPoint: (point: 'A' | 'B') => void;
  onRestartLoop: () => void;
  onClearLoop: () => void;
  onOpenBeatPicker: () => void;
  onEditBeat: (beatItemId: string) => void;
  onTapTempo: () => void;
  recordingFreestyle: boolean;
  recElapsedSec: number;
  onToggleFreestyleRec: () => void;
  onOpenPocketMic: () => void;
  pocketConnected: boolean;
  onHideDock?: () => void;
}

export function IpadTransportBar({
  beat, bpm, localUrl, youtubeId, ytExpanded, setYtExpanded, setYtInputOpen,
  isPlaying, metronomeOn, currentBar, currentTime, effectiveDuration,
  showWaveform, setShowWaveform, preRollBars, activeLineLoopCount,
  onApplyLineLoop, onExpandLoopEdge, playbackRate, hasOverride, fileInputRef,
  onLocalFile, onTogglePlay, onToggleMetronome, onCyclePreRoll, onCycleSpeed,
  onSetLoopPoint, onRestartLoop, onClearLoop, onOpenBeatPicker, onEditBeat, onTapTempo,
  recordingFreestyle, recElapsedSec, onToggleFreestyleRec, onOpenPocketMic,
  pocketConnected, onHideDock,
}: IpadTransportBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const hasLoop = beat.loopStartSec != null || beat.loopEndSec != null;
  const pillBtn =
    'min-h-[38px] px-2.5 rounded-lg border border-[#353029] bg-[#1e1b17] active:bg-[#2a2621] text-[#cfc6b6] font-mono text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors';
  const loopBtn =
    'min-h-[36px] min-w-[34px] px-2 rounded-lg border font-mono text-[11px] inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-colors';

  return (
    <footer className="relative border-t border-[#332f29] bg-[#181613] px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] ipad-no-select">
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

      {moreOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} />
          <div className="absolute right-3 bottom-full mb-2 z-40 rounded-xl border border-[#494238] bg-[#1b1915]/98 backdrop-blur-md shadow-2xl p-2 flex flex-wrap gap-1.5 max-w-[min(92vw,360px)]">
            <button type="button" onClick={onCyclePreRoll} className={`${pillBtn} ${preRollBars > 0 ? 'border-[#84a9c9]/60 bg-[#84a9c9]/15 text-[#a9cbe8]' : ''}`}>
              Pre {preRollBars === 0 ? 'tắt' : `${preRollBars}B`}
            </button>
            <button type="button" onClick={onCycleSpeed} className={`${pillBtn} ${playbackRate !== 1 ? 'border-[#b794c4]/60 bg-[#b794c4]/16 text-[#e0c7ea]' : ''}`}>
              <Gauge className="w-3.5 h-3.5" />{playbackRate}×
            </button>
            <button type="button" onClick={onToggleMetronome} className={`${pillBtn} ${metronomeOn ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/16 text-[#8fc2b1]' : ''}`}>
              <Repeat className="w-3.5 h-3.5" />CLICK
            </button>
            <button type="button" onClick={() => { setMoreOpen(false); onOpenBeatPicker(); }} className={`${pillBtn} border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#f0be71]`}>
              <FolderOpen className="w-3.5 h-3.5" />{hasOverride ? 'Nạp Beat' : 'Đổi Beat'}
            </button>
            {beat.kind === 'local' && beat.beatItemId && (
              <button type="button" onClick={() => { setMoreOpen(false); onEditBeat(beat.beatItemId!); }} className={pillBtn}>
                <Pencil className="w-3.5 h-3.5" />Chỉnh
              </button>
            )}
            <button type="button" onClick={() => { setMoreOpen(false); setYtInputOpen((v) => !v); }} className={pillBtn}>
              <Link2 className="w-3.5 h-3.5" />YT
            </button>
            <button type="button" onClick={() => { setMoreOpen(false); onOpenPocketMic(); }} className={`${pillBtn} ${pocketConnected ? 'border-[#6c9a8b]/65 bg-[#6c9a8b]/18 text-[#8fc2b1]' : ''}`}>
              <Smartphone className="w-3.5 h-3.5" />{pocketConnected ? 'Live ĐT' : 'Mic ĐT'}
            </button>
            <button type="button" onClick={onTapTempo} className={`${pillBtn} text-[#e09f3e]`}>
              {bpm} BPM
            </button>
          </div>
        </>
      )}

      {/* Single crisp 56px transport row */}
      <div className="min-h-[48px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát beat'}
            className={`w-11 h-11 rounded-full border flex items-center justify-center shrink-0 transition-all active:scale-95 ${
              isPlaying
                ? 'border-[#e09f3e] bg-[#e09f3e]/22 text-[#e09f3e] shadow-[0_0_16px_rgba(224,159,62,0.22)]'
                : 'border-[#4a4339] bg-[#23201c] text-[#efe9dc]'
            }`}
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>
          {beat.kind === 'local' && localUrl && (
            <button
              type="button"
              onClick={onRestartLoop}
              aria-label="Quay lại đầu đoạn loop"
              title="Quay lại từ đầu đoạn đang loop"
              className={`min-h-[40px] min-w-[40px] rounded-full border flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                beat.loopStartSec != null
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/16 text-[#f0be71]'
                  : 'border-[#3a342c] bg-[#1e1b17] text-[#a89f90]'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <div className="font-mono leading-tight hidden sm:block">
            <div className="text-[12px] text-[#f3ede0] tabular-nums">
              {formatTime(currentTime)}
              <span className="text-[#756d61]">/{formatTime(effectiveDuration)}</span>
            </div>
            <div className="text-[10px] text-[#e09f3e]">B{currentBar}</div>
          </div>
        </div>

        {/* Center Loop Cluster */}
        {beat.kind === 'local' && localUrl ? (
          <div className="flex items-center gap-1 overflow-x-auto min-w-0">
            <div className="inline-flex items-center rounded-lg border border-[#353029] bg-[#141311] overflow-hidden shrink-0">
              {([2, 4, 8] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onApplyLineLoop(cnt)}
                  className={`min-h-[36px] px-2 border-r last:border-r-0 border-[#2e2923] font-mono text-[11px] ${
                    activeLineLoopCount === cnt ? 'bg-[#e09f3e]/24 text-[#f0be71]' : 'text-[#a89f90]'
                  }`}
                >
                  {cnt}c
                </button>
              ))}
            </div>
            <button type="button" onClick={() => onSetLoopPoint('A')} className={`${loopBtn} ${beat.loopStartSec != null ? 'border-[#e09f3e]/65 bg-[#e09f3e]/16 text-[#f0be71]' : 'border-[#353029] bg-[#141311] text-[#a89f90]'}`}>
              A{beat.loopStartSec != null ? `:${Math.floor(beat.loopStartSec)}s` : ''}
            </button>
            <button type="button" onClick={() => onSetLoopPoint('B')} className={`${loopBtn} ${beat.loopEndSec != null ? 'border-[#e09f3e]/65 bg-[#e09f3e]/16 text-[#f0be71]' : 'border-[#353029] bg-[#141311] text-[#a89f90]'}`}>
              B{beat.loopEndSec != null ? `:${Math.floor(beat.loopEndSec)}s` : ''}
            </button>
            {beat.loopStartSec != null && beat.loopEndSec != null && (
              <>
                <button type="button" onClick={() => onExpandLoopEdge('in', 1)} className={`${loopBtn} border-[#6c9a8b]/55 bg-[#6c9a8b]/14 text-[#8fc2b1]`}>←1B</button>
                <button type="button" onClick={() => onExpandLoopEdge('out', 1)} className={`${loopBtn} border-[#6c9a8b]/55 bg-[#6c9a8b]/14 text-[#8fc2b1]`}>1B→</button>
              </>
            )}
            {hasLoop && (
              <button type="button" onClick={onClearLoop} aria-label="Xóa loop" className={`${loopBtn} border-[#353029] bg-[#141311] text-[#d1603d]`}>
                <Square className="w-3 h-3" />
              </button>
            )}
          </div>
        ) : youtubeId && !ytExpanded ? (
          <button type="button" onClick={() => setYtExpanded(true)} className={pillBtn}>
            <ChevronUp className="w-3.5 h-3.5 text-[#e09f3e]" />YouTube
          </button>
        ) : null}

        {/* Right Essentials */}
        <div className="flex items-center gap-1.5 shrink-0">
          {beat.kind === 'local' && localUrl && (
            <button type="button" onClick={() => setShowWaveform(!showWaveform)} aria-label="Ẩn hiện waveform" className={`min-h-[38px] min-w-[38px] px-2 rounded-lg border font-mono text-[10px] inline-flex items-center gap-1 ${showWaveform ? 'border-[#e09f3e]/55 bg-[#e09f3e]/14 text-[#f0be71]' : 'border-[#353029] bg-[#1e1b17] text-[#a89f90]'}`}>
              <Activity className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sóng</span>
            </button>
          )}
          <button type="button" onClick={onToggleFreestyleRec} aria-label={recordingFreestyle ? 'Dừng thu freestyle' : 'Thu freestyle'} className={`min-h-[38px] px-2.5 rounded-lg border font-mono text-[10px] inline-flex items-center gap-1.5 ${recordingFreestyle ? 'border-[#d1603d] bg-[#d1603d]/28 text-[#f7c0b0]' : 'border-[#d1603d]/55 bg-[#d1603d]/16 text-[#f2a089]'}`}>
            {recordingFreestyle ? (<><span className="w-2 h-2 rounded-full bg-[#e05b3f] animate-rec shrink-0" /><span>{formatTime(recElapsedSec)}</span></>) : (<><Mic className="w-3.5 h-3.5" /><span className="hidden sm:inline">{pocketConnected ? 'REC·ĐT' : 'REC'}</span></>)}
          </button>
          <button type="button" onClick={() => setMoreOpen((v) => !v)} aria-label="Thêm công cụ beat" className={`min-h-[38px] min-w-[38px] rounded-lg border inline-flex items-center justify-center ${moreOpen ? 'border-[#e09f3e]/65 bg-[#e09f3e]/16 text-[#f0be71]' : 'border-[#353029] bg-[#1e1b17] text-[#a89f90]'}`}>
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {onHideDock && (
            <button type="button" onClick={onHideDock} aria-label="Ẩn thanh beat" title="Ẩn toàn bộ thanh beat" className="min-h-[38px] min-w-[34px] rounded-lg border border-[#353029] bg-[#1e1b17] text-[#a89f90] inline-flex items-center justify-center">
              <ChevronDown className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
