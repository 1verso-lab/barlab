import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Disc3,
  FolderOpen,
  LayoutList,
  Link2,
  Loader2,
  MapPin,
  Mic,
  Pause,
  Pencil,
  Play,
  Repeat,
  Scissors,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { extractYouTubeId, formatTime, MetronomeEngine } from '../../lib/audioEngine';
import {
  analyzeAudioBlob,
  getBarNumberAtTime,
  snapToNearestBeat,
} from '../../lib/beatAnalyzer';
import { loadBlob, saveBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';
import { BLOCK_TYPE_LABELS, type BeatSection, type BlockType } from '../../types';

const ALL_SECTION_TYPES: BlockType[] = ['intro', 'verse', 'pre-hook', 'hook', 'chorus', 'bridge', 'outro'];

const SECTION_COLORS: Record<BlockType, { fill: string; stroke: string; text: string }> = {
  intro: { fill: 'rgba(108, 142, 173, 0.22)', stroke: 'rgba(108, 142, 173, 0.72)', text: '#9dc0de' },
  verse: { fill: 'rgba(224, 159, 62, 0.2)', stroke: 'rgba(224, 159, 62, 0.72)', text: '#f0bc6b' },
  'pre-hook': { fill: 'rgba(155, 114, 170, 0.22)', stroke: 'rgba(155, 114, 170, 0.72)', text: '#cbaadd' },
  hook: { fill: 'rgba(209, 96, 61, 0.24)', stroke: 'rgba(209, 96, 61, 0.78)', text: '#ee8e72' },
  chorus: { fill: 'rgba(201, 122, 64, 0.24)', stroke: 'rgba(201, 122, 64, 0.78)', text: '#f0ab72' },
  bridge: { fill: 'rgba(108, 154, 139, 0.22)', stroke: 'rgba(108, 154, 139, 0.72)', text: '#8fc2b1' },
  outro: { fill: 'rgba(140, 132, 119, 0.2)', stroke: 'rgba(140, 132, 119, 0.6)', text: '#bdb4a4' },
};

interface BeatDockProps {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  onTapTempo: () => void;
  togglePlaySignal: number;
  jumpBarSignal: { deltaBars: number; nonce: number } | null;
  jumpSectionSignal: { dir: -1 | 1; nonce: number } | null;
  loopCurrentSectionSignal: number;
  openFileSignal: number;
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
}: BeatDockProps) {
  const {
    songs,
    activeSongId,
    updateSongMeta,
    setActiveRightTab,
    seekRequest,
    setCurrentPlaybackSec,
    preRollEnabled,
    setPreRollEnabled,
    stampCurrentTimeToActiveLine,
    applySectionsToBlocks,
    loopSection,
    addBeatItem,
    updateBeatItem,
    setBeatPickerOpen,
    setEditingBeatId,
  } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];

  const metronomeRef = useRef<MetronomeEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveformWrapRef = useRef<HTMLDivElement | null>(null);

  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [ytInputOpen, setYtInputOpen] = useState(false);
  const [ytDraft, setYtDraft] = useState('');
  const [ytExpanded, setYtExpanded] = useState(true);
  const [beatNumber, setBeatNumber] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [showWaveform, setShowWaveform] = useState(true);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [dragBoundaryIdx, setDragBoundaryIdx] = useState<number | null>(null);
  const [hoverBoundaryIdx, setHoverBoundaryIdx] = useState<number | null>(null);
  const didDragBoundaryRef = useRef(false);

  const beat = song?.beat ?? { kind: 'metronome' as const };
  const bpm = song?.bpm ?? 92;
  const firstBeatSec = beat.firstBeatSec ?? 0;
  const sections = beat.sections ?? [];
  const peaks = beat.waveformPeaks ?? [];
  const effectiveDuration = duration || beat.durationSec || 0;
  const youtubeId = beat.kind === 'youtube' && beat.youtubeUrl ? extractYouTubeId(beat.youtubeUrl) : null;

  const lineCues = useMemo(() => {
    if (!song) return [];
    const list: Array<{ sec: number; label: string; blockLabel: string }> = [];
    for (const block of song.blocks) {
      for (const line of block.lines) {
        if (line.cueSec != null) {
          const text = line.takes[line.activeTakeIndex]?.text?.trim() || '(trống)';
          list.push({
            sec: line.cueSec,
            label: text.slice(0, 32),
            blockLabel: block.label,
          });
        }
      }
    }
    return list;
  }, [song]);

  const currentBar = useMemo(
    () => getBarNumberAtTime(currentTime, bpm, firstBeatSec),
    [currentTime, bpm, firstBeatSec],
  );

  const activeSection = useMemo(
    () => sections.find((s) => currentTime >= s.startSec && currentTime < s.endSec) ?? null,
    [sections, currentTime],
  );

  // Metronome engine init
  useEffect(() => {
    const engine = new MetronomeEngine();
    engine.setOnBeat((beatIdx) => {
      setBeatNumber((beatIdx % 4) + 1);
    });
    metronomeRef.current = engine;
    return () => engine.stop();
  }, []);

  useEffect(() => {
    if (song?.bpm) metronomeRef.current?.setBpm(song.bpm);
  }, [song?.bpm]);

  // Open file picker signal from empty draft card
  const firstOpenFile = useRef(true);
  useEffect(() => {
    if (firstOpenFile.current) {
      firstOpenFile.current = false;
      return;
    }
    fileInputRef.current?.click();
  }, [openFileSignal]);

  // Load local beat blob from IndexedDB
  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    if (beat.kind === 'local' && beat.localBlobKey) {
      loadBlob(beat.localBlobKey)
        .then((blob) => {
          if (!active || !blob) return;
          createdUrl = URL.createObjectURL(blob);
          setLocalUrl(createdUrl);
        })
        .catch(() => undefined);
    } else {
      setLocalUrl(null);
      setCurrentTime(0);
      setDuration(0);
    }
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [beat.kind, beat.localBlobKey]);

  const seekTo = useCallback(
    (targetSec: number, autoplay = false) => {
      const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, targetSec) : targetSec);
      setCurrentTime(clamped);
      setCurrentPlaybackSec(clamped);
      if (audioRef.current) {
        audioRef.current.currentTime = clamped;
        if (autoplay) {
          void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
        }
      }
    },
    [effectiveDuration, setCurrentPlaybackSec, setIsPlaying],
  );

  // External seek requests (from clicking line cue / block cue / section loop)
  useEffect(() => {
    if (!seekRequest) return;
    seekTo(seekRequest.sec, seekRequest.autoplay);
  }, [seekRequest, seekTo]);

  // Toggle play from Space hotkey
  const firstSignal = useRef(true);
  useEffect(() => {
    if (firstSignal.current) {
      firstSignal.current = false;
      return;
    }
    handleTogglePlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [togglePlaySignal]);

  // Bar jump hotkey signal
  useEffect(() => {
    if (!jumpBarSignal || !localUrl) return;
    const barSec = (60 / Math.max(40, bpm)) * 4;
    seekTo(currentTime + jumpBarSignal.deltaBars * barSec, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpBarSignal]);

  // Jump prev/next section hotkey
  useEffect(() => {
    if (!jumpSectionSignal || sections.length === 0) return;
    const curIdx = sections.findIndex((s) => currentTime >= s.startSec - 0.15 && currentTime < s.endSec - 0.15);
    let nextIdx = 0;
    if (jumpSectionSignal.dir === 1) {
      nextIdx = curIdx === -1 ? 0 : Math.min(sections.length - 1, curIdx + 1);
    } else {
      if (curIdx > 0 && currentTime - sections[curIdx].startSec > 2.2) {
        nextIdx = curIdx;
      } else {
        nextIdx = Math.max(0, curIdx - 1);
      }
    }
    seekTo(sections[nextIdx].startSec, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpSectionSignal]);

  // Loop current section hotkey (L)
  const firstLoopSignal = useRef(true);
  useEffect(() => {
    if (firstLoopSignal.current) {
      firstLoopSignal.current = false;
      return;
    }
    if (activeSection) {
      loopSection(activeSection.startSec, activeSection.endSec);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loopCurrentSectionSignal]);

  const handleTogglePlay = () => {
    if (!song) return;
    if (beat.kind === 'local' && audioRef.current && localUrl) {
      if (isPlaying) {
        audioRef.current.pause();
        metronomeRef.current?.stop();
        setIsPlaying(false);
      } else {
        void audioRef.current.play();
        if (metronomeOn) metronomeRef.current?.start(song.bpm);
        setIsPlaying(true);
      }
      return;
    }

    if (isPlaying) {
      metronomeRef.current?.stop();
      setIsPlaying(false);
      setMetronomeOn(false);
      setBeatNumber(0);
    } else {
      metronomeRef.current?.start(song.bpm);
      setIsPlaying(true);
      setMetronomeOn(true);
    }
  };

  const handleToggleMetronome = () => {
    if (!song) return;
    if (metronomeOn) {
      metronomeRef.current?.stop();
      setMetronomeOn(false);
      setBeatNumber(0);
      if (beat.kind !== 'local') setIsPlaying(false);
    } else {
      metronomeRef.current?.start(song.bpm);
      setMetronomeOn(true);
      if (beat.kind !== 'local') setIsPlaying(true);
    }
  };

  const runAnalysis = async (blob: Blob, overrideLabel?: string, overrideKey?: string, beatItemId?: string) => {
    if (!song) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await analyzeAudioBlob(blob);
      setDuration(res.durationSec);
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
        },
      });
      if (beatItemId) {
        updateBeatItem(beatItemId, {
          durationSec: res.durationSec,
          bpm: res.bpm,
          firstBeatSec: res.firstBeatSec,
          waveformPeaks: res.waveformPeaks,
          sections: res.sections,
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

  const handleReanalyze = async () => {
    if (!beat.localBlobKey) return;
    const blob = await loadBlob(beat.localBlobKey);
    if (!blob) return;
    await runAnalysis(blob);
  };

  const handleHalfDoubleBpm = (factor: 0.5 | 2) => {
    if (!song) return;
    const nextBpm = Math.max(50, Math.min(200, Math.round(song.bpm * factor)));
    updateSongMeta(song.id, { bpm: nextBpm });
  };

  const handleAddCustomSection = () => {
    if (!song || effectiveDuration <= 0) return;
    const snapped = snapToNearestBeat(currentTime, bpm, firstBeatSec);
    if (snapped <= 0.5 || snapped >= effectiveDuration - 0.5) return;

    const existing = sections.length > 0
      ? [...sections]
      : [{ id: `sec_${Date.now()}_0`, label: 'Intro', type: 'intro' as BlockType, startSec: 0, endSec: effectiveDuration, energy: 0.5 }];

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
    const updated = [
      ...existing.slice(0, idx),
      { ...target, endSec: snapped },
      nextPart,
      ...existing.slice(idx + 1),
    ];
    updateSongMeta(song.id, { beat: { ...beat, sections: updated } });
  };

  const handleSaveYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    if (!song) return;
    const id = extractYouTubeId(ytDraft);
    if (!id) return;
    updateSongMeta(song.id, {
      beat: {
        kind: 'youtube',
        label: `YouTube · ${id}`,
        youtubeUrl: ytDraft.trim(),
      },
    });
    setYtInputOpen(false);
    setYtExpanded(true);
    setYtDraft('');
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const t = audio.currentTime;
    setCurrentTime(t);
    setCurrentPlaybackSec(t);
    if (
      beat.loopStartSec != null &&
      beat.loopEndSec != null &&
      beat.loopEndSec > beat.loopStartSec &&
      t >= beat.loopEndSec
    ) {
      audio.currentTime = beat.loopStartSec;
    }
  };

  const setLoopPoint = (point: 'A' | 'B') => {
    if (!song || !audioRef.current) return;
    const t = Math.round(snapToNearestBeat(audioRef.current.currentTime, bpm, firstBeatSec) * 10) / 10;
    if (point === 'A') {
      updateSongMeta(song.id, { beat: { ...beat, loopStartSec: t } });
    } else {
      updateSongMeta(song.id, { beat: { ...beat, loopEndSec: t } });
    }
  };

  const clearLoop = () => {
    if (!song) return;
    updateSongMeta(song.id, { beat: { ...beat, loopStartSec: null, loopEndSec: null } });
  };

  const clearBeat = () => {
    if (!song) return;
    audioRef.current?.pause();
    metronomeRef.current?.stop();
    setIsPlaying(false);
    setMetronomeOn(false);
    updateSongMeta(song.id, { beat: { kind: 'metronome', label: `Metronome ${song.bpm} BPM` } });
  };

  // Draw crisp HiDPI interactive waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = waveformWrapRef.current;
    if (!canvas || !wrap || !showWaveform || beat.kind !== 'local' || effectiveDuration <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = wrap.clientWidth;
    const height = 66;
    if (width <= 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const xOf = (sec: number) => (Math.max(0, Math.min(effectiveDuration, sec)) / effectiveDuration) * width;
    const bandHeight = 16;
    const waveTop = bandHeight + 3;
    const waveBottom = height - 8;
    const waveMid = (waveTop + waveBottom) / 2;
    const waveMaxHalf = (waveBottom - waveTop) / 2;

    // 1. Section colored bands along top
    sections.forEach((sec, idx) => {
      const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
      const sx = xOf(sec.startSec);
      const ex = xOf(sec.endSec);
      const sw = Math.max(2, ex - sx - 1);
      ctx.fillStyle = editingSectionId === sec.id ? col.stroke : col.fill;
      ctx.globalAlpha = editingSectionId === sec.id ? 0.35 : 1;
      ctx.fillRect(sx, 0, sw, bandHeight);
      ctx.globalAlpha = 1;
      ctx.fillStyle = col.stroke;
      ctx.fillRect(sx, bandHeight - 1.5, sw, 1.5);

      if (sw > 38) {
        ctx.font = '500 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = col.text;
        ctx.fillText(sec.label.toUpperCase(), sx + 5, 11, sw - 8);
      }

      // Interior draggable boundary handle
      if (idx < sections.length - 1) {
        const bx = Math.round(ex);
        const isActiveHandle = dragBoundaryIdx === idx || hoverBoundaryIdx === idx;
        ctx.fillStyle = isActiveHandle ? '#efe9dc' : 'rgba(239, 233, 220, 0.25)';
        ctx.fillRect(bx - (isActiveHandle ? 1.5 : 0.5), 0, isActiveHandle ? 3 : 1, isActiveHandle ? height : bandHeight + 6);
      }
    });

    // 2. Vertical bar grid lines (every 4 bars)
    const barSec = (60 / Math.max(40, bpm)) * 4;
    let barIdx = 1;
    ctx.strokeStyle = 'rgba(239, 233, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let t = firstBeatSec; t < effectiveDuration; t += barSec) {
      if ((barIdx - 1) % 4 === 0) {
        const bx = Math.round(xOf(t)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(bx, waveTop);
        ctx.lineTo(bx, waveBottom);
        ctx.stroke();
        if (width >= 480) {
          ctx.font = '400 8px "IBM Plex Mono", monospace';
          ctx.fillStyle = 'rgba(160, 152, 138, 0.48)';
          ctx.fillText(`B${barIdx}`, bx + 2, waveBottom - 2);
        }
      }
      barIdx++;
    }

    // 3. A-B loop region glow
    if (beat.loopStartSec != null && beat.loopEndSec != null && beat.loopEndSec > beat.loopStartSec) {
      const lx = xOf(beat.loopStartSec);
      const rx = xOf(beat.loopEndSec);
      ctx.fillStyle = 'rgba(224, 159, 62, 0.14)';
      ctx.fillRect(lx, bandHeight, rx - lx, height - bandHeight);
      ctx.fillStyle = '#e09f3e';
      ctx.fillRect(lx, bandHeight, 2, height - bandHeight);
      ctx.fillRect(rx - 2, bandHeight, 2, height - bandHeight);
    }

    // 4. Waveform bars
    const drawPeaks = peaks.length > 0 ? peaks : Array.from({ length: 140 }, () => 0.28);
    const barW = Math.max(1.5, width / drawPeaks.length - 1);
    const progressX = xOf(currentTime);

    drawPeaks.forEach((p, idx) => {
      const x = (idx / drawPeaks.length) * width;
      const half = Math.max(2, p * waveMaxHalf);
      ctx.fillStyle = x <= progressX ? '#e09f3e' : 'rgba(239, 233, 220, 0.22)';
      ctx.fillRect(x, waveMid - half, barW, half * 2);
    });

    // 5. Line cue diamond pins along bottom
    for (const cue of lineCues) {
      const cx = xOf(cue.sec);
      ctx.fillStyle = '#81b29a';
      ctx.beginPath();
      ctx.moveTo(cx, height - 8);
      ctx.lineTo(cx + 3.5, height - 4.5);
      ctx.lineTo(cx, height - 1);
      ctx.lineTo(cx - 3.5, height - 4.5);
      ctx.closePath();
      ctx.fill();
    }

    // 6. Hover cursor
    if (hoverTime != null) {
      const hx = xOf(hoverTime);
      ctx.fillStyle = 'rgba(239, 233, 220, 0.35)';
      ctx.fillRect(hx, bandHeight, 1, height - bandHeight);
    }

    // 7. Playhead
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(progressX - 1, 0, 2, height);
  }, [beat.kind, beat.loopEndSec, beat.loopStartSec, bpm, currentTime, dragBoundaryIdx, editingSectionId, effectiveDuration, firstBeatSec, hoverBoundaryIdx, hoverTime, lineCues, peaks, sections, showWaveform]);

  const persistSections = useCallback(
    (nextSections: BeatSection[]) => {
      if (!song) return;
      updateSongMeta(song.id, { beat: { ...beat, sections: nextSections } });
      if (beat.beatItemId) {
        updateBeatItem(beat.beatItemId, { sections: nextSections });
      }
    },
    [beat, song, updateBeatItem, updateSongMeta],
  );

  const findBoundaryNearX = (clientX: number, rect: DOMRect): number | null => {
    if (sections.length < 2 || effectiveDuration <= 0 || rect.width <= 0) return null;
    const x = clientX - rect.left;
    for (let i = 0; i < sections.length - 1; i++) {
      const bx = (sections[i].endSec / effectiveDuration) * rect.width;
      if (Math.abs(x - bx) <= 7) return i;
    }
    return null;
  };

  const moveBoundary = useCallback(
    (boundaryIdx: number, rawSec: number, disableSnap: boolean) => {
      if (boundaryIdx < 0 || boundaryIdx >= sections.length - 1) return;
      const left = sections[boundaryIdx];
      const right = sections[boundaryIdx + 1];
      const minLen = 1.5;
      const target = disableSnap ? rawSec : snapToNearestBeat(rawSec, bpm, firstBeatSec);
      const clamped = Math.max(left.startSec + minLen, Math.min(right.endSec - minLen, target));
      const rounded = Math.round(clamped * 100) / 100;
      if (rounded === left.endSec) return;
      const next = sections.map((s, i) => {
        if (i === boundaryIdx) return { ...s, endSec: rounded };
        if (i === boundaryIdx + 1) return { ...s, startSec: rounded };
        return s;
      });
      persistSections(next);
    },
    [bpm, firstBeatSec, persistSections, sections],
  );

  const updateSectionField = (secId: string, patch: Partial<BeatSection>) => {
    const next = sections.map((s) => (s.id === secId ? { ...s, ...patch } : s));
    persistSections(next);
  };

  const nudgeSectionEdge = (secId: string, edge: 'start' | 'end', targetSec: number) => {
    const idx = sections.findIndex((s) => s.id === secId);
    if (idx === -1) return;
    if (edge === 'start' && idx > 0) {
      moveBoundary(idx - 1, targetSec, true);
    } else if (edge === 'end' && idx < sections.length - 1) {
      moveBoundary(idx, targetSec, true);
    }
  };

  const deleteAndMergeSection = (secId: string) => {
    if (sections.length <= 1) return;
    const idx = sections.findIndex((s) => s.id === secId);
    if (idx === -1) return;
    const target = sections[idx];
    const next = [...sections];
    if (idx > 0) {
      next[idx - 1] = { ...next[idx - 1], endSec: target.endSec };
      next.splice(idx, 1);
    } else {
      next[1] = { ...next[1], startSec: target.startSec };
      next.splice(0, 1);
    }
    setEditingSectionId(null);
    persistSections(next);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const bIdx = findBoundaryNearX(e.clientX, rect);
    if (bIdx !== null) {
      e.preventDefault();
      didDragBoundaryRef.current = false;
      setDragBoundaryIdx(bIdx);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (didDragBoundaryRef.current) {
      didDragBoundaryRef.current = false;
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = ratio * effectiveDuration;
    const relY = e.clientY - rect.top;

    // Clicking top section band jumps straight to that section start (double click loops)
    if (relY <= 17 && sections.length > 0) {
      const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
      if (secHit) {
        seekTo(secHit.startSec, false);
        return;
      }
    }
    seekTo(sec, false);
  };

  const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0 || sections.length === 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = ratio * effectiveDuration;
    const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
    if (secHit) {
      e.preventDefault();
      setEditingSectionId((prev) => (prev === secHit.id ? null : secHit.id));
    }
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0 || sections.length === 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = ratio * effectiveDuration;
    const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
    if (secHit) {
      loopSection(secHit.startSec, secHit.endSec);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = ratio * effectiveDuration;
    setHoverTime(sec);

    if (dragBoundaryIdx !== null) {
      didDragBoundaryRef.current = true;
      moveBoundary(dragBoundaryIdx, sec, e.shiftKey);
      return;
    }
    setHoverBoundaryIdx(findBoundaryNearX(e.clientX, rect));
  };

  useEffect(() => {
    if (dragBoundaryIdx === null) return;
    const stopDrag = () => setDragBoundaryIdx(null);
    window.addEventListener('mouseup', stopDrag);
    return () => window.removeEventListener('mouseup', stopDrag);
  }, [dragBoundaryIdx]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('audio/')) {
      void handleLocalFile(file);
    }
  };

  const jumpBars = (deltaBars: number) => {
    const barSec = (60 / Math.max(40, bpm)) * 4;
    seekTo(currentTime + deltaBars * barSec, false);
  };

  return (
    <div
      className={`shrink-0 relative z-20 transition-colors ${
        isDraggingFile ? 'ring-2 ring-inset ring-[#e09f3e]' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      {/* Mini YouTube Player */}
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
            <iframe
              className="w-full h-full"
              src={`https://www.youtube.com/embed/${youtubeId}?rel=0`}
              title="YouTube Beat Player"
              allow="autoplay; encrypted-media"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Popover YouTube */}
      {ytInputOpen && (
        <form
          onSubmit={handleSaveYouTube}
          className="absolute bottom-full left-3 mb-2 w-72 sm:w-96 p-2.5 rounded-lg border border-[#464037] bg-[#1c1a17] shadow-2xl flex items-center gap-2"
        >
          <Link2 className="w-4 h-4 text-[#e09f3e] shrink-0" />
          <input
            type="text"
            autoFocus
            value={ytDraft}
            onChange={(e) => setYtDraft(e.target.value)}
            placeholder="Dán link YouTube beat..."
            className="flex-1 min-w-0 bg-[#141311] border border-[#332f29] rounded px-2 py-1 text-xs text-[#efe9dc] placeholder:text-[#6f685d]"
          />
          <button
            type="submit"
            className="px-2.5 py-1 rounded bg-[#e09f3e]/20 border border-[#e09f3e]/60 text-[#e09f3e] font-mono text-[10px]"
          >
            OK
          </button>
          <button type="button" onClick={() => setYtInputOpen(false)} className="p-1 text-[#8c8477] hover:text-[#efe9dc]">
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Audio element ẩn */}
      {localUrl && (
        <audio
          ref={audioRef}
          src={localUrl}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onEnded={() => {
            if (beat.loopStartSec != null && audioRef.current) {
              audioRef.current.currentTime = beat.loopStartSec;
              void audioRef.current.play();
            } else {
              setIsPlaying(false);
            }
          }}
        />
      )}

      {/* Dải Waveform + Section Segmentation Deck (hiện khi nạp beat local) */}
      {beat.kind === 'local' && localUrl && showWaveform && (
        <div className="border-t border-[#332f29] bg-[#161412]/98 px-3 pt-2 pb-1.5 space-y-1.5">
          {/* Thanh điều khiển phân tích & tua nhanh */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
            <div className="flex flex-wrap items-center gap-1.5">
              {analyzing ? (
                <span className="inline-flex items-center gap-1.5 text-[#e09f3e]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Đang nhận diện nhịp &amp; tách phần...
                </span>
              ) : (
                <>
                  <span className="px-1.5 py-0.5 rounded bg-[#23201c] border border-[#3a342c] text-[#e09f3e]">
                    {bpm} BPM
                  </span>
                  <button
                    onClick={() => handleHalfDoubleBpm(0.5)}
                    className="px-1 py-0.5 rounded border border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]"
                    title="Giảm nửa nhịp (half-time)"
                  >
                    ÷2
                  </button>
                  <button
                    onClick={() => handleHalfDoubleBpm(2)}
                    className="px-1 py-0.5 rounded border border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]"
                    title="Nhân đôi nhịp (double-time)"
                  >
                    ×2
                  </button>
                  <button
                    onClick={() => void handleReanalyze()}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#e09f3e]/50 text-[#a0988a] hover:text-[#e09f3e]"
                    title="Phân tích lại BPM & cấu trúc bài"
                  >
                    <Activity className="w-2.5 h-2.5" />
                    Phân tích
                  </button>
                  <button
                    onClick={handleAddCustomSection}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#6c9a8b]/60 text-[#a0988a] hover:text-[#81b29a]"
                    title="Cắt thêm mốc phần mới ngay tại playhead"
                  >
                    <Scissors className="w-2.5 h-2.5" />
                    +Phần
                  </button>
                  {sections.length > 0 && (
                    <button
                      onClick={() => applySectionsToBlocks(sections)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e]"
                      title="Tạo khung Block lời rap khớp đúng các phần beat đã tách (kèm mốc tua từng dòng)"
                    >
                      <LayoutList className="w-2.5 h-2.5" />
                      Tạo Block theo Beat
                    </button>
                  )}
                </>
              )}
              {analyzeError && <span className="text-[#e07a5f]">{analyzeError}</span>}
            </div>

            {/* Nhảy bar nhanh + hover time */}
            <div className="flex items-center gap-1">
              {hoverTime != null && (
                <span className="text-[#a0988a] mr-1 hidden sm:inline">
                  {formatTime(hoverTime)} · B{getBarNumberAtTime(hoverTime, bpm, firstBeatSec)}
                </span>
              )}
              <button
                onClick={() => jumpBars(-4)}
                className="px-1.5 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
                title="Lùi 4 bar (Shift+←)"
              >
                -4B
              </button>
              <button
                onClick={() => jumpBars(-1)}
                className="px-1 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
                title="Lùi 1 bar (←)"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                onClick={() => jumpBars(1)}
                className="px-1 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
                title="Tới 1 bar (→)"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
              <button
                onClick={() => jumpBars(4)}
                className="px-1.5 py-0.5 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#4a4339] text-[#a0988a] hover:text-[#efe9dc]"
                title="Tới 4 bar (Shift+→)"
              >
                +4B
              </button>
              <button
                onClick={() => setShowWaveform(false)}
                className="p-0.5 text-[#6f685d] hover:text-[#efe9dc] ml-1"
                title="Thu gọn waveform"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive Waveform Canvas */}
          <div
            ref={waveformWrapRef}
            className="relative rounded border border-[#2c2822] bg-[#12110f] overflow-hidden select-none"
          >
            <canvas
              ref={canvasRef}
              onMouseDown={handleCanvasMouseDown}
              onClick={handleCanvasClick}
              onContextMenu={handleCanvasContextMenu}
              onDoubleClick={handleCanvasDoubleClick}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => {
                setHoverTime(null);
                setHoverBoundaryIdx(null);
              }}
              className={`block w-full ${
                dragBoundaryIdx !== null || hoverBoundaryIdx !== null
                  ? 'cursor-ew-resize'
                  : 'cursor-pointer'
              }`}
            />
          </div>

          {/* Inline Section Editor (chỉnh tên, loại, kéo mốc đầu/cuối, gộp/xóa trực tiếp) */}
          {editingSectionId && (() => {
            const idx = sections.findIndex((s) => s.id === editingSectionId);
            const sec = idx >= 0 ? sections[idx] : null;
            if (!sec) return null;
            const barSec = (60 / Math.max(40, bpm)) * 4;
            return (
              <div className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded border border-[#464037] bg-[#1d1a16] font-mono text-[10px]">
                <input
                  type="text"
                  value={sec.label}
                  onChange={(e) => updateSectionField(sec.id, { label: e.target.value })}
                  className="bg-[#141311] border border-[#332f29] rounded px-2 py-0.5 text-[11px] text-[#efe9dc] w-28"
                  aria-label="Tên phần"
                />
                <select
                  value={sec.type}
                  onChange={(e) => updateSectionField(sec.id, { type: e.target.value as BlockType })}
                  className="bg-[#141311] border border-[#332f29] rounded px-1.5 py-0.5 text-[10px] text-[#e09f3e]"
                  aria-label="Loại phần"
                >
                  {ALL_SECTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {BLOCK_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  <span className="text-[#6f685d]">ĐẦU</span>
                  <button
                    onClick={() => nudgeSectionEdge(sec.id, 'start', sec.startSec - barSec)}
                    disabled={idx === 0}
                    className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
                  >
                    -1B
                  </button>
                  <span className="text-[#efe9dc]">{formatTime(sec.startSec)}</span>
                  <button
                    onClick={() => nudgeSectionEdge(sec.id, 'start', sec.startSec + barSec)}
                    disabled={idx === 0}
                    className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
                  >
                    +1B
                  </button>
                  <button
                    onClick={() => nudgeSectionEdge(sec.id, 'start', currentTime)}
                    disabled={idx === 0}
                    className="px-1.5 py-0.5 rounded border border-[#6c9a8b]/50 text-[#8fc2b1] hover:bg-[#6c9a8b]/15 disabled:opacity-30"
                    title="Đặt mốc đầu phần tại vị trí playhead"
                  >
                    Tại đây
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[#6f685d]">CUỐI</span>
                  <button
                    onClick={() => nudgeSectionEdge(sec.id, 'end', sec.endSec - barSec)}
                    disabled={idx === sections.length - 1}
                    className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
                  >
                    -1B
                  </button>
                  <span className="text-[#efe9dc]">{formatTime(sec.endSec)}</span>
                  <button
                    onClick={() => nudgeSectionEdge(sec.id, 'end', sec.endSec + barSec)}
                    disabled={idx === sections.length - 1}
                    className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-30"
                  >
                    +1B
                  </button>
                </div>

                <div className="flex items-center gap-1 ml-auto">
                  {sections.length > 1 && (
                    <button
                      onClick={() => deleteAndMergeSection(sec.id)}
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
            );
          })()}

          {/* Section pills row: 1 click nhảy, icon bút sửa trực tiếp, icon loop lặp riêng */}
          {sections.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {sections.map((sec) => {
                const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
                const isActive = activeSection?.id === sec.id;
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
                      onClick={() => seekTo(sec.startSec, false)}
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
                      onClick={() => loopSection(sec.startSec, sec.endSec)}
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
        </div>
      )}

      {/* Thanh Transport chính */}
      <footer className="h-14 border-t border-[#332f29] bg-[#181613] px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={handleTogglePlay}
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
              {[1, 2, 3, 4].map((dot) => (
                <span
                  key={dot}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    metronomeOn && beatNumber === dot
                      ? dot === 1
                        ? 'bg-[#e09f3e]'
                        : 'bg-[#81b29a]'
                      : 'bg-[#332f29]'
                  }`}
                />
              ))}
              {beat.kind === 'local' && (
                <span className="font-mono text-[10px] text-[#a0988a] ml-1">
                  B{currentBar} · {formatTime(currentTime)}/{formatTime(effectiveDuration)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Giữa */}
        <div className="flex-1 max-w-md flex items-center justify-center gap-2 min-w-0">
          {beat.kind === 'local' && localUrl ? (
            <div className="flex items-center gap-1.5 font-mono text-[10px]">
              {!showWaveform && (
                <button
                  onClick={() => setShowWaveform(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e]"
                >
                  <ChevronUp className="w-3 h-3" />
                  Waveform
                </button>
              )}
              <button
                onClick={() => stampCurrentTimeToActiveLine()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1]"
                title="Gắn mốc thời gian hiện tại vào đầu câu đang viết (phím M)"
              >
                <MapPin className="w-3 h-3" />
                <span className="hidden md:inline">Gắn mốc (M)</span>
              </button>
              <button
                onClick={() => setPreRollEnabled(!preRollEnabled)}
                className={`hidden md:inline-flex items-center px-1.5 py-1 rounded border transition-colors ${
                  preRollEnabled
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Tua lùi nửa bar trước khi vào câu khi bấm mốc giờ"
              >
                -½B
              </button>
              <button
                onClick={() => setLoopPoint('A')}
                className={`px-1.5 py-1 rounded border ${
                  beat.loopStartSec != null
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Đặt điểm lặp A"
              >
                A{beat.loopStartSec != null ? `:${Math.floor(beat.loopStartSec)}s` : ''}
              </button>
              <button
                onClick={() => setLoopPoint('B')}
                className={`px-1.5 py-1 rounded border ${
                  beat.loopEndSec != null
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Đặt điểm lặp B"
              >
                B{beat.loopEndSec != null ? `:${Math.floor(beat.loopEndSec)}s` : ''}
              </button>
              {(beat.loopStartSec != null || beat.loopEndSec != null) && (
                <button onClick={clearLoop} className="p-1 text-[#8c8477] hover:text-[#d1603d]" title="Xóa loop">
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

        {/* Phải */}
        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleLocalFile(f);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            onClick={() => setBeatPickerOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e] font-mono text-[10px]"
            title="Chọn / đổi beat từ Kho Beat"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Đổi Beat</span>
          </button>

          {beat.kind === 'local' && beat.beatItemId && (
            <button
              onClick={() => setEditingBeatId(beat.beatItemId!)}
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
            onClick={handleToggleMetronome}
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
            onClick={() => setActiveRightTab('memos')}
            className="inline-flex items-center gap-1 px-2 h-8 rounded border border-[#d1603d]/50 bg-[#d1603d]/15 hover:bg-[#d1603d]/25 text-[#f2a089] font-mono text-[10px]"
            title="Mở bảng ghi âm nháp"
          >
            <Mic className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">REC</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
