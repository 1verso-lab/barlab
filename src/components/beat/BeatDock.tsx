import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Heart, Link2, Square, X } from 'lucide-react';
import { extractYouTubeId, formatTime } from '../../lib/audioEngine';
import { analyzeAudioBlob, analyzeBeatGridFromBlob, snapToNearestBeat } from '../../lib/beatAnalyzer';
import { autoAlignGridFromPeaks, computeTapGrid } from '../../lib/rhythmGrid';
import { loadBlob, saveBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';
import type { BeatConfig, BeatSection, BlockType } from '../../types';
import type { BeatDockOverride, LineCuePoint } from './beatConstants';
import { SectionEditorBar } from './SectionEditorBar';
import { TransportBar } from './TransportBar';
import { IpadTransportBar } from '../ipad/IpadTransportBar';
import { useBeatPlayback } from './useBeatPlayback';
import { useFreestyleRecorder } from './useFreestyleRecorder';
import { WaveformCanvas } from './WaveformCanvas';
import { WaveformToolbar } from './WaveformToolbar';
import { PocketMicModal } from '../pocket/PocketMicModal';
import { usePocketMicSync } from '../pocket/usePocketMicSync';

export type { BeatDockOverride };

interface BeatDockProps {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  onTapTempo: () => void;
  togglePlaySignal: number;
  jumpBarSignal: { deltaBars: number; nonce: number } | null;
  jumpSectionSignal: { dir: -1 | 1; nonce: number } | null;
  loopCurrentSectionSignal: number;
  openFileSignal: number;
  tapBeatSignal?: number;
  override?: BeatDockOverride;
  ipadMode?: boolean;
  ipadDockHidden?: boolean;
  onToggleIpadDockHidden?: () => void;
}

export function BeatDock({
  isPlaying,
  setIsPlaying,
  onTapTempo,
  togglePlaySignal,
  jumpBarSignal,
  jumpSectionSignal,
  loopCurrentSectionSignal,
  openFileSignal,
  tapBeatSignal = 0,
  override,
  ipadMode = false,
  ipadDockHidden = false,
  onToggleIpadDockHidden,
}: BeatDockProps) {
  const {
    songs,
    activeSongId,
    activeLine: storeActiveLine,
    updateSongMeta: storeUpdateSongMeta,
    setActiveRightTab,
    seekRequest,
    setCurrentPlaybackSec,
    preRollBars,
    setPreRollBars,
    stampCurrentTimeToActiveLine: storeStampCurrentTime,
    stampAndAdvanceLine: storeStampAndAdvance,
    requestFocusLine: storeRequestFocusLine,
    applySectionsToBlocks: storeApplySectionsToBlocks,
    loopSection: storeLoopSection,
    addBeatItem,
    updateBeatItem,
    setBeatPickerOpen,
    setEditingBeatId,
    memos,
    addMemo,
    updateMemo,
    memoPlayRequest,
    clearMemoPlayRequest,
  } = useBarLabStore();

  const song = override?.song ?? songs.find((s) => s.id === activeSongId) ?? songs[0];
  const activeLine = override ? override.activeLine : storeActiveLine;
  const updateSongMeta = useCallback(
    (id: string, patch: { bpm?: number; beat?: BeatConfig }) => {
      if (override) override.onUpdateSongMeta(patch);
      else storeUpdateSongMeta(id, patch);
    },
    [override, storeUpdateSongMeta],
  );
  const stampCurrentTimeToActiveLine = override?.onStampCurrentTime ?? storeStampCurrentTime;
  const stampAndAdvanceLine = override?.onStampAndAdvance ?? storeStampAndAdvance;
  const requestFocusLine = override?.onFocusLine ?? storeRequestFocusLine;
  const applySectionsToBlocks = override?.onApplySectionsToBlocks ?? storeApplySectionsToBlocks;
  const loopSection = override?.onLoopSection ?? storeLoopSection;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ytInputOpen, setYtInputOpen] = useState(false);
  const [ytDraft, setYtDraft] = useState('');
  const [ytExpanded, setYtExpanded] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [lockingGrid, setLockingGrid] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [showWaveform, setShowWaveform] = useState(true);
  const [ipadCalibrateOpen, setIpadCalibrateOpen] = useState(false);
  const [showBeatGrid, setShowBeatGrid] = useState(true);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [barsPerLine, setBarsPerLine] = useState<1 | 2>(1);
  const [tapCount, setTapCount] = useState(0);
  const [activeLineLoopCount, setActiveLineLoopCount] = useState<0 | 2 | 4 | 8>(0);
  const tapGridRef = useRef<number[]>([]);
  const tapResetTimerRef = useRef<number | null>(null);

  const beat = song?.beat ?? { kind: 'metronome' as const };
  const bpm = song?.bpm ?? 92;
  const beatsPerBar: 3 | 4 = beat.beatsPerBar === 3 ? 3 : 4;
  const firstBeatSec = beat.firstBeatSec ?? 0;
  const sections = beat.sections ?? [];
  const youtubeId = beat.kind === 'youtube' && beat.youtubeUrl ? extractYouTubeId(beat.youtubeUrl) : null;

  const [bpmDraft, setBpmDraft] = useState(String(bpm));
  useEffect(() => {
    setBpmDraft(String(bpm));
  }, [bpm]);

  const playback = useBeatPlayback({
    song,
    activeLine,
    beat,
    bpm,
    beatsPerBar,
    firstBeatSec,
    sections,
    isPlaying,
    setIsPlaying,
    seekRequest,
    setCurrentPlaybackSec,
    updateSongMeta,
    loopSection,
    togglePlaySignal,
    jumpBarSignal,
    jumpSectionSignal,
    loopCurrentSectionSignal,
  });

  const peaks = playback.hiResPeaks.length > 0 ? playback.hiResPeaks : (beat.waveformPeaks ?? []);

  const handleRestartLoop = useCallback(() => {
    const target = beat.loopStartSec ?? playback.activeSection?.startSec ?? 0;
    playback.seekTo(target, true);
  }, [beat.loopStartSec, playback]);

  const freestyleMemos = useMemo(
    () => memos.filter((m) => m.songId === song?.id && m.beatStartSec != null),
    [memos, song?.id],
  );

  const pocket = usePocketMicSync({
    songId: song?.id,
    songTitle: (song && 'title' in song ? String(song.title) : beat.label) || 'Bản nháp',
    bpm,
    beatsPerBar,
    currentTime: playback.currentTime,
  });

  const freestyle = useFreestyleRecorder({
    songId: song?.id,
    beat,
    audioRef: playback.audioRef,
    localUrl: playback.localUrl,
    setIsPlaying,
    memos,
    addMemo,
    memoPlayRequest,
    clearMemoPlayRequest,
    externalStream: pocket.remoteStream,
    externalLatencyMs: pocket.latencyMs,
  });

  const activePlayingMemo = useMemo(
    () => (freestyle.playingMemoId ? memos.find((m) => m.id === freestyle.playingMemoId) ?? null : null),
    [freestyle.playingMemoId, memos],
  );

  const lineCues = useMemo<LineCuePoint[]>(() => {
    if (!song) return [];
    const list: LineCuePoint[] = [];
    for (const block of song.blocks) {
      block.lines.forEach((line, idx) => {
        if (line.cueSec != null) {
          const text = line.takes[line.activeTakeIndex]?.text?.trim() || '';
          list.push({
            sec: line.cueSec,
            text,
            hasText: text.length > 0,
            blockId: block.id,
            lineId: line.id,
            blockLabel: block.label,
            lineNum: idx + 1,
            isActive: activeLine?.blockId === block.id && activeLine?.lineId === line.id,
          });
        }
      });
    }
    return list;
  }, [song, activeLine]);

  const firstOpenFile = useRef(true);
  useEffect(() => {
    if (firstOpenFile.current) {
      firstOpenFile.current = false;
      return;
    }
    fileInputRef.current?.click();
  }, [openFileSignal]);

  const runAnalysis = async (blob: Blob, overrideLabel?: string, overrideKey?: string, beatItemId?: string) => {
    if (!song) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await analyzeAudioBlob(blob, overrideLabel ?? song.beat.label, beatsPerBar);
      playback.setDuration(res.durationSec);
      updateSongMeta(song.id, {
        bpm: res.bpm,
        beat: {
          ...song.beat,
          kind: 'local',
          label: overrideLabel ?? song.beat.label,
          localBlobKey: overrideKey ?? song.beat.localBlobKey,
          beatItemId: beatItemId ?? song.beat.beatItemId,
          durationSec: res.durationSec,
          firstBeatSec: res.firstBeatSec,
          detectedBpm: res.bpm,
          waveformPeaks: res.waveformPeaks,
          sections: res.sections,
          kickTimes: res.kickTimes,
          snareTimes: res.snareTimes,
        },
      });
      if (beatItemId) {
        updateBeatItem(beatItemId, {
          durationSec: res.durationSec,
          bpm: res.bpm,
          firstBeatSec: res.firstBeatSec,
          waveformPeaks: res.waveformPeaks,
          sections: res.sections,
          kickTimes: res.kickTimes,
          snareTimes: res.snareTimes,
        });
      }
      setShowWaveform(true);
    } catch {
      setAnalyzeError('Không phân tích được file âm thanh này (vẫn phát bình thường).');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLocalFile = async (file: File) => {
    if (!song) return;
    const itemId = `bt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const key = `${itemId}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    await saveBlob(key, file);
    addBeatItem({
      id: itemId,
      title: file.name.replace(/\.[^.]+$/, ''),
      blobKey: key,
      mimeType: file.type || 'audio/mpeg',
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
      syncedToR2: false,
    });
    updateSongMeta(song.id, {
      beat: {
        kind: 'local',
        label: file.name.replace(/\.[^.]+$/, ''),
        localBlobKey: key,
        beatItemId: itemId,
        loopStartSec: null,
        loopEndSec: null,
      },
    });
    await runAnalysis(file, file.name.replace(/\.[^.]+$/, ''), key, itemId);
  };

  const persistSections = useCallback(
    (nextSections: BeatSection[]) => {
      if (!song) return;
      updateSongMeta(song.id, { beat: { ...beat, sections: nextSections } });
      if (beat.beatItemId) updateBeatItem(beat.beatItemId, { sections: nextSections });
    },
    [beat, song, updateBeatItem, updateSongMeta],
  );

  const moveBoundary = useCallback(
    (boundaryIdx: number, rawSec: number, disableSnap: boolean) => {
      if (boundaryIdx < 0 || boundaryIdx >= sections.length - 1) return;
      const left = sections[boundaryIdx];
      const right = sections[boundaryIdx + 1];
      const target = disableSnap ? rawSec : snapToNearestBeat(rawSec, bpm, firstBeatSec);
      const rounded = Math.round(Math.max(left.startSec + 1.5, Math.min(right.endSec - 1.5, target)) * 100) / 100;
      if (rounded === left.endSec) return;
      persistSections(
        sections.map((s, i) =>
          i === boundaryIdx ? { ...s, endSec: rounded } : i === boundaryIdx + 1 ? { ...s, startSec: rounded } : s,
        ),
      );
    },
    [bpm, firstBeatSec, persistSections, sections],
  );

  const handleCommitBpm = (raw: string) => {
    if (!song) return;
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed) || parsed < 40) {
      setBpmDraft(String(bpm));
      return;
    }
    const clamped = Math.round(Math.max(40, Math.min(220, parsed)) * 100) / 100;
    setBpmDraft(String(clamped));
    updateSongMeta(song.id, { bpm: clamped });
    if (beat.beatItemId) updateBeatItem(beat.beatItemId, { bpm: clamped });
  };

  const handleAutoLockGrid = useCallback(async () => {
    if (!song || playback.effectiveDuration <= 1) return;
    setLockingGrid(true);
    try {
      let locked: { bpm: number; firstBeatSec: number } | null = null;
      if (beat.localBlobKey) {
        const blob = await loadBlob(beat.localBlobKey);
        if (blob) {
          locked = await analyzeBeatGridFromBlob(blob, beatsPerBar, bpm);
        }
      }
      if (!locked && peaks.length >= 40) {
        locked = autoAlignGridFromPeaks(peaks, playback.effectiveDuration, bpm, beatsPerBar);
      }
      if (!locked) return;
      setBpmDraft(String(locked.bpm));
      updateSongMeta(song.id, {
        bpm: locked.bpm,
        beat: { ...beat, firstBeatSec: locked.firstBeatSec },
      });
      if (beat.beatItemId) {
        updateBeatItem(beat.beatItemId, { bpm: locked.bpm, firstBeatSec: locked.firstBeatSec });
      }
    } finally {
      setLockingGrid(false);
    }
  }, [beat, beatsPerBar, bpm, peaks, playback.effectiveDuration, song, updateBeatItem, updateSongMeta]);

  const handleToggleTimeSig = () => {
    if (!song) return;
    const next: 3 | 4 = beatsPerBar === 4 ? 3 : 4;
    updateSongMeta(song.id, { beat: { ...beat, beatsPerBar: next } });
    if (beat.beatItemId) updateBeatItem(beat.beatItemId, { beatsPerBar: next });
  };

  const handleUpdateLoopBounds = useCallback(
    (startSec: number, endSec: number) => {
      if (!song) return;
      updateSongMeta(song.id, {
        beat: {
          ...beat,
          loopStartSec: Math.round(startSec * 100) / 100,
          loopEndSec: Math.round(endSec * 100) / 100,
        },
      });
    },
    [beat, song, updateSongMeta],
  );

  const handleApplyLineLoop = useCallback(
    (lineCount: 2 | 4 | 8) => {
      if (!song || beat.kind !== 'local') return;
      if (activeLineLoopCount === lineCount) {
        setActiveLineLoopCount(0);
        updateSongMeta(song.id, { beat: { ...beat, loopStartSec: null, loopEndSec: null } });
        return;
      }
      const barSec = (60 / Math.max(40, bpm)) * beatsPerBar;
      const flat = song.blocks.flatMap((b) =>
        b.lines.map((l) => ({ blockId: b.id, lineId: l.id, cueSec: l.cueSec ?? null, blockStart: b.startSec ?? null })),
      );
      const curIdx = activeLine
        ? flat.findIndex((x) => x.blockId === activeLine.blockId && x.lineId === activeLine.lineId)
        : -1;
      const startAnchor =
        (curIdx >= 0 ? flat[curIdx].cueSec ?? flat[curIdx].blockStart : null) ??
        firstBeatSec + Math.max(0, Math.floor((playback.currentTime - firstBeatSec) / barSec)) * barSec;
      const startSec = Math.max(0, Math.round(startAnchor * 100) / 100);

      const endLineCue = curIdx >= 0 && curIdx + lineCount < flat.length ? flat[curIdx + lineCount].cueSec : null;
      const fallbackEnd = startSec + lineCount * barsPerLine * barSec;
      const maxEnd = playback.effectiveDuration > 0 ? playback.effectiveDuration : fallbackEnd;
      const rawEnd = endLineCue != null && endLineCue > startSec + 0.4 ? endLineCue : fallbackEnd;
      const endSec = Math.min(maxEnd, Math.round(rawEnd * 100) / 100);
      if (endSec <= startSec + 0.4) return;

      setActiveLineLoopCount(lineCount);
      playback.setAutoLoopBars(0);
      handleUpdateLoopBounds(startSec, endSec);
      const cur = playback.audioRef.current?.currentTime ?? 0;
      if (cur < startSec || cur >= endSec - 0.1) {
        playback.seekTo(startSec, true);
      }
    },
    [activeLine, activeLineLoopCount, barsPerLine, beat, beatsPerBar, bpm, firstBeatSec, handleUpdateLoopBounds, playback, song, updateSongMeta],
  );

  const handleExpandLoopEdge = useCallback(
    (edge: 'in' | 'out', deltaBars: number) => {
      if (!song || beat.loopStartSec == null || beat.loopEndSec == null) return;
      const barSec = (60 / Math.max(40, bpm)) * beatsPerBar;
      const deltaSec = deltaBars * barSec;
      if (edge === 'in') {
        const nextStart = Math.max(0, beat.loopStartSec - deltaSec);
        handleUpdateLoopBounds(nextStart, beat.loopEndSec);
      } else {
        const maxEnd = playback.effectiveDuration > 0 ? playback.effectiveDuration : beat.loopEndSec + deltaSec;
        const nextEnd = Math.min(maxEnd, beat.loopEndSec + deltaSec);
        handleUpdateLoopBounds(beat.loopStartSec, nextEnd);
      }
    },
    [beat.loopEndSec, beat.loopStartSec, beatsPerBar, bpm, handleUpdateLoopBounds, playback.effectiveDuration, song],
  );

  const handleSetDownbeatHere = () => {
    if (!song || playback.effectiveDuration <= 0) return;
    const barSec = (60 / Math.max(40, bpm)) * beatsPerBar;
    const phase = Math.round((playback.currentTime % barSec) * 1000) / 1000;
    updateSongMeta(song.id, { beat: { ...beat, firstBeatSec: phase } });
    if (beat.beatItemId) updateBeatItem(beat.beatItemId, { firstBeatSec: phase });
  };

  const handleTapBeatGrid = useCallback(() => {
    if (!song) return;
    const audio = playback.audioRef.current;
    const usingAudioTime = Boolean(beat.kind === 'local' && audio && !audio.paused);
    const nowSec = usingAudioTime ? audio!.currentTime : performance.now() / 1000;
    const prev = tapGridRef.current;
    const last = prev[prev.length - 1];
    const nextTaps =
      last != null && (nowSec <= last || nowSec - last > 2.5)
        ? [nowSec]
        : [...prev, nowSec].slice(-8);
    tapGridRef.current = nextTaps;
    setTapCount(nextTaps.length);

    if (tapResetTimerRef.current !== null) window.clearTimeout(tapResetTimerRef.current);
    tapResetTimerRef.current = window.setTimeout(() => {
      tapGridRef.current = [];
      setTapCount(0);
    }, 2600);

    const grid = computeTapGrid(nextTaps, beatsPerBar);
    if (!grid) return;

    if (usingAudioTime) {
      updateSongMeta(song.id, {
        bpm: grid.bpm,
        beat: { ...beat, firstBeatSec: grid.firstBeatSec },
      });
      if (beat.beatItemId) {
        updateBeatItem(beat.beatItemId, { bpm: grid.bpm, firstBeatSec: grid.firstBeatSec });
      }
    } else {
      updateSongMeta(song.id, { bpm: grid.bpm });
      if (beat.beatItemId) updateBeatItem(beat.beatItemId, { bpm: grid.bpm });
    }
  }, [beat, beatsPerBar, playback.audioRef, song, updateBeatItem, updateSongMeta]);

  const firstTapSignal = useRef(true);
  useEffect(() => {
    if (firstTapSignal.current) {
      firstTapSignal.current = false;
      return;
    }
    handleTapBeatGrid();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tapBeatSignal]);

  const handleToggleZoomSection = () => {
    if (playback.isZoomed) {
      playback.setZoomWindow(null);
      return;
    }
    const targetSec = playback.activeSection ?? sections[0];
    if (targetSec && targetSec.endSec > targetSec.startSec + 1) {
      playback.setZoomWindow({ start: targetSec.startSec, end: targetSec.endSec, label: targetSec.label });
    } else if (playback.effectiveDuration > 16) {
      const span = Math.min(24, playback.effectiveDuration * 0.35);
      const start = Math.max(0, Math.min(playback.effectiveDuration - span, playback.currentTime - span * 0.25));
      playback.setZoomWindow({ start, end: start + span });
    }
  };

  const handleAddCustomSection = () => {
    if (!song || playback.effectiveDuration <= 0) return;
    const snapped = snapToNearestBeat(playback.currentTime, bpm, firstBeatSec);
    if (snapped <= 0.5 || snapped >= playback.effectiveDuration - 0.5) return;
    const existing =
      sections.length > 0
        ? [...sections]
        : [{ id: `sec_${Date.now()}_0`, label: 'Intro', type: 'intro' as BlockType, startSec: 0, endSec: playback.effectiveDuration, energy: 0.5 }];
    const idx = existing.findIndex((s) => snapped > s.startSec && snapped < s.endSec);
    if (idx === -1) return;
    const target = existing[idx];
    const nextPart: BeatSection = {
      id: `sec_${Date.now()}`,
      label: `Phần ${existing.length + 1}`,
      type: target.type === 'hook' ? 'verse' : 'hook',
      startSec: snapped,
      endSec: target.endSec,
      energy: target.energy,
    };
    updateSongMeta(song.id, {
      beat: { ...beat, sections: [...existing.slice(0, idx), { ...target, endSec: snapped }, nextPart, ...existing.slice(idx + 1)] },
    });
  };

  const handleSaveYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    if (!song) return;
    const id = extractYouTubeId(ytDraft);
    if (!id) return;
    updateSongMeta(song.id, { beat: { kind: 'youtube', label: `YouTube · ${id}`, youtubeUrl: ytDraft.trim() } });
    setYtInputOpen(false);
    setYtExpanded(true);
    setYtDraft('');
  };

  const clearBeat = () => {
    if (!song) return;
    playback.audioRef.current?.pause();
    playback.metronomeRef.current?.stop();
    setIsPlaying(false);
    playback.setMetronomeOn(false);
    updateSongMeta(song.id, { beat: { kind: 'metronome', label: `Metronome ${song.bpm} BPM` } });
  };

  return (
    <div
      className={`shrink-0 relative z-20 transition-colors ${isDraggingFile ? 'ring-2 ring-inset ring-[#e09f3e]' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('audio/')) void handleLocalFile(file);
      }}
    >
      {youtubeId && ytExpanded && (
        <div className="absolute bottom-full right-3 mb-2 w-72 sm:w-80 rounded-lg border border-[#3a342c] bg-[#181613] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#2b2722] text-[10px] font-mono text-[#a0988a]">
            <span className="truncate">YOUTUBE BEAT · {youtubeId}</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setYtExpanded(false)} className="p-0.5 hover:text-[#efe9dc]" title="Thu gọn">
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button onClick={clearBeat} className="p-0.5 hover:text-[#d1603d]" title="Gỡ beat">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="aspect-video bg-black">
            <iframe className="w-full h-full" src={`https://www.youtube.com/embed/${youtubeId}?rel=0`} title="YouTube Beat Player" allow="autoplay; encrypted-media" allowFullScreen />
          </div>
        </div>
      )}

      {ytInputOpen && (
        <form onSubmit={handleSaveYouTube} className="absolute bottom-full left-3 mb-2 w-72 sm:w-96 p-2.5 rounded-lg border border-[#464037] bg-[#1c1a17] shadow-2xl flex items-center gap-2">
          <Link2 className="w-4 h-4 text-[#e09f3e] shrink-0" />
          <input type="text" autoFocus value={ytDraft} onChange={(e) => setYtDraft(e.target.value)} placeholder="Dán link YouTube beat..." className="flex-1 min-w-0 bg-[#141311] border border-[#332f29] rounded px-2 py-1 text-xs text-[#efe9dc] placeholder:text-[#6f685d]" />
          <button type="submit" className="px-2.5 py-1 rounded bg-[#e09f3e]/20 border border-[#e09f3e]/60 text-[#e09f3e] font-mono text-[10px]">OK</button>
          <button type="button" onClick={() => setYtInputOpen(false)} className="p-1 text-[#8c8477] hover:text-[#efe9dc]"><X className="w-3.5 h-3.5" /></button>
        </form>
      )}

      {playback.localUrl && (
        <audio
          ref={playback.audioRef}
          src={playback.localUrl}
          onTimeUpdate={playback.handleTimeUpdate}
          onLoadedMetadata={(e) => playback.setDuration(e.currentTarget.duration || 0)}
          onEnded={() => {
            if (beat.loopStartSec != null && playback.audioRef.current) {
              playback.audioRef.current.currentTime = beat.loopStartSec;
              void playback.audioRef.current.play();
            } else {
              setIsPlaying(false);
            }
          }}
        />
      )}

      {beat.kind === 'local' && playback.localUrl && showWaveform && !(ipadMode && ipadDockHidden) && (
        <div className={`border-t border-[#332f29] bg-[#161412]/98 ${ipadMode ? 'px-3 py-1.5 space-y-1.5' : 'px-3 pt-2 pb-1.5 space-y-1.5'}`}>
          {ipadMode && (
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono ipad-no-select">
              <div className="flex items-center gap-2">
                <span className="text-[#e09f3e]">{bpm} BPM · {beatsPerBar}/4</span>
                {playback.effectiveDuration > 6 && (
                  <div className="inline-flex items-center rounded border border-[#353029] bg-[#12110f]">
                    <button
                      type="button"
                      onClick={() => {
                        const nextSpan = Math.min(playback.effectiveDuration, playback.viewSpan * 1.65);
                        if (nextSpan >= playback.effectiveDuration - 0.5) {
                          playback.setZoomWindow(null);
                          playback.setFollowPlayhead(true);
                          return;
                        }
                        const anchor = playback.currentTime >= playback.viewStart && playback.currentTime <= playback.viewEnd ? playback.currentTime : playback.viewStart + playback.viewSpan * 0.5;
                        const ratio = playback.viewSpan > 0 ? (anchor - playback.viewStart) / playback.viewSpan : 0.5;
                        const start = Math.max(0, Math.min(playback.effectiveDuration - nextSpan, anchor - ratio * nextSpan));
                        playback.setZoomWindow({ start, end: start + nextSpan });
                      }}
                      className="min-h-[28px] px-2 text-[#aba293]"
                    >
                      Zoom −
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextSpan = Math.max(4, playback.viewSpan * 0.6);
                        const anchor = playback.currentTime >= playback.viewStart && playback.currentTime <= playback.viewEnd ? playback.currentTime : playback.viewStart + playback.viewSpan * 0.5;
                        const ratio = playback.viewSpan > 0 ? (anchor - playback.viewStart) / playback.viewSpan : 0.5;
                        const start = Math.max(0, Math.min(playback.effectiveDuration - nextSpan, anchor - ratio * nextSpan));
                        playback.setZoomWindow({ start, end: start + nextSpan });
                      }}
                      className="min-h-[28px] px-2 border-l border-[#2e2923] text-[#aba293]"
                    >
                      +
                    </button>
                    {playback.isZoomed && (
                      <button
                        type="button"
                        onClick={() => { playback.setZoomWindow(null); playback.setFollowPlayhead(true); }}
                        className="min-h-[28px] px-2 border-l border-[#2e2923] text-[#e09f3e]"
                      >
                        Toàn bài
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIpadCalibrateOpen((v) => !v)}
                  className={`min-h-[28px] px-2 rounded border ${ipadCalibrateOpen ? 'border-[#e09f3e]/65 bg-[#e09f3e]/16 text-[#f0be71]' : 'border-[#353029] bg-[#1e1b17] text-[#a89f90]'}`}
                >
                  Chỉnh nhịp
                </button>
                <button
                  type="button"
                  onClick={() => setShowWaveform(false)}
                  className="min-h-[28px] px-2 rounded border border-[#353029] bg-[#1e1b17] text-[#a89f90]"
                >
                  Ẩn sóng
                </button>
              </div>
            </div>
          )}
          {(!ipadMode || ipadCalibrateOpen) && (
            <WaveformToolbar
            analyzing={analyzing}
            analyzeError={analyzeError}
            bpmDraft={bpmDraft}
            setBpmDraft={setBpmDraft}
            onCommitBpm={handleCommitBpm}
            bpm={bpm}
            beatsPerBar={beatsPerBar}
            firstBeatSec={firstBeatSec}
            currentTime={playback.currentTime}
            effectiveDuration={playback.effectiveDuration}
            currentBar={playback.currentBar}
            liveBeatInfo={playback.liveBeatInfo}
            sections={sections}
            showBeatGrid={showBeatGrid}
            setShowBeatGrid={setShowBeatGrid}
            isZoomed={playback.isZoomed}
            viewSpan={playback.viewSpan}
            followPlayhead={playback.followPlayhead}
            setFollowPlayhead={playback.setFollowPlayhead}
            setZoomWindow={playback.setZoomWindow}
            hoverTime={hoverTime}
            onToggleTimeSig={handleToggleTimeSig}
            onHalfDoubleBpm={(factor) => {
              if (!song) return;
              const nextBpm = Math.round(Math.max(40, Math.min(220, song.bpm * factor)) * 10) / 10;
              setBpmDraft(String(nextBpm));
              updateSongMeta(song.id, { bpm: nextBpm });
              if (beat.beatItemId) updateBeatItem(beat.beatItemId, { bpm: nextBpm });
            }}
            onReanalyze={() => void (beat.localBlobKey && loadBlob(beat.localBlobKey).then((blob) => blob && runAnalysis(blob, undefined, undefined, beat.beatItemId)))}
            onAddCustomSection={handleAddCustomSection}
            onApplySectionsToBlocks={applySectionsToBlocks}
            barsPerLine={barsPerLine}
            onToggleBarsPerLine={() => setBarsPerLine((v) => (v === 1 ? 2 : 1))}
            onTapBeatGrid={handleTapBeatGrid}
            tapCount={tapCount}
            lockingGrid={lockingGrid}
            onAutoLockGrid={() => void handleAutoLockGrid()}
            onSetDownbeatHere={handleSetDownbeatHere}
            onToggleZoomSection={handleToggleZoomSection}
            onJumpBars={(delta) => playback.seekTo(playback.currentTime + delta * (60 / Math.max(40, bpm)) * 4, false)}
            onCollapseWaveform={() => setShowWaveform(false)}
          />
          )}
          <WaveformCanvas
            beat={beat}
            bpm={bpm}
            beatsPerBar={beatsPerBar}
            firstBeatSec={firstBeatSec}
            sections={sections}
            peaks={peaks}
            lineCues={lineCues}
            currentTime={playback.currentTime}
            effectiveDuration={playback.effectiveDuration}
            viewStart={playback.viewStart}
            viewEnd={playback.viewEnd}
            viewSpan={playback.viewSpan}
            isZoomed={playback.isZoomed}
            showBeatGrid={showBeatGrid}
            editingSectionId={editingSectionId}
            hoverTime={hoverTime}
            setHoverTime={setHoverTime}
            setEditingSectionId={setEditingSectionId}
            setFollowPlayhead={playback.setFollowPlayhead}
            setZoomWindow={playback.setZoomWindow}
            moveBoundary={moveBoundary}
            onUpdateLoopBounds={handleUpdateLoopBounds}
            freestyleMemos={freestyleMemos}
            playingMemoId={freestyle.playingMemoId}
            recordingFreestyle={freestyle.recording}
            recStartSec={freestyle.recStartSec}
            onPlayMemo={(m) => void freestyle.playMemoWithBeat(m)}
            seekTo={playback.seekTo}
            requestFocusLine={requestFocusLine}
            loopSection={loopSection}
            panStateRef={playback.panStateRef}
            scrollbarDragRef={playback.scrollbarDragRef}
            ipadMode={ipadMode}
          />
          {(!ipadMode || ipadCalibrateOpen) && (
            <SectionEditorBar
              sections={sections}
              bpm={bpm}
              currentTime={playback.currentTime}
              activeSectionId={playback.activeSection?.id ?? null}
              editingSectionId={editingSectionId}
              setEditingSectionId={setEditingSectionId}
              onUpdateSectionField={(secId, patch) => persistSections(sections.map((s) => (s.id === secId ? { ...s, ...patch } : s)))}
              onNudgeSectionEdge={(secId, edge, targetSec) => {
                const idx = sections.findIndex((s) => s.id === secId);
                if (edge === 'start' && idx > 0) moveBoundary(idx - 1, targetSec, true);
                else if (edge === 'end' && idx >= 0 && idx < sections.length - 1) moveBoundary(idx, targetSec, true);
              }}
              onDeleteAndMergeSection={(secId) => {
                if (sections.length <= 1) return;
                const idx = sections.findIndex((s) => s.id === secId);
                if (idx === -1) return;
                const next = [...sections];
                if (idx > 0) {
                  next[idx - 1] = { ...next[idx - 1], endSec: sections[idx].endSec };
                  next.splice(idx, 1);
                } else {
                  next[1] = { ...next[1], startSec: sections[idx].startSec };
                  next.splice(0, 1);
                }
                setEditingSectionId(null);
                persistSections(next);
              }}
              onSeekTo={playback.seekTo}
              onLoopSection={loopSection}
            />
          )}
        </div>
      )}

      {ipadMode && ipadDockHidden ? (
        <button
          type="button"
          onClick={onToggleIpadDockHidden}
          className="fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 min-h-[38px] px-3 rounded-full border border-[#e09f3e]/55 bg-[#1b1915]/95 backdrop-blur-md shadow-xl font-mono text-[11px] text-[#f0be71] inline-flex items-center gap-1.5 ipad-no-select"
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Hiện Beat</span>
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      ) : ipadMode ? (
        <IpadTransportBar
          beat={beat}
          bpm={bpm}
          localUrl={playback.localUrl}
          youtubeId={youtubeId}
          ytExpanded={ytExpanded}
          setYtExpanded={setYtExpanded}
          setYtInputOpen={setYtInputOpen}
          isPlaying={isPlaying}
          metronomeOn={playback.metronomeOn}
          currentBar={playback.currentBar}
          currentTime={playback.currentTime}
          effectiveDuration={playback.effectiveDuration}
          showWaveform={showWaveform}
          setShowWaveform={setShowWaveform}
          preRollBars={preRollBars}
          activeLineLoopCount={activeLineLoopCount}
          onApplyLineLoop={handleApplyLineLoop}
          onExpandLoopEdge={handleExpandLoopEdge}
          playbackRate={playback.playbackRate}
          hasOverride={Boolean(override)}
          fileInputRef={fileInputRef}
          onLocalFile={(f) => void handleLocalFile(f)}
          onTogglePlay={playback.handleTogglePlay}
          onToggleMetronome={playback.handleToggleMetronome}
          onCyclePreRoll={() => setPreRollBars(preRollBars === 0 ? 1 : preRollBars === 1 ? 2 : 0)}
          onCycleSpeed={() => {
            const speeds = [0.75, 0.85, 1, 1.1];
            playback.setPlaybackRate(speeds[(speeds.findIndex((s) => Math.abs(s - playback.playbackRate) < 0.02) + 1) % speeds.length]);
          }}
          onSetLoopPoint={(point) => {
            if (!song || !playback.audioRef.current) return;
            setActiveLineLoopCount(0);
            playback.setAutoLoopBars(0);
            const t = Math.round(snapToNearestBeat(playback.audioRef.current.currentTime, bpm, firstBeatSec) * 10) / 10;
            updateSongMeta(song.id, { beat: point === 'A' ? { ...beat, loopStartSec: t } : { ...beat, loopEndSec: t } });
          }}
          onRestartLoop={handleRestartLoop}
          onClearLoop={() => {
            setActiveLineLoopCount(0);
            playback.setAutoLoopBars(0);
            if (song) updateSongMeta(song.id, { beat: { ...beat, loopStartSec: null, loopEndSec: null } });
          }}
          onOpenBeatPicker={() => (override?.onOpenBeatPicker ? override.onOpenBeatPicker() : setBeatPickerOpen(true))}
          onEditBeat={(id) => setEditingBeatId(id)}
          onTapTempo={onTapTempo}
          recordingFreestyle={freestyle.recording}
          recElapsedSec={freestyle.recElapsedSec}
          onToggleFreestyleRec={() => {
            void freestyle.toggleFreestyleRec();
            if (!freestyle.recording) setActiveRightTab('memos');
          }}
          onOpenPocketMic={() => pocket.setModalOpen(true)}
          pocketConnected={pocket.phoneConnected}
          onHideDock={onToggleIpadDockHidden}
        />
      ) : (
        <TransportBar
          beat={beat}
          bpm={bpm}
          localUrl={playback.localUrl}
          youtubeId={youtubeId}
          ytExpanded={ytExpanded}
          setYtExpanded={setYtExpanded}
          setYtInputOpen={setYtInputOpen}
          isPlaying={isPlaying}
          metronomeOn={playback.metronomeOn}
          beatNumber={playback.beatNumber}
          liveBeatInfo={playback.liveBeatInfo}
          currentBar={playback.currentBar}
          currentTime={playback.currentTime}
          effectiveDuration={playback.effectiveDuration}
          showWaveform={showWaveform}
          setShowWaveform={setShowWaveform}
          preRollBars={preRollBars}
          activeLineLoopCount={activeLineLoopCount}
          onApplyLineLoop={handleApplyLineLoop}
          onExpandLoopEdge={handleExpandLoopEdge}
          playbackRate={playback.playbackRate}
          hasOverride={Boolean(override)}
          fileInputRef={fileInputRef}
          onLocalFile={(f) => void handleLocalFile(f)}
          onTogglePlay={playback.handleTogglePlay}
          onToggleMetronome={playback.handleToggleMetronome}
          onStampCurrentTime={stampCurrentTimeToActiveLine}
          onStampAndAdvance={stampAndAdvanceLine}
          onCyclePreRoll={() => setPreRollBars(preRollBars === 0 ? 1 : preRollBars === 1 ? 2 : 0)}
          onCycleSpeed={() => {
            const speeds = [0.75, 0.85, 1, 1.1];
            playback.setPlaybackRate(speeds[(speeds.findIndex((s) => Math.abs(s - playback.playbackRate) < 0.02) + 1) % speeds.length]);
          }}
          onSetLoopPoint={(point) => {
            if (!song || !playback.audioRef.current) return;
            setActiveLineLoopCount(0);
            playback.setAutoLoopBars(0);
            const t = Math.round(snapToNearestBeat(playback.audioRef.current.currentTime, bpm, firstBeatSec) * 10) / 10;
            updateSongMeta(song.id, { beat: point === 'A' ? { ...beat, loopStartSec: t } : { ...beat, loopEndSec: t } });
          }}
          onRestartLoop={handleRestartLoop}
          onClearLoop={() => {
            setActiveLineLoopCount(0);
            playback.setAutoLoopBars(0);
            if (song) updateSongMeta(song.id, { beat: { ...beat, loopStartSec: null, loopEndSec: null } });
          }}
          onOpenBeatPicker={() => (override?.onOpenBeatPicker ? override.onOpenBeatPicker() : setBeatPickerOpen(true))}
          onEditBeat={(id) => setEditingBeatId(id)}
          onTapTempo={onTapTempo}
          recordingFreestyle={freestyle.recording}
          recElapsedSec={freestyle.recElapsedSec}
          onToggleFreestyleRec={() => {
            void freestyle.toggleFreestyleRec();
            if (!freestyle.recording) setActiveRightTab('memos');
          }}
          onOpenPocketMic={() => pocket.setModalOpen(true)}
          pocketConnected={pocket.phoneConnected}
        />
      )}

      <PocketMicModal
        open={pocket.modalOpen}
        onClose={() => pocket.setModalOpen(false)}
        sessionToken={pocket.sessionToken}
        songTitle={(song && 'title' in song ? String(song.title) : beat.label) || 'Bản nháp'}
        bpm={bpm}
        phoneConnected={pocket.phoneConnected}
        rtcState={pocket.rtcState}
        micLevel={pocket.micLevel}
        latencyMs={pocket.latencyMs}
        setLatencyMs={pocket.setLatencyMs}
        creating={pocket.creating}
        error={pocket.error}
        onCreateSession={() => void pocket.createSession()}
        onDisconnect={pocket.disconnectPhone}
      />

      {(activePlayingMemo || freestyle.recError) && (
        <div className="border-t border-[#2c2822] bg-[#161412] px-3 py-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
          {freestyle.recError ? (
            <span className="text-[#f2a089]">{freestyle.recError}</span>
          ) : activePlayingMemo ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#e09f3e]" />
                <span className="text-[#efe9dc] truncate">{activePlayingMemo.label}</span>
                <span className="text-[#8c8477]">{formatTime(activePlayingMemo.durationMs / 1000)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => updateMemo(activePlayingMemo.id, { starred: !activePlayingMemo.starred })}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border transition-colors ${
                    activePlayingMemo.starred
                      ? 'border-[#e09f3e]/60 bg-[#e09f3e]/18 text-[#f0be71]'
                      : 'border-[#332f29] text-[#a0988a] hover:text-[#f0be71]'
                  }`}
                  title="Đánh dấu đoạn nền tảng"
                >
                  <Heart className={`w-3 h-3 ${activePlayingMemo.starred ? 'fill-current' : ''}`} />
                  {activePlayingMemo.starred ? 'Đã tim' : 'Tim'}
                </button>
                <button
                  onClick={() => freestyle.setSoloVoice((v) => !v)}
                  className={`px-1.5 py-0.5 rounded border ${
                    freestyle.soloVoice
                      ? 'border-[#84a9c9]/60 bg-[#84a9c9]/15 text-[#a9cbe8]'
                      : 'border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]'
                  }`}
                >
                  {freestyle.soloVoice ? 'Chỉ voice' : 'Kèm beat'}
                </button>
                <button
                  onClick={freestyle.stopMemoPlayback}
                  className="p-1 rounded border border-[#332f29] text-[#a0988a] hover:text-[#f2a089]"
                  title="Dừng nghe lại"
                >
                  <Square className="w-2.5 h-2.5" />
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
