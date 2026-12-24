import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  FilePlus2,
  Loader2,
  Pause,
  Play,
  Repeat,
  Scissors,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import {
  analyzeAudioBlob,
  getBarNumberAtTime,
  snapToNearestBeat,
} from '../../lib/beatAnalyzer';
import { detectTagsFromTitleAndBpm, PRESET_BEAT_TAGS } from '../../lib/beatTagger';
import { askAiAssist } from '../../lib/sync';
import { loadBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';
import { CustomSelect } from '../ui/CustomSelect';
import { BLOCK_TYPE_LABELS, type BeatSection, type BlockType } from '../../types';

const SECTION_TYPES: BlockType[] = ['intro', 'verse', 'pre-hook', 'hook', 'chorus', 'bridge', 'outro'];

const SECTION_COLORS: Record<BlockType, { fill: string; stroke: string; text: string }> = {
  intro: { fill: 'rgba(108, 142, 173, 0.24)', stroke: 'rgba(108, 142, 173, 0.8)', text: '#9dc0de' },
  verse: { fill: 'rgba(224, 159, 62, 0.22)', stroke: 'rgba(224, 159, 62, 0.8)', text: '#f0bc6b' },
  'pre-hook': { fill: 'rgba(155, 114, 170, 0.24)', stroke: 'rgba(155, 114, 170, 0.8)', text: '#cbaadd' },
  hook: { fill: 'rgba(209, 96, 61, 0.26)', stroke: 'rgba(209, 96, 61, 0.85)', text: '#ee8e72' },
  chorus: { fill: 'rgba(201, 122, 64, 0.26)', stroke: 'rgba(201, 122, 64, 0.85)', text: '#f0ab72' },
  bridge: { fill: 'rgba(108, 154, 139, 0.24)', stroke: 'rgba(108, 154, 139, 0.8)', text: '#8fc2b1' },
  outro: { fill: 'rgba(140, 132, 119, 0.22)', stroke: 'rgba(140, 132, 119, 0.7)', text: '#bdb4a4' },
};

export function BeatPrepModal({ onCreatedSongMobile }: { onCreatedSongMobile?: () => void }) {
  const {
    beats,
    songs,
    editingBeatId,
    setEditingBeatId,
    updateBeatItem,
    updateSongMeta,
    createSongFromBeat,
    openRouterKey,
    aiModel,
  } = useBarLabStore();

  const item = beats.find((b) => b.id === editingBeatId) ?? null;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loopRange, setLoopRange] = useState<{ start: number; end: number } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [tagsDraft, setTagsDraft] = useState('');
  const [tagging, setTagging] = useState(false);

  useEffect(() => {
    if (item) {
      setTagsDraft((item.tags ?? []).join(', '));
      setLoopRange(null);
      setCurrentTime(0);
      setIsPlaying(false);
    }
  }, [item?.id]);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    if (item?.blobKey) {
      loadBlob(item.blobKey)
        .then((blob) => {
          if (!active || !blob) return;
          url = URL.createObjectURL(blob);
          setAudioUrl(url);
        })
        .catch(() => undefined);
    } else {
      setAudioUrl(null);
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item?.blobKey]);

  const bpm = item?.bpm ?? 92;
  const firstBeatSec = item?.firstBeatSec ?? 0;
  const sections = item?.sections ?? [];
  const peaks = item?.waveformPeaks ?? [];
  const effectiveDuration = duration || item?.durationSec || 0;
  const barSec = (60 / Math.max(40, bpm)) * 4;

  // Persist changes to both BeatItem and any song currently referencing this beat
  const saveBeatPatch = useCallback(
    (patch: Parameters<typeof updateBeatItem>[1]) => {
      if (!item) return;
      updateBeatItem(item.id, patch);
      for (const s of songs) {
        if (s.beat.localBlobKey === item.blobKey || s.beat.beatItemId === item.id) {
          updateSongMeta(s.id, {
            bpm: patch.bpm ?? s.bpm,
            beat: {
              ...s.beat,
              label: patch.title ?? s.beat.label,
              durationSec: patch.durationSec ?? s.beat.durationSec,
              firstBeatSec: patch.firstBeatSec ?? s.beat.firstBeatSec,
              detectedBpm: patch.bpm ?? s.beat.detectedBpm,
              sections: patch.sections ?? s.beat.sections,
              waveformPeaks: patch.waveformPeaks ?? s.beat.waveformPeaks,
              kickTimes: patch.kickTimes ?? s.beat.kickTimes,
              snareTimes: patch.snareTimes ?? s.beat.snareTimes,
            },
          });
        }
      }
    },
    [item, songs, updateBeatItem, updateSongMeta],
  );

  // Draw large HiDPI waveform
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !item || effectiveDuration <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = wrap.clientWidth;
    const height = 104;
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
    const bandH = 22;
    const waveTop = bandH + 4;
    const waveBottom = height - 6;
    const mid = (waveTop + waveBottom) / 2;
    const maxHalf = (waveBottom - waveTop) / 2;

    // Sections
    sections.forEach((sec, idx) => {
      const col = SECTION_COLORS[sec.type] ?? SECTION_COLORS.verse;
      const sx = xOf(sec.startSec);
      const ex = xOf(sec.endSec);
      const sw = Math.max(2, ex - sx - 1);
      ctx.fillStyle = col.fill;
      ctx.fillRect(sx, 0, sw, bandH);
      ctx.fillStyle = col.stroke;
      ctx.fillRect(sx, bandH - 2, sw, 2);

      if (sw > 44) {
        const bars = Math.max(1, Math.round((sec.endSec - sec.startSec) / barSec));
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = col.text;
        ctx.fillText(`${sec.label.toUpperCase()} (${bars}B)`, sx + 6, 14, sw - 10);
      }

      if (idx < sections.length - 1) {
        const bx = Math.round(ex);
        const active = dragIdx === idx || hoverIdx === idx;
        ctx.fillStyle = active ? '#efe9dc' : 'rgba(239, 233, 220, 0.28)';
        ctx.fillRect(bx - (active ? 1.5 : 0.5), 0, active ? 3 : 1, active ? height : height);
      }
    });

    // Bar ticks
    let barNum = 1;
    ctx.strokeStyle = 'rgba(239, 233, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let t = firstBeatSec; t < effectiveDuration; t += barSec) {
      if ((barNum - 1) % 4 === 0) {
        const bx = Math.round(xOf(t)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(bx, waveTop);
        ctx.lineTo(bx, waveBottom);
        ctx.stroke();
        ctx.font = '400 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = 'rgba(160, 152, 138, 0.5)';
        ctx.fillText(`B${barNum}`, bx + 2, waveBottom - 2);
      }
      barNum++;
    }

    // Active loop range
    if (loopRange && loopRange.end > loopRange.start) {
      const lx = xOf(loopRange.start);
      const rx = xOf(loopRange.end);
      ctx.fillStyle = 'rgba(224, 159, 62, 0.14)';
      ctx.fillRect(lx, bandH, rx - lx, height - bandH);
    }

    // Waveform peaks
    const drawPeaks = peaks.length > 0 ? peaks : Array.from({ length: 180 }, () => 0.3);
    const barW = Math.max(1.5, width / drawPeaks.length - 1);
    const px = xOf(currentTime);
    drawPeaks.forEach((p, idx) => {
      const x = (idx / drawPeaks.length) * width;
      const half = Math.max(2, p * maxHalf);
      ctx.fillStyle = x <= px ? '#e09f3e' : 'rgba(239, 233, 220, 0.24)';
      ctx.fillRect(x, mid - half, barW, half * 2);
    });

    // Hover line
    if (hoverTime != null) {
      ctx.fillStyle = 'rgba(239, 233, 220, 0.35)';
      ctx.fillRect(xOf(hoverTime), bandH, 1, height - bandH);
    }

    // Playhead
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(px - 1, 0, 2, height);
  }, [barSec, currentTime, dragIdx, effectiveDuration, firstBeatSec, hoverIdx, hoverTime, item, loopRange, peaks, sections]);

  useEffect(() => {
    if (dragIdx === null) return;
    const stop = () => setDragIdx(null);
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, [dragIdx]);

  if (!item) return null;

  const findBoundary = (clientX: number, rect: DOMRect): number | null => {
    if (sections.length < 2 || effectiveDuration <= 0) return null;
    const x = clientX - rect.left;
    for (let i = 0; i < sections.length - 1; i++) {
      const bx = (sections[i].endSec / effectiveDuration) * rect.width;
      if (Math.abs(x - bx) <= 8) return i;
    }
    return null;
  };

  const moveBoundary = (bIdx: number, rawSec: number, disableSnap: boolean) => {
    if (bIdx < 0 || bIdx >= sections.length - 1) return;
    const left = sections[bIdx];
    const right = sections[bIdx + 1];
    const target = disableSnap ? rawSec : snapToNearestBeat(rawSec, bpm, firstBeatSec);
    const clamped = Math.max(left.startSec + 1.5, Math.min(right.endSec - 1.5, target));
    const rounded = Math.round(clamped * 100) / 100;
    const next = sections.map((s, i) => {
      if (i === bIdx) return { ...s, endSec: rounded };
      if (i === bIdx + 1) return { ...s, startSec: rounded };
      return s;
    });
    saveBeatPatch({ sections: next });
  };

  const seekTo = (sec: number, play = false) => {
    const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, sec) : sec);
    setCurrentTime(clamped);
    if (audioRef.current) {
      audioRef.current.currentTime = clamped;
      if (play) {
        void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
      }
    }
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
    }
  };

  const splitAtPlayhead = () => {
    if (effectiveDuration <= 0) return;
    const snapped = snapToNearestBeat(currentTime, bpm, firstBeatSec);
    if (snapped <= 0.5 || snapped >= effectiveDuration - 0.5) return;
    const list = sections.length > 0
      ? [...sections]
      : [{ id: `sec_${Date.now()}_0`, label: 'Intro', type: 'intro' as BlockType, startSec: 0, endSec: effectiveDuration, energy: 0.5 }];
    const idx = list.findIndex((s) => snapped > s.startSec && snapped < s.endSec);
    if (idx === -1) return;
    const target = list[idx];
    const nextSec: BeatSection = {
      id: `sec_${Date.now()}`,
      label: `Phần ${list.length + 1}`,
      type: target.type === 'hook' ? 'verse' : 'hook',
      startSec: snapped,
      endSec: target.endSec,
      energy: target.energy,
    };
    const next = [...list.slice(0, idx), { ...target, endSec: snapped }, nextSec, ...list.slice(idx + 1)];
    saveBeatPatch({ sections: next });
  };

  const mergeDelete = (secId: string) => {
    if (sections.length <= 1) return;
    const idx = sections.findIndex((s) => s.id === secId);
    if (idx === -1) return;
    const next = [...sections];
    if (idx > 0) {
      next[idx - 1] = { ...next[idx - 1], endSec: next[idx].endSec };
      next.splice(idx, 1);
    } else {
      next[1] = { ...next[1], startSec: next[0].startSec };
      next.splice(0, 1);
    }
    saveBeatPatch({ sections: next });
  };

  const reanalyze = async () => {
    setAnalyzing(true);
    try {
      const blob = await loadBlob(item.blobKey);
      if (!blob) return;
      const res = await analyzeAudioBlob(blob);
      saveBeatPatch({
        durationSec: res.durationSec,
        bpm: res.bpm,
        firstBeatSec: res.firstBeatSec,
        waveformPeaks: res.waveformPeaks,
        sections: res.sections,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveReady = () => {
    const tags = tagsDraft
      .split(',')
      .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
      .filter(Boolean);
    saveBeatPatch({ tags, ready: true });
    audioRef.current?.pause();
    setEditingBeatId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={() => {
        audioRef.current?.pause();
        setEditingBeatId(null);
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] rounded-xl border border-[#464037] bg-[#191714] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#2e2923] bg-[#201d19] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#e09f3e]">
              <span>Beat Prep Studio</span>
              <span className="text-[#5e584e]">·</span>
              <span className={item.ready ? 'text-[#81b29a]' : 'text-[#a0988a]'}>
                {item.ready ? 'ĐÃ SẴN SÀNG' : 'ĐANG CHỈNH SỬA'}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-medium text-[#efe9dc] truncate mt-0.5">
              {item.title}
            </h2>
          </div>
          <button
            onClick={() => {
              audioRef.current?.pause();
              setEditingBeatId(null);
            }}
            className="p-1.5 rounded text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2c2822]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hidden preview audio */}
        {audioUrl && (
          <audio
            ref={audioRef}
            src={audioUrl}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              if (loopRange && t >= loopRange.end) {
                e.currentTarget.currentTime = loopRange.start;
              }
            }}
            onEnded={() => setIsPlaying(false)}
          />
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Metadata row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-4">
              <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Tên Beat</label>
              <input
                type="text"
                value={item.title}
                onChange={(e) => saveBeatPatch({ title: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Producer</label>
              <input
                type="text"
                value={item.producer ?? ''}
                onChange={(e) => saveBeatPatch({ producer: e.target.value })}
                placeholder="vd: prod. xyz"
                className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc] placeholder:text-[#5e584e]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Tone / Key</label>
              <input
                type="text"
                value={item.musicalKey ?? ''}
                onChange={(e) => saveBeatPatch({ musicalKey: e.target.value })}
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
                    saveBeatPatch({ tags: merged });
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
                onBlur={() =>
                  saveBeatPatch({
                    tags: tagsDraft
                      .split(',')
                      .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
                      .filter(Boolean),
                  })
                }
                placeholder="boombap, freestyle, jazz..."
                className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#a0988a] placeholder:text-[#5e584e]"
              />
            </div>
          </div>

          {/* Preset tag toggles */}
          <div className="flex flex-wrap items-center gap-1">
            {PRESET_BEAT_TAGS.map((tag) => {
              const current = tagsDraft
                .split(',')
                .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
                .filter(Boolean);
              const active = current.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    const next = active ? current.filter((t) => t !== tag) : [...current, tag];
                    setTagsDraft(next.join(', '));
                    saveBeatPatch({ tags: next });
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

          {/* Transport + Rhythm Calibration */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded border border-[#2e2923] bg-[#141311] font-mono text-[10px]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={togglePlay}
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                  isPlaying
                    ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#e09f3e]'
                    : 'border-[#464037] bg-[#211e1a] text-[#efe9dc]'
                }`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>
              <span className="text-[#efe9dc]">
                {formatTime(currentTime)} / {formatTime(effectiveDuration)} · B{getBarNumberAtTime(currentTime, bpm, firstBeatSec)}
              </span>
              {loopRange && (
                <button
                  onClick={() => setLoopRange(null)}
                  className="px-1.5 py-0.5 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e]"
                >
                  Đang lặp · Tắt
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="text-[#6f685d]">BPM</span>
                <input
                  type="number"
                  min={50}
                  max={200}
                  value={bpm}
                  onChange={(e) =>
                    saveBeatPatch({ bpm: Math.max(50, Math.min(200, Number(e.target.value) || 92)) })
                  }
                  className="w-12 px-1 py-0.5 rounded bg-[#1c1a17] border border-[#332f29] text-center text-[#e09f3e]"
                />
                <button
                  onClick={() => saveBeatPatch({ bpm: Math.max(50, Math.round(bpm / 2)) })}
                  className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                >
                  ÷2
                </button>
                <button
                  onClick={() => saveBeatPatch({ bpm: Math.min(200, Math.round(bpm * 2)) })}
                  className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                >
                  ×2
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[#6f685d]">LỆCH</span>
                <button
                  onClick={() => saveBeatPatch({ firstBeatSec: Math.max(0, Math.round((firstBeatSec - 0.05) * 100) / 100) })}
                  className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                >
                  -0.05
                </button>
                <span className="text-[#efe9dc] w-10 text-center">{firstBeatSec.toFixed(2)}s</span>
                <button
                  onClick={() => saveBeatPatch({ firstBeatSec: Math.round((firstBeatSec + 0.05) * 100) / 100 })}
                  className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                >
                  +0.05
                </button>
                <button
                  onClick={() => saveBeatPatch({ firstBeatSec: Math.round(currentTime * 100) / 100 })}
                  className="px-1.5 py-0.5 rounded border border-[#6c9a8b]/50 text-[#8fc2b1] hover:bg-[#6c9a8b]/15"
                  title="Đặt phách 1 đúng tại playhead"
                >
                  Phách 1
                </button>
              </div>
            </div>
          </div>

          {/* Large Waveform Editor */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[10px] text-[#8c8477]">
              <span>Kéo vạch trắng giữa 2 phần để chỉnh mốc (giữ Shift để thả tự do)</span>
              <div className="flex items-center gap-1.5">
                {hoverTime != null && (
                  <span className="text-[#e09f3e]">
                    {formatTime(hoverTime)} · B{getBarNumberAtTime(hoverTime, bpm, firstBeatSec)}
                  </span>
                )}
                <button
                  onClick={splitAtPlayhead}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 text-[#8fc2b1] hover:bg-[#6c9a8b]/22"
                >
                  <Scissors className="w-3 h-3" />
                  Cắt tại playhead
                </button>
                <button
                  onClick={() => void reanalyze()}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] disabled:opacity-50"
                >
                  {analyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3" />}
                  Dò lại
                </button>
              </div>
            </div>
            <div ref={wrapRef} className="rounded-lg border border-[#332f29] bg-[#12110f] overflow-hidden select-none">
              <canvas
                ref={canvasRef}
                onMouseDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const b = findBoundary(e.clientX, rect);
                  if (b !== null) {
                    e.preventDefault();
                    didDragRef.current = false;
                    setDragIdx(b);
                  }
                }}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0 || effectiveDuration <= 0) return;
                  const sec = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * effectiveDuration;
                  setHoverTime(sec);
                  if (dragIdx !== null) {
                    didDragRef.current = true;
                    moveBoundary(dragIdx, sec, e.shiftKey);
                    return;
                  }
                  setHoverIdx(findBoundary(e.clientX, rect));
                }}
                onMouseLeave={() => {
                  setHoverTime(null);
                  setHoverIdx(null);
                }}
                onClick={(e) => {
                  if (didDragRef.current) {
                    didDragRef.current = false;
                    return;
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0 || effectiveDuration <= 0) return;
                  const sec = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * effectiveDuration;
                  seekTo(sec, false);
                }}
                className={`block w-full ${dragIdx !== null || hoverIdx !== null ? 'cursor-ew-resize' : 'cursor-pointer'}`}
              />
            </div>
          </div>

          {/* Section table editor */}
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
                      onChange={(e) => {
                        const next = sections.map((s) => (s.id === sec.id ? { ...s, label: e.target.value } : s));
                        saveBeatPatch({ sections: next });
                      }}
                      className="bg-[#1c1a17] border border-[#332f29] rounded px-2 py-0.5 text-[11px] text-[#efe9dc] w-28"
                    />
                    <CustomSelect
                      size="xs"
                      value={sec.type}
                      onChange={(val) => {
                        const next = sections.map((s) =>
                          s.id === sec.id ? { ...s, type: val as BlockType } : s,
                        );
                        saveBeatPatch({ sections: next });
                      }}
                      className="w-28"
                      ariaLabel="Loại phần"
                      options={SECTION_TYPES.map((t) => ({
                        value: t,
                        label: BLOCK_TYPE_LABELS[t],
                      }))}
                    />

                    <span className="text-[#8c8477]">
                      {formatTime(sec.startSec)} → {formatTime(sec.endSec)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#23201c] text-[#e09f3e]">
                      {bars} bar
                    </span>

                    <div className="flex items-center gap-1 ml-auto">
                      {idx > 0 && (
                        <>
                          <button
                            onClick={() => moveBoundary(idx - 1, sec.startSec - barSec, true)}
                            className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                            title="Mở rộng đầu -1 bar"
                          >
                            -1B
                          </button>
                          <button
                            onClick={() => moveBoundary(idx - 1, sec.startSec + barSec, true)}
                            className="px-1 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                            title="Thu gọn đầu +1 bar"
                          >
                            +1B
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => seekTo(sec.startSec, true)}
                        className="p-1 rounded border border-[#332f29] text-[#efe9dc] hover:border-[#e09f3e]/60"
                        title="Nghe từ đầu phần"
                      >
                        <Play className="w-2.5 h-2.5" />
                      </button>
                      <button
                        onClick={() => {
                          setLoopRange({ start: sec.startSec, end: sec.endSec });
                          seekTo(sec.startSec, true);
                        }}
                        className="p-1 rounded border border-[#332f29] text-[#a0988a] hover:text-[#e09f3e]"
                        title="Lặp riêng phần này"
                      >
                        <Repeat className="w-2.5 h-2.5" />
                      </button>
                      {sections.length > 1 && (
                        <button
                          onClick={() => mergeDelete(sec.id)}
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

          {/* Ghi chú cảm xúc / vibe */}
          <div>
            <label className="block font-mono text-[9px] text-[#8c8477] uppercase mb-1">Ghi chú cho beat (vibe, reference, hướng flow...)</label>
            <input
              type="text"
              value={item.notes ?? ''}
              onChange={(e) => saveBeatPatch({ notes: e.target.value })}
              placeholder="vd: Hợp verse tự sự chậm, bỏ trống 4 bar đầu..."
              className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc] placeholder:text-[#5e584e]"
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3 border-t border-[#2e2923] bg-[#201d19] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="font-mono text-[10px] text-[#8c8477]">
            Mọi thay đổi tự động lưu vào Kho Beat
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSaveReady}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/18 hover:bg-[#6c9a8b]/28 text-[#8fc2b1] font-mono text-xs"
            >
              <Check className="w-3.5 h-3.5" />
              Lưu &amp; Sẵn sàng
            </button>
            <button
              onClick={() => {
                const tags = tagsDraft
                  .split(',')
                  .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
                  .filter(Boolean);
                saveBeatPatch({ tags, ready: true });
                audioRef.current?.pause();
                createSongFromBeat(item.id);
                onCreatedSongMobile?.();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#e09f3e]/65 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#e09f3e] font-mono text-xs"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Tạo bài từ beat này
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
