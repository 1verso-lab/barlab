import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Disc3,
  FolderOpen,
  Gauge,
  Grid3x3,
  LayoutList,
  Link2,
  Loader2,
  MapPin,
  Mic,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Scissors,
  Square,
  Target,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { extractYouTubeId, formatTime, MetronomeEngine } from '../../lib/audioEngine';
import {
  analyzeAudioBlob,
  computeHiResPeaksFromBlob,
  getBarNumberAtTime,
  snapToNearestBeat,
} from '../../lib/beatAnalyzer';
import { loadBlob, saveBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';
import { CustomSelect } from '../ui/CustomSelect';
import { BLOCK_TYPE_LABELS, type BeatConfig, type BeatSection, type BlockType, type LyricBlock } from '../../types';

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

export interface BeatDockOverride {
  song: {
    id: string;
    bpm: number;
    beat: BeatConfig;
    blocks: LyricBlock[];
  };
  activeLine: { blockId: string; lineId: string } | null;
  onUpdateSongMeta: (patch: { bpm?: number; beat?: BeatConfig }) => void;
  onApplySectionsToBlocks: (sections: BeatSection[]) => void;
  onStampCurrentTime: () => void;
  onStampAndAdvance: () => void;
  onFocusLine: (blockId: string, lineId: string) => void;
  onLoopSection: (startSec: number, endSec: number) => void;
  onOpenBeatPicker?: () => void;
}

interface BeatDockProps {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  onTapTempo: () => void;
  togglePlaySignal: number;
  jumpBarSignal: { deltaBars: number; nonce: number } | null;
  jumpSectionSignal: { dir: -1 | 1; nonce: number } | null;
  loopCurrentSectionSignal: number;
  openFileSignal: number;
  override?: BeatDockOverride;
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
  override,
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
  } = useBarLabStore();
  const song = override?.song ?? songs.find((s) => s.id === activeSongId) ?? songs[0];
  const activeLine = override ? override.activeLine : storeActiveLine;
  const updateSongMeta = useCallback(
    (id: string, patch: { bpm?: number; beat?: BeatConfig }) => {
      if (override) {
        override.onUpdateSongMeta(patch);
      } else {
        storeUpdateSongMeta(id, patch);
      }
    },
    [override, storeUpdateSongMeta],
  );
  const stampCurrentTimeToActiveLine = override?.onStampCurrentTime ?? storeStampCurrentTime;
  const stampAndAdvanceLine = override?.onStampAndAdvance ?? storeStampAndAdvance;
  const requestFocusLine = override?.onFocusLine ?? storeRequestFocusLine;
  const applySectionsToBlocks = override?.onApplySectionsToBlocks ?? storeApplySectionsToBlocks;
  const loopSection = override?.onLoopSection ?? storeLoopSection;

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
  const [hoverX, setHoverX] = useState<number>(0);
  const [hoveredCue, setHoveredCue] = useState<{
    sec: number;
    text: string;
    blockLabel: string;
    lineNum: number;
    blockId: string;
    lineId: string;
  } | null>(null);
  const [showWaveform, setShowWaveform] = useState(true);
  const [showBeatGrid, setShowBeatGrid] = useState(true);
  const [hiResPeaks, setHiResPeaks] = useState<number[]>([]);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [autoLoopBars, setAutoLoopBars] = useState<0 | 4 | 8>(0);
  const [zoomWindow, setZoomWindow] = useState<{ start: number; end: number; label?: string } | null>(null);
  const [followPlayhead, setFollowPlayhead] = useState(true);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [dragBoundaryIdx, setDragBoundaryIdx] = useState<number | null>(null);
  const [hoverBoundaryIdx, setHoverBoundaryIdx] = useState<number | null>(null);
  const didDragBoundaryRef = useRef(false);
  const panStateRef = useRef<{ startX: number; origStart: number; span: number; moved: boolean } | null>(null);
  const scrollbarDragRef = useRef<{ startX: number; origStart: number; span: number; trackWidth: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const beat = song?.beat ?? { kind: 'metronome' as const };
  const bpm = song?.bpm ?? 92;
  const beatsPerBar: 3 | 4 = beat.beatsPerBar === 3 ? 3 : 4;
  const firstBeatSec = beat.firstBeatSec ?? 0;
  const [bpmDraft, setBpmDraft] = useState(String(bpm));
  useEffect(() => {
    setBpmDraft(String(bpm));
  }, [bpm]);
  const sections = beat.sections ?? [];
  const peaks = hiResPeaks.length > 0 ? hiResPeaks : (beat.waveformPeaks ?? []);
  const effectiveDuration = duration || beat.durationSec || 0;
  const youtubeId = beat.kind === 'youtube' && beat.youtubeUrl ? extractYouTubeId(beat.youtubeUrl) : null;

  const viewStart = zoomWindow ? Math.max(0, zoomWindow.start) : 0;
  const viewEnd = zoomWindow && effectiveDuration > 0 ? Math.min(effectiveDuration, zoomWindow.end) : effectiveDuration;
  const viewSpan = Math.max(0.5, viewEnd - viewStart);
  const isZoomed = Boolean(zoomWindow && effectiveDuration > 0 && viewSpan < effectiveDuration - 0.5);

  const lineCues = useMemo(() => {
    if (!song) return [];
    const list: Array<{
      sec: number;
      text: string;
      hasText: boolean;
      blockId: string;
      lineId: string;
      blockLabel: string;
      lineNum: number;
      isActive: boolean;
    }> = [];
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

  const currentBar = useMemo(() => {
    const safeBpm = Math.max(40, bpm || 92);
    const barSec = (60 / safeBpm) * beatsPerBar;
    return Math.max(1, Math.floor(Math.max(0, currentTime - firstBeatSec) / barSec) + 1);
  }, [currentTime, bpm, firstBeatSec, beatsPerBar]);

  // Bộ đếm phách trực quan 1..beatsPerBar đồng bộ 60fps trực tiếp theo (currentTime - firstBeatSec) & BPM
  const liveBeatInfo = useMemo(() => {
    const safeBpm = Math.max(40, bpm || 92);
    const beatSec = 60 / safeBpm;
    const rel = currentTime - firstBeatSec;
    if (rel < -0.02) {
      return { beatInBar: 0, phase: 0, isImpact: false };
    }
    const exactBeat = Math.max(0, rel / beatSec);
    const beatIdx = Math.floor(exactBeat);
    const beatInBar = (beatIdx % beatsPerBar) + 1;
    const phase = exactBeat - beatIdx;
    return { beatInBar, phase, isImpact: isPlaying && phase < 0.28 };
  }, [currentTime, firstBeatSec, bpm, beatsPerBar, isPlaying]);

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
    if (song?.bpm) metronomeRef.current?.setBpm(Math.round(song.bpm * playbackRate));
  }, [song?.bpm, playbackRate]);

  // Đồng bộ tốc độ phát (giữ nguyên tông pitch)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
    const a = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    if ('preservesPitch' in a) a.preservesPitch = true;
    if ('webkitPreservesPitch' in a) a.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in a) a.mozPreservesPitch = true;
  }, [playbackRate, localUrl]);

  // Reset zoom & 4B loop khi đổi beat
  useEffect(() => {
    setZoomWindow(null);
    setFollowPlayhead(true);
  }, [beat.localBlobKey]);

  // 60fps Playhead + Sample-tight A-B Loop + Auto-Follow Zoom Engine!
  const loopBoundsRef = useRef<{ start: number | null; end: number | null }>({ start: null, end: null });
  loopBoundsRef.current = {
    start: beat.loopStartSec ?? null,
    end: beat.loopEndSec ?? null,
  };
  const zoomMetaRef = useRef({ isZoomed: false, viewStart: 0, viewEnd: 0, viewSpan: 1, effectiveDuration: 0, follow: true });
  zoomMetaRef.current = {
    isZoomed,
    viewStart,
    viewEnd,
    viewSpan,
    effectiveDuration,
    follow: followPlayhead,
  };

  const clickSyncRef = useRef({ on: false, bpm: 92, firstBeatSec: 0, beatsPerBar: 4 as 3 | 4, lastBeatIdx: -999 });
  clickSyncRef.current.on = metronomeOn;
  clickSyncRef.current.bpm = bpm;
  clickSyncRef.current.firstBeatSec = firstBeatSec;
  clickSyncRef.current.beatsPerBar = beatsPerBar;

  useEffect(() => {
    if (!isPlaying || beat.kind !== 'local' || !localUrl) {
      clickSyncRef.current.lastBeatIdx = -999;
      return;
    }
    let rafId = 0;
    let lastStorePush = 0;

    const tick = (now: number) => {
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        let t = audio.currentTime;
        const { start: ls, end: le } = loopBoundsRef.current;
        if (ls != null && le != null && le > ls + 0.15 && t >= le - 0.02) {
          audio.currentTime = ls;
          t = ls;
          clickSyncRef.current.lastBeatIdx = -999;
        }

        // Đồng bộ tiếng CLICK trực tiếp theo đúng lưới phách của audio đang phát (0 lệch nhịp!)
        const cs = clickSyncRef.current;
        if (cs.on) {
          const bSec = 60 / Math.max(40, cs.bpm);
          const rel = t - cs.firstBeatSec;
          if (rel >= -0.01) {
            const bIdx = Math.floor(Math.max(0, rel) / bSec);
            if (bIdx !== cs.lastBeatIdx) {
              cs.lastBeatIdx = bIdx;
              metronomeRef.current?.triggerClick(bIdx % cs.beatsPerBar === 0);
            }
          }
        }

        setCurrentTime(t);
        if (now - lastStorePush >= 50) {
          setCurrentPlaybackSec(t);
          lastStorePush = now;
        }

        // Auto-follow zoom: tự trượt khung zoom theo phần đang phát!
        const zm = zoomMetaRef.current;
        if (zm.isZoomed && zm.follow && !panStateRef.current && !scrollbarDragRef.current && zm.effectiveDuration > 0) {
          if (t < zm.viewStart || t > zm.viewStart + zm.viewSpan * 0.86) {
            const nextStart = Math.max(0, Math.min(zm.effectiveDuration - zm.viewSpan, t - zm.viewSpan * 0.16));
            setZoomWindow((prev) =>
              prev ? { start: nextStart, end: nextStart + zm.viewSpan } : prev,
            );
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, beat.kind, localUrl, setCurrentPlaybackSec]);

  // Tính & áp dụng vòng lặp 4B / 8B quanh câu đang chọn (hoặc ngay tại bar đang phát nếu câu chưa gắn mốc)
  const applyAutoBarLoop = useCallback(
    (bars: 4 | 8, seekNow: boolean) => {
      if (!song || beat.kind !== 'local') return;
      const barSec = (60 / Math.max(40, bpm)) * 4;
      let anchor: number | null = null;
      if (activeLine) {
        const block = song.blocks.find((b) => b.id === activeLine.blockId);
        const line = block?.lines.find((l) => l.id === activeLine.lineId);
        anchor = line?.cueSec ?? block?.startSec ?? null;
      }
      if (anchor == null) {
        const barIdx = Math.max(0, Math.floor((currentTime - firstBeatSec) / barSec));
        anchor = Math.max(0, firstBeatSec + barIdx * barSec);
      }
      const startSec = Math.max(0, Math.round(anchor * 100) / 100);
      const maxEnd = effectiveDuration > 0 ? effectiveDuration : startSec + barSec * bars;
      const endSec = Math.min(maxEnd, Math.round((startSec + barSec * bars) * 100) / 100);
      if (endSec <= startSec + 0.4) return;

      updateSongMeta(song.id, {
        beat: { ...beat, loopStartSec: startSec, loopEndSec: endSec },
      });
      if (seekNow && audioRef.current) {
        const cur = audioRef.current.currentTime;
        if (cur < startSec || cur >= endSec - 0.1) {
          audioRef.current.currentTime = startSec;
          setCurrentTime(startSec);
          setCurrentPlaybackSec(startSec);
        }
        if (audioRef.current.paused) {
          void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
        }
      }
    },
    [activeLine, beat, bpm, currentTime, effectiveDuration, firstBeatSec, setCurrentPlaybackSec, setIsPlaying, song, updateSongMeta],
  );

  // Khi đang bật Auto-Loop 4B/8B và người dùng chuyển sang câu khác -> tự trượt loop theo câu mới
  useEffect(() => {
    if (autoLoopBars === 0) return;
    applyAutoBarLoop(autoLoopBars, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoopBars, activeLine?.blockId, activeLine?.lineId]);

  // Open file picker signal from empty draft card
  const firstOpenFile = useRef(true);
  useEffect(() => {
    if (firstOpenFile.current) {
      firstOpenFile.current = false;
      return;
    }
    fileInputRef.current?.click();
  }, [openFileSignal]);

  // Load local beat blob from IndexedDB (fallback to R2 /api/beats/:key for Collab teammates)
  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    if (beat.kind === 'local' && beat.localBlobKey) {
      const key = beat.localBlobKey;
      loadBlob(key)
        .then(async (blob) => {
          if (!active) return;
          let resolved = blob;
          if (!resolved) {
            try {
              const res = await fetch(`/api/beats/${encodeURIComponent(key)}`, { credentials: 'same-origin' });
              if (res.ok) {
                resolved = await res.blob();
                await saveBlob(key, resolved).catch(() => undefined);
              }
            } catch {
              resolved = undefined;
            }
          }
          if (!active || !resolved) return;
          createdUrl = URL.createObjectURL(resolved);
          setLocalUrl(createdUrl);
          // Giải mã 2400 đỉnh sóng siêu nét trong RAM để zoom vào thấy rõ từng mũi trống sắc nét
          void computeHiResPeaksFromBlob(resolved, 2400)
            .then((hi) => {
              if (active && hi.length > 0) setHiResPeaks(hi);
            })
            .catch(() => undefined);
        })
        .catch(() => undefined);
    } else {
      setLocalUrl(null);
      setHiResPeaks([]);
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
        // Khi phát beat local, tiếng CLICK được đồng bộ trực tiếp trong vòng lặp 60fps theo lưới phách
        metronomeRef.current?.stop();
        void audioRef.current.play();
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
      if (beat.kind === 'local' && localUrl) {
        // Chỉ bật cờ sync click theo audioRef.currentTime (không chạy timer lệch riêng)
        clickSyncRef.current.lastBeatIdx = -999;
        setMetronomeOn(true);
      } else {
        metronomeRef.current?.start(song.bpm);
        setMetronomeOn(true);
        setIsPlaying(true);
      }
    }
  };

  const runAnalysis = async (blob: Blob, overrideLabel?: string, overrideKey?: string, beatItemId?: string) => {
    if (!song) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const hintTitle = overrideLabel ?? song.beat.label;
      const res = await analyzeAudioBlob(blob, hintTitle);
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

  const handleReanalyze = async () => {
    if (!beat.localBlobKey) return;
    const blob = await loadBlob(beat.localBlobKey);
    if (!blob) return;
    await runAnalysis(blob, undefined, undefined, beat.beatItemId);
  };

  // Đặt lại Phách 1 (Downbeat B1) ngay tại vị trí playhead hiện tại để toàn bộ lưới nhịp khớp khít 100%
  const handleSetDownbeatHere = () => {
    if (!song || effectiveDuration <= 0) return;
    const barSec = (60 / Math.max(40, bpm)) * beatsPerBar;
    const phase = Math.round((currentTime % barSec) * 1000) / 1000;
    updateSongMeta(song.id, { beat: { ...beat, firstBeatSec: phase } });
    if (beat.beatItemId) {
      updateBeatItem(beat.beatItemId, { firstBeatSec: phase });
    }
  };

  const handleCommitBpm = (raw: string) => {
    if (!song) return;
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed) || parsed < 40) {
      setBpmDraft(String(bpm));
      return;
    }
    const clamped = Math.max(40, Math.min(220, parsed));
    setBpmDraft(String(clamped));
    updateSongMeta(song.id, { bpm: clamped });
    if (beat.beatItemId) {
      updateBeatItem(beat.beatItemId, { bpm: clamped });
    }
  };

  const handleToggleTimeSig = () => {
    if (!song) return;
    const next: 3 | 4 = beatsPerBar === 4 ? 3 : 4;
    updateSongMeta(song.id, { beat: { ...beat, beatsPerBar: next } });
    if (beat.beatItemId) {
      updateBeatItem(beat.beatItemId, { beatsPerBar: next });
    }
  };

  const handleToggleZoomSection = () => {
    if (isZoomed) {
      setZoomWindow(null);
      return;
    }
    const targetSec = activeSection ?? sections[0];
    if (targetSec && targetSec.endSec > targetSec.startSec + 1) {
      setZoomWindow({ start: targetSec.startSec, end: targetSec.endSec, label: targetSec.label });
    } else if (effectiveDuration > 16) {
      const span = Math.min(24, effectiveDuration * 0.35);
      const start = Math.max(0, Math.min(effectiveDuration - span, currentTime - span * 0.25));
      setZoomWindow({ start, end: start + span });
    }
  };

  const handleCycleSpeed = () => {
    const speeds = [0.75, 0.85, 1, 1.1];
    const idx = speeds.findIndex((s) => Math.abs(s - playbackRate) < 0.02);
    setPlaybackRate(speeds[(idx + 1) % speeds.length]);
  };

  const handleCyclePreRoll = () => {
    const next: 0 | 1 | 2 = preRollBars === 0 ? 1 : preRollBars === 1 ? 2 : 0;
    setPreRollBars(next);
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

    const xOf = (sec: number) => ((sec - viewStart) / viewSpan) * width;
    const bandHeight = 16;
    const waveTop = bandHeight + 3;
    const waveBottom = height - 9;
    const waveMid = (waveTop + waveBottom) / 2;
    const waveMaxHalf = (waveBottom - waveTop) / 2;

    // 1. Section colored bands along top
    sections.forEach((sec, idx) => {
      if (sec.endSec < viewStart || sec.startSec > viewEnd) return;
      const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
      const sx = Math.max(0, xOf(sec.startSec));
      const ex = Math.min(width, xOf(sec.endSec));
      const sw = Math.max(2, ex - sx - 1);
      ctx.fillStyle = editingSectionId === sec.id ? col.stroke : col.fill;
      ctx.globalAlpha = editingSectionId === sec.id ? 0.35 : 1;
      ctx.fillRect(sx, 0, sw, bandHeight);
      ctx.globalAlpha = 1;
      ctx.fillStyle = col.stroke;
      ctx.fillRect(sx, bandHeight - 1.5, sw, 1.5);

      if (sw > 36) {
        ctx.font = '500 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = col.text;
        ctx.fillText(sec.label.toUpperCase(), sx + 5, 11, sw - 8);
      }

      // Interior draggable boundary handle
      if (idx < sections.length - 1 && sec.endSec > viewStart && sec.endSec < viewEnd) {
        const bx = Math.round(xOf(sec.endSec));
        const isActiveHandle = dragBoundaryIdx === idx || hoverBoundaryIdx === idx;
        ctx.fillStyle = isActiveHandle ? '#efe9dc' : 'rgba(239, 233, 220, 0.25)';
        ctx.fillRect(bx - (isActiveHandle ? 1.5 : 0.5), 0, isActiveHandle ? 3 : 1, isActiveHandle ? height : bandHeight + 6);
      }
    });

    // 2. Lưới Phách chuẩn (4/4 hoặc 3/4): Downbeat B1 vàng, Phách 2 & 4 (hoặc phách 2/3) xanh dương
    if (showBeatGrid) {
      const barSec = (60 / Math.max(40, bpm)) * beatsPerBar;
      const beatSec = barSec / beatsPerBar;
      const barStep = viewSpan <= 45 ? 1 : viewSpan <= 110 ? 2 : 4;
      const showSubBeats = viewSpan <= 42;
      let barIdx = 1;
      for (let t = firstBeatSec; t < effectiveDuration; t += barSec) {
        if (t >= viewStart - barSec && t <= viewEnd + barSec) {
          if ((barIdx - 1) % barStep === 0 && t >= viewStart && t <= viewEnd) {
            const bx = Math.round(xOf(t)) + 0.5;
            ctx.strokeStyle = showSubBeats ? 'rgba(224, 159, 62, 0.34)' : 'rgba(239, 233, 220, 0.11)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx, waveTop);
            ctx.lineTo(bx, waveBottom);
            ctx.stroke();
            if (width >= 420) {
              ctx.font = '500 8px "IBM Plex Mono", monospace';
              ctx.fillStyle = showSubBeats ? 'rgba(240, 190, 113, 0.78)' : 'rgba(160, 152, 138, 0.52)';
              ctx.fillText(`B${barIdx}`, bx + 2, waveBottom - 2);
            }
          }
          if (showSubBeats) {
            for (let b = 1; b < beatsPerBar; b++) {
              const bt = t + b * beatSec;
              if (bt >= viewStart && bt <= viewEnd) {
                const bx = Math.round(xOf(bt)) + 0.5;
                const isBackbeat = beatsPerBar === 4 ? b === 1 || b === 3 : b === 1 || b === 2;
                ctx.strokeStyle = isBackbeat ? 'rgba(132, 169, 201, 0.28)' : 'rgba(239, 233, 220, 0.08)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(bx, waveTop);
                ctx.lineTo(bx, waveBottom);
                ctx.stroke();
                if (isBackbeat && viewSpan <= 24) {
                  ctx.fillStyle = 'rgba(132, 169, 201, 0.75)';
                  ctx.fillRect(bx - 1, waveTop, 2, 4);
                }
              }
            }
          }
        }
        barIdx++;
      }
    }

    // 3. A-B loop region glow
    if (beat.loopStartSec != null && beat.loopEndSec != null && beat.loopEndSec > beat.loopStartSec) {
      const lx = Math.max(0, xOf(beat.loopStartSec));
      const rx = Math.min(width, xOf(beat.loopEndSec));
      if (rx > lx) {
        ctx.fillStyle = 'rgba(224, 159, 62, 0.14)';
        ctx.fillRect(lx, bandHeight, rx - lx, height - bandHeight);
        ctx.fillStyle = '#e09f3e';
        ctx.fillRect(lx, bandHeight, 2, height - bandHeight);
        ctx.fillRect(rx - 2, bandHeight, 2, height - bandHeight);
      }
    }

    // 4. Hi-Res Waveform bars (sắc nét từng mũi sóng ngay cả khi zoom 12x!)
    const drawPeaks = peaks.length > 0 ? peaks : Array.from({ length: 180 }, () => 0.28);
    const startIdx = Math.max(0, Math.floor((viewStart / effectiveDuration) * drawPeaks.length));
    const endIdx = Math.min(drawPeaks.length, Math.ceil((viewEnd / effectiveDuration) * drawPeaks.length));
    const visibleCount = Math.max(1, endIdx - startIdx);
    const progressX = xOf(currentTime);

    // Gộp theo từng pixel ngang (max-peak pooling) khi mật độ đỉnh > số pixel -> siêu nét & 0 răng cưa
    const stepPx = visibleCount > width * 0.75 ? 2 : Math.max(1.5, width / visibleCount);
    const cols = Math.min(visibleCount, Math.ceil(width / stepPx));
    const barW = Math.max(1.2, width / cols - (cols > 220 ? 0.6 : 1));
    for (let c = 0; c < cols; c++) {
      const pStart = startIdx + Math.floor((c / cols) * visibleCount);
      const pEnd = Math.max(pStart + 1, startIdx + Math.floor(((c + 1) / cols) * visibleCount));
      let peakVal = 0;
      for (let k = pStart; k < pEnd && k < drawPeaks.length; k++) {
        if (drawPeaks[k] > peakVal) peakVal = drawPeaks[k];
      }
      const x = (c / cols) * width;
      const half = Math.max(1.5, peakVal * waveMaxHalf);
      ctx.fillStyle = x <= progressX ? '#e09f3e' : 'rgba(239, 233, 220, 0.28)';
      ctx.fillRect(x, waveMid - half, barW, half * 2);
    }

    // 5. Smart Line Cue Pins along bottom:
    // - Dòng trống: ẩn khi zoom out, chỉ chấm mờ tí xíu khi zoom in (hết rối mắt!)
    // - Dòng đã viết lời: chấm thoi xanh sáng #81b29a
    // - Dòng đang đặt con trỏ: chấm thoi vàng rực #f0be71
    for (const cue of lineCues) {
      if (cue.sec < viewStart || cue.sec > viewEnd) continue;
      const cx = xOf(cue.sec);
      if (cue.isActive) {
        ctx.fillStyle = 'rgba(240, 190, 113, 0.25)';
        ctx.beginPath();
        ctx.arc(cx, height - 4.5, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0be71';
        ctx.beginPath();
        ctx.moveTo(cx, height - 9);
        ctx.lineTo(cx + 4.5, height - 4.5);
        ctx.lineTo(cx, height);
        ctx.lineTo(cx - 4.5, height - 4.5);
        ctx.closePath();
        ctx.fill();
      } else if (cue.hasText) {
        ctx.fillStyle = '#81b29a';
        ctx.beginPath();
        ctx.moveTo(cx, height - 8);
        ctx.lineTo(cx + 3.5, height - 4.5);
        ctx.lineTo(cx, height - 1);
        ctx.lineTo(cx - 3.5, height - 4.5);
        ctx.closePath();
        ctx.fill();
      } else if (isZoomed) {
        ctx.fillStyle = 'rgba(129, 178, 154, 0.28)';
        ctx.fillRect(cx - 1, height - 5.5, 2, 2.5);
      }
    }

    // 6. Hover cursor
    if (hoverTime != null && hoverTime >= viewStart && hoverTime <= viewEnd) {
      const hx = xOf(hoverTime);
      ctx.fillStyle = 'rgba(239, 233, 220, 0.35)';
      ctx.fillRect(hx, bandHeight, 1, height - bandHeight);
    }

    // 7. Playhead
    if (currentTime >= viewStart && currentTime <= viewEnd) {
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(progressX - 1, 0, 2, height);
    }
  }, [beat.kind, beat.loopEndSec, beat.loopStartSec, bpm, currentTime, dragBoundaryIdx, editingSectionId, effectiveDuration, firstBeatSec, hoverBoundaryIdx, hoverTime, isZoomed, lineCues, peaks, sections, showBeatGrid, showWaveform, viewEnd, viewSpan, viewStart]);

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
      const endSec = sections[i].endSec;
      if (endSec < viewStart || endSec > viewEnd) continue;
      const bx = ((endSec - viewStart) / viewSpan) * rect.width;
      if (Math.abs(x - bx) <= 7) return i;
    }
    return null;
  };

  const findCueNearPoint = (clientX: number, clientY: number, rect: DOMRect) => {
    const relY = clientY - rect.top;
    if (relY < rect.height - 18) return null;
    const x = clientX - rect.left;
    let best: (typeof lineCues)[number] | null = null;
    let bestDist = 10;
    for (const cue of lineCues) {
      if (!cue.hasText && !cue.isActive && !isZoomed) continue;
      if (cue.sec < viewStart || cue.sec > viewEnd) continue;
      const cx = ((cue.sec - viewStart) / viewSpan) * rect.width;
      const dist = Math.abs(x - cx);
      if (dist <= bestDist) {
        bestDist = dist;
        best = cue;
      }
    }
    return best;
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
      return;
    }
    // Khi đang zoom: giữ chuột kéo ngang để trượt sóng âm trái/phải!
    if (isZoomed && rect.width > 0) {
      panStateRef.current = {
        startX: e.clientX,
        origStart: viewStart,
        span: viewSpan,
        moved: false,
      };
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (didDragBoundaryRef.current) {
      didDragBoundaryRef.current = false;
      return;
    }
    if (panStateRef.current?.moved) {
      panStateRef.current = null;
      return;
    }
    panStateRef.current = null;

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = viewStart + ratio * viewSpan;
    const relY = e.clientY - rect.top;

    // Bấm trúng chấm cue của 1 câu -> nhảy beat tới câu đó VÀ focus thẳng vào dòng đó!
    const cueHit = findCueNearPoint(e.clientX, e.clientY, rect);
    if (cueHit) {
      seekTo(cueHit.sec, false);
      requestFocusLine(cueHit.blockId, cueHit.lineId);
      return;
    }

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
    const sec = viewStart + ratio * viewSpan;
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
    const sec = viewStart + ratio * viewSpan;
    const secHit = sections.find((s) => sec >= s.startSec && sec <= s.endSec);
    if (secHit) {
      loopSection(secHit.startSec, secHit.endSec);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || effectiveDuration <= 0) return;
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const ratio = relX / rect.width;
    const sec = viewStart + ratio * viewSpan;
    setHoverTime(sec);
    setHoverX(relX);

    if (dragBoundaryIdx !== null) {
      didDragBoundaryRef.current = true;
      moveBoundary(dragBoundaryIdx, sec, e.shiftKey);
      return;
    }
    if (panStateRef.current && rect.width > 0) {
      const dx = e.clientX - panStateRef.current.startX;
      if (Math.abs(dx) > 4) {
        panStateRef.current.moved = true;
        setIsPanning(true);
        setFollowPlayhead(false);
        const deltaSec = (-dx / rect.width) * panStateRef.current.span;
        const nextStart = Math.max(
          0,
          Math.min(effectiveDuration - panStateRef.current.span, panStateRef.current.origStart + deltaSec),
        );
        setZoomWindow({ start: nextStart, end: nextStart + panStateRef.current.span });
        return;
      }
    }
    setHoverBoundaryIdx(findBoundaryNearX(e.clientX, rect));
    const cueHit = findCueNearPoint(e.clientX, e.clientY, rect);
    setHoveredCue(
      cueHit
        ? {
            sec: cueHit.sec,
            text: cueHit.text,
            blockLabel: cueHit.blockLabel,
            lineNum: cueHit.lineNum,
            blockId: cueHit.blockId,
            lineId: cueHit.lineId,
          }
        : null,
    );
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (effectiveDuration <= 6) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    e.preventDefault();

    // Cuộn ngang (trackpad hoặc giữ Shift + cuộn chuột) -> trượt sóng âm trái/phải khi đang zoom!
    if (isZoomed && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const shiftSec = (delta / 360) * viewSpan;
      const nextStart = Math.max(0, Math.min(effectiveDuration - viewSpan, viewStart + shiftSec));
      setFollowPlayhead(false);
      setZoomWindow({ start: nextStart, end: nextStart + viewSpan });
      return;
    }

    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const anchorSec = viewStart + ratio * viewSpan;
    const factor = e.deltaY < 0 ? 0.72 : 1.38;
    const nextSpan = Math.max(4, Math.min(effectiveDuration, viewSpan * factor));
    if (nextSpan >= effectiveDuration - 0.5) {
      setZoomWindow(null);
      setFollowPlayhead(true);
      return;
    }
    let nextStart = anchorSec - ratio * nextSpan;
    nextStart = Math.max(0, Math.min(effectiveDuration - nextSpan, nextStart));
    setZoomWindow({ start: nextStart, end: nextStart + nextSpan });
  };

  useEffect(() => {
    const onWindowMouseMove = (e: MouseEvent) => {
      const sb = scrollbarDragRef.current;
      if (!sb || effectiveDuration <= 0) return;
      const dx = e.clientX - sb.startX;
      const deltaSec = (dx / sb.trackWidth) * effectiveDuration;
      const nextStart = Math.max(0, Math.min(effectiveDuration - sb.span, sb.origStart + deltaSec));
      setFollowPlayhead(false);
      setZoomWindow({ start: nextStart, end: nextStart + sb.span });
    };
    const onWindowMouseUp = () => {
      setDragBoundaryIdx(null);
      setIsPanning(false);
      scrollbarDragRef.current = null;
      if (panStateRef.current && !panStateRef.current.moved) {
        panStateRef.current = null;
      }
    };
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, [effectiveDuration]);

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
                  <div
                    className="inline-flex items-center rounded bg-[#23201c] border border-[#3a342c] focus-within:border-[#e09f3e]/70 px-1.5 py-0.5"
                    title="Bấm để sửa trực tiếp BPM chuẩn của beat (Enter để áp dụng)"
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      value={bpmDraft}
                      onChange={(e) => setBpmDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                      onBlur={() => handleCommitBpm(bpmDraft)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleCommitBpm(bpmDraft);
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-7 bg-transparent text-center text-[10px] font-mono text-[#e09f3e] focus:outline-none"
                      aria-label="Chỉnh BPM"
                    />
                    <span className="text-[9px] text-[#8c8477]">BPM</span>
                  </div>
                  <button
                    onClick={handleToggleTimeSig}
                    className="px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#84a9c9]/60 text-[#a9cbe8] bg-[#191b1f]"
                    title="Chuyển nhịp 4/4 (rap/boombap/trap) hoặc 3/4 (ballad/waltz/jazz kiểu Laufey)"
                  >
                    {beatsPerBar}/4
                  </button>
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
                    onClick={handleSetDownbeatHere}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#332f29] hover:border-[#e09f3e]/55 text-[#a0988a] hover:text-[#f0be71]"
                    title="Đặt lại Phách 1 (B1) ngay tại vị trí playhead để khớp khít 100% lưới nhịp"
                  >
                    <Target className="w-2.5 h-2.5" />
                    Đặt B1
                  </button>
                  {/* Bộ đếm phách trực quan 1-2-3-4 theo nhịp thật của beat */}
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
                    onClick={handleToggleZoomSection}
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

          {/* Interactive Waveform Canvas + Floating Cue Tooltip */}
          <div
            ref={waveformWrapRef}
            className="relative rounded border border-[#2c2822] bg-[#12110f] select-none"
          >
            {hoverTime != null && (
              <div
                className="pointer-events-none absolute -top-8 z-30 -translate-x-1/2 px-2 py-0.5 rounded-md border border-[#3c362e] bg-[#1b1815]/95 shadow-xl font-mono text-[10px] text-[#efe9dc] whitespace-nowrap max-w-[280px] truncate"
                style={{
                  left: `${Math.max(70, Math.min((waveformWrapRef.current?.clientWidth ?? 300) - 70, hoverX))}px`,
                }}
              >
                {hoveredCue ? (
                  <span>
                    <span className="text-[#8fc2b1]">{formatTime(hoveredCue.sec)}</span>
                    {' · '}
                    <span className="text-[#e09f3e]">{hoveredCue.blockLabel} #{hoveredCue.lineNum}</span>
                    {hoveredCue.text ? ` — "${hoveredCue.text}"` : ' — (chưa viết)'}
                  </span>
                ) : (
                  <span>
                    <span className="text-[#e09f3e]">{formatTime(hoverTime)}</span>
                    {' · '}B{getBarNumberAtTime(hoverTime, bpm, firstBeatSec)}
                    {isZoomed ? ' · cuộn để zoom' : ''}
                  </span>
                )}
              </div>
            )}
            <canvas
              ref={canvasRef}
              onMouseDown={handleCanvasMouseDown}
              onClick={handleCanvasClick}
              onContextMenu={handleCanvasContextMenu}
              onDoubleClick={handleCanvasDoubleClick}
              onMouseMove={handleCanvasMouseMove}
              onWheel={handleCanvasWheel}
              onMouseLeave={() => {
                setHoverTime(null);
                setHoveredCue(null);
                setHoverBoundaryIdx(null);
              }}
              className={`block w-full rounded ${
                dragBoundaryIdx !== null || hoverBoundaryIdx !== null
                  ? 'cursor-ew-resize'
                  : isPanning
                    ? 'cursor-grabbing'
                    : isZoomed
                      ? 'cursor-grab'
                      : 'cursor-pointer'
              }`}
            />

            {/* Mini Overview Scrollbar khi đang Zoom: kéo ngang qua toàn bộ bài nhạc */}
            {isZoomed && effectiveDuration > 0 && (
              <div
                className="relative h-3 bg-[#0e0d0b] border-t border-[#26231e] cursor-pointer select-none overflow-hidden rounded-b"
                title="Kéo thanh vàng để trượt sóng âm trái/phải"
                onMouseDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0) return;
                  const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const clickSec = clickRatio * effectiveDuration;
                  let start = viewStart;
                  if (clickSec < viewStart || clickSec > viewEnd) {
                    start = Math.max(0, Math.min(effectiveDuration - viewSpan, clickSec - viewSpan / 2));
                    setFollowPlayhead(false);
                    setZoomWindow({ start, end: start + viewSpan });
                  }
                  scrollbarDragRef.current = {
                    startX: e.clientX,
                    origStart: start,
                    span: viewSpan,
                    trackWidth: rect.width,
                  };
                }}
              >
                {/* Màu các section trên thanh tổng quan */}
                {sections.map((sec) => {
                  const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
                  const leftPct = (sec.startSec / effectiveDuration) * 100;
                  const widthPct = ((sec.endSec - sec.startSec) / effectiveDuration) * 100;
                  return (
                    <div
                      key={sec.id}
                      className="absolute top-0 bottom-0 opacity-45"
                      style={{ left: `${leftPct}%`, width: `${widthPct}%`, backgroundColor: col.stroke }}
                    />
                  );
                })}
                {/* Khung vùng đang zoom (draggable thumb) */}
                <div
                  className="absolute top-0 bottom-0 rounded-sm border border-[#f0be71] bg-[#e09f3e]/30"
                  style={{
                    left: `${(viewStart / effectiveDuration) * 100}%`,
                    width: `${Math.max(4, (viewSpan / effectiveDuration) * 100)}%`,
                  }}
                />
                {/* Vạch playhead trên tổng quan */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#efe9dc]"
                  style={{ left: `${(currentTime / effectiveDuration) * 100}%` }}
                />
              </div>
            )}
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
                <CustomSelect
                  size="xs"
                  value={sec.type}
                  onChange={(val) => updateSectionField(sec.id, { type: val as BlockType })}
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

        {/* Giữa (1 hàng gọn gàng, không bao giờ rớt 2 dòng!) */}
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
                onClick={() => stampCurrentTimeToActiveLine()}
                className="inline-flex items-center gap-1 px-2 h-7 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] whitespace-nowrap shrink-0"
                title="Gắn mốc thời gian hiện tại vào câu đang viết (phím M)"
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="hidden md:inline">Gắn mốc</span>
              </button>
              <button
                onClick={() => stampAndAdvanceLine()}
                className="hidden lg:inline-flex items-center gap-1 px-2 h-7 rounded border border-[#81b29a]/45 bg-[#1b211e] hover:bg-[#6c9a8b]/20 text-[#9fd1be] whitespace-nowrap shrink-0"
                title="Tap-to-Cue: Gắn mốc câu hiện tại & tự nhảy xuống câu tiếp (Alt+Enter khi đang gõ)"
              >
                Tap câu
              </button>
              <button
                onClick={handleCyclePreRoll}
                className={`hidden md:inline-flex items-center px-2 h-7 rounded border transition-colors whitespace-nowrap shrink-0 ${
                  preRollBars > 0
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Lấy đà trước khi vào câu: Tắt → -1 Bar → -2 Bar"
              >
                {preRollBars > 0 ? `-${preRollBars}B` : 'Đà'}
              </button>
              <button
                onClick={() => {
                  const next: 0 | 4 | 8 = autoLoopBars === 0 ? 4 : autoLoopBars === 4 ? 8 : 0;
                  setAutoLoopBars(next);
                  if (next === 4 || next === 8) {
                    applyAutoBarLoop(next, true);
                  } else {
                    clearLoop();
                  }
                }}
                className={`inline-flex items-center gap-1 px-2 h-7 rounded border transition-colors whitespace-nowrap shrink-0 ${
                  autoLoopBars > 0
                    ? 'border-[#e09f3e]/70 bg-[#e09f3e]/20 text-[#f0be71]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Tự lặp quanh câu đang viết: Tắt → 4B → 8B"
              >
                <Repeat1 className="w-3 h-3 shrink-0" />
                {autoLoopBars > 0 ? `${autoLoopBars}B` : '4B/8B'}
              </button>
              <button
                onClick={handleCycleSpeed}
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
                onClick={() => {
                  setAutoLoopBars(0);
                  setLoopPoint('A');
                }}
                className={`px-2 h-7 rounded border whitespace-nowrap shrink-0 ${
                  beat.loopStartSec != null
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Đặt điểm lặp A"
              >
                A{beat.loopStartSec != null ? `:${Math.floor(beat.loopStartSec)}s` : ''}
              </button>
              <button
                onClick={() => {
                  setAutoLoopBars(0);
                  setLoopPoint('B');
                }}
                className={`px-2 h-7 rounded border whitespace-nowrap shrink-0 ${
                  beat.loopEndSec != null
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
                title="Đặt điểm lặp B"
              >
                B{beat.loopEndSec != null ? `:${Math.floor(beat.loopEndSec)}s` : ''}
              </button>
              {(beat.loopStartSec != null || beat.loopEndSec != null) && (
                <button
                  onClick={() => {
                    setAutoLoopBars(0);
                    clearLoop();
                  }}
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
            onClick={() => (override?.onOpenBeatPicker ? override.onOpenBeatPicker() : setBeatPickerOpen(true))}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e] font-mono text-[10px]"
            title="Chọn / đổi beat từ Kho Beat"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{override ? 'Nạp Beat' : 'Đổi Beat'}</span>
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
