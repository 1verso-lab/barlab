import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MetronomeEngine } from '../../lib/audioEngine';
import { computeHiResPeaksFromBlob } from '../../lib/beatAnalyzer';
import { loadBlob, saveBlob } from '../../lib/storage';
import type { BeatConfig, BeatSection, LyricBlock } from '../../types';
import type { ZoomWindow } from './beatConstants';

interface UseBeatPlaybackParams {
  song: { id: string; bpm: number; beat: BeatConfig; blocks: LyricBlock[] } | undefined;
  activeLine: { blockId: string; lineId: string } | null;
  beat: BeatConfig;
  bpm: number;
  beatsPerBar: 3 | 4;
  firstBeatSec: number;
  sections: BeatSection[];
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  seekRequest: { sec: number; autoplay?: boolean; pause?: boolean; nonce: number } | null;
  setCurrentPlaybackSec: (sec: number) => void;
  updateSongMeta: (id: string, patch: { bpm?: number; beat?: BeatConfig }) => void;
  loopSection: (startSec: number, endSec: number) => void;
  togglePlaySignal: number;
  jumpBarSignal: { deltaBars: number; nonce: number } | null;
  jumpSectionSignal: { dir: -1 | 1; nonce: number } | null;
  loopCurrentSectionSignal: number;
}

export function useBeatPlayback({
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
}: UseBeatPlaybackParams) {
  const metronomeRef = useRef<MetronomeEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const panStateRef = useRef<{ startX: number; origStart: number; span: number; moved: boolean } | null>(null);
  const scrollbarDragRef = useRef<{ startX: number; origStart: number; span: number; trackWidth: number } | null>(null);

  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [beatNumber, setBeatNumber] = useState(0);
  const [hiResPeaks, setHiResPeaks] = useState<number[]>([]);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [autoLoopBars, setAutoLoopBars] = useState<0 | 4 | 8>(0);
  const [zoomWindow, setZoomWindow] = useState<ZoomWindow | null>(null);
  const [followPlayhead, setFollowPlayhead] = useState(true);

  const effectiveDuration = duration || beat.durationSec || 0;
  const viewStart = zoomWindow ? Math.max(0, zoomWindow.start) : 0;
  const viewEnd = zoomWindow && effectiveDuration > 0 ? Math.min(effectiveDuration, zoomWindow.end) : effectiveDuration;
  const viewSpan = Math.max(0.5, viewEnd - viewStart);
  const isZoomed = Boolean(zoomWindow && effectiveDuration > 0 && viewSpan < effectiveDuration - 0.5);

  const currentBar = useMemo(() => {
    const safeBpm = Math.max(40, bpm || 92);
    const barSec = (60 / safeBpm) * beatsPerBar;
    return Math.max(1, Math.floor(Math.max(0, currentTime - firstBeatSec) / barSec) + 1);
  }, [currentTime, bpm, firstBeatSec, beatsPerBar]);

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

  // Sync playback rate preserving pitch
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

  useEffect(() => {
    setZoomWindow(null);
    setFollowPlayhead(true);
  }, [beat.localBlobKey]);

  const loopBoundsRef = useRef<{ start: number | null; end: number | null }>({ start: null, end: null });
  loopBoundsRef.current = { start: beat.loopStartSec ?? null, end: beat.loopEndSec ?? null };

  const zoomMetaRef = useRef({ isZoomed: false, viewStart: 0, viewEnd: 0, viewSpan: 1, effectiveDuration: 0, follow: true });
  zoomMetaRef.current = { isZoomed, viewStart, viewEnd, viewSpan, effectiveDuration, follow: followPlayhead };

  const clickSyncRef = useRef({ on: false, bpm: 92, firstBeatSec: 0, beatsPerBar: 4 as 3 | 4, lastBeatIdx: -999 });
  clickSyncRef.current.on = metronomeOn;
  clickSyncRef.current.bpm = bpm;
  clickSyncRef.current.firstBeatSec = firstBeatSec;
  clickSyncRef.current.beatsPerBar = beatsPerBar;

  // 60fps Playhead + tight A-B loop + audio-synced CLICK + auto-follow zoom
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

        const zm = zoomMetaRef.current;
        if (zm.isZoomed && zm.follow && !panStateRef.current && !scrollbarDragRef.current && zm.effectiveDuration > 0) {
          if (t < zm.viewStart || t > zm.viewStart + zm.viewSpan * 0.86) {
            const nextStart = Math.max(0, Math.min(zm.effectiveDuration - zm.viewSpan, t - zm.viewSpan * 0.16));
            setZoomWindow((prev) => (prev ? { start: nextStart, end: nextStart + zm.viewSpan } : prev));
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, beat.kind, localUrl, setCurrentPlaybackSec]);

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

      updateSongMeta(song.id, { beat: { ...beat, loopStartSec: startSec, loopEndSec: endSec } });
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

  useEffect(() => {
    if (autoLoopBars === 0) return;
    applyAutoBarLoop(autoLoopBars, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoopBars, activeLine?.blockId, activeLine?.lineId]);

  // Load beat blob from IndexedDB with R2 fallback for Collab teammates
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
    (targetSec: number, autoplay = false, pause = false) => {
      const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, targetSec) : targetSec);
      setCurrentTime(clamped);
      setCurrentPlaybackSec(clamped);
      if (audioRef.current) {
        audioRef.current.currentTime = clamped;
        if (pause) {
          audioRef.current.pause();
          metronomeRef.current?.stop();
          setIsPlaying(false);
        } else if (autoplay) {
          void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
        }
      } else if (pause) {
        metronomeRef.current?.stop();
        setIsPlaying(false);
      }
    },
    [effectiveDuration, setCurrentPlaybackSec, setIsPlaying],
  );

  useEffect(() => {
    if (!seekRequest) return;
    seekTo(seekRequest.sec, seekRequest.autoplay, seekRequest.pause);
  }, [seekRequest, seekTo]);

  const handleTogglePlay = () => {
    if (!song) return;
    if (beat.kind === 'local' && audioRef.current && localUrl) {
      if (isPlaying) {
        audioRef.current.pause();
        metronomeRef.current?.stop();
        setIsPlaying(false);
      } else {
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
    } else if (beat.kind === 'local' && localUrl) {
      clickSyncRef.current.lastBeatIdx = -999;
      setMetronomeOn(true);
    } else {
      metronomeRef.current?.start(song.bpm);
      setMetronomeOn(true);
      setIsPlaying(true);
    }
  };

  const firstSignal = useRef(true);
  useEffect(() => {
    if (firstSignal.current) {
      firstSignal.current = false;
      return;
    }
    handleTogglePlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [togglePlaySignal]);

  useEffect(() => {
    if (!jumpBarSignal || !localUrl) return;
    const barSec = (60 / Math.max(40, bpm)) * 4;
    seekTo(currentTime + jumpBarSignal.deltaBars * barSec, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpBarSignal]);

  useEffect(() => {
    if (!jumpSectionSignal || sections.length === 0) return;
    const curIdx = sections.findIndex((s) => currentTime >= s.startSec - 0.15 && currentTime < s.endSec - 0.15);
    let nextIdx = 0;
    if (jumpSectionSignal.dir === 1) {
      nextIdx = curIdx === -1 ? 0 : Math.min(sections.length - 1, curIdx + 1);
    } else if (curIdx > 0 && currentTime - sections[curIdx].startSec > 2.2) {
      nextIdx = curIdx;
    } else {
      nextIdx = Math.max(0, curIdx - 1);
    }
    seekTo(sections[nextIdx].startSec, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpSectionSignal]);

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

  return {
    metronomeRef,
    audioRef,
    panStateRef,
    scrollbarDragRef,
    localUrl,
    currentTime,
    setDuration,
    effectiveDuration,
    metronomeOn,
    setMetronomeOn,
    beatNumber,
    hiResPeaks,
    playbackRate,
    setPlaybackRate,
    autoLoopBars,
    setAutoLoopBars,
    zoomWindow,
    setZoomWindow,
    followPlayhead,
    setFollowPlayhead,
    viewStart,
    viewEnd,
    viewSpan,
    isZoomed,
    currentBar,
    liveBeatInfo,
    activeSection,
    applyAutoBarLoop,
    seekTo,
    handleTogglePlay,
    handleToggleMetronome,
    handleTimeUpdate,
  };
}
