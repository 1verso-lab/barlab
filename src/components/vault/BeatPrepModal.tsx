import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FilePlus2, Pause, Play, X } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { analyzeAudioBlob, getBarNumberAtTime, snapToNearestBeat } from '../../lib/beatAnalyzer';
import { loadBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';
import type { BeatSection, BlockType } from '../../types';
import { BeatPrepMetadata, BeatPrepSectionList } from './BeatPrepSectionList';
import { BeatPrepWaveform } from './BeatPrepWaveform';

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

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loopRange, setLoopRange] = useState<{ start: number; end: number } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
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

  if (!item) return null;

  const moveBoundary = (bIdx: number, rawSec: number, disableSnap: boolean) => {
    if (bIdx < 0 || bIdx >= sections.length - 1) return;
    const left = sections[bIdx];
    const right = sections[bIdx + 1];
    const target = disableSnap ? rawSec : snapToNearestBeat(rawSec, bpm, firstBeatSec);
    const rounded = Math.round(Math.max(left.startSec + 1.5, Math.min(right.endSec - 1.5, target)) * 100) / 100;
    saveBeatPatch({
      sections: sections.map((s, i) =>
        i === bIdx ? { ...s, endSec: rounded } : i === bIdx + 1 ? { ...s, startSec: rounded } : s,
      ),
    });
  };

  const seekTo = (sec: number, play = false) => {
    const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, sec) : sec);
    setCurrentTime(clamped);
    if (audioRef.current) {
      audioRef.current.currentTime = clamped;
      if (play) void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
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
    const list =
      sections.length > 0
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
    saveBeatPatch({ sections: [...list.slice(0, idx), { ...target, endSec: snapped }, nextSec, ...list.slice(idx + 1)] });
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

  const parsedTags = () =>
    tagsDraft
      .split(',')
      .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
      .filter(Boolean);

  const closeModal = () => {
    audioRef.current?.pause();
    setEditingBeatId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={closeModal}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] rounded-xl border border-[#464037] bg-[#191714] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#2e2923] bg-[#201d19] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#e09f3e]">
              <span>Beat Prep Studio</span>
              <span className="text-[#5e584e]">·</span>
              <span className={item.ready ? 'text-[#81b29a]' : 'text-[#a0988a]'}>
                {item.ready ? 'ĐÃ SẴN SÀNG' : 'ĐANG CHỈNH SỬA'}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-medium text-[#efe9dc] truncate mt-0.5">{item.title}</h2>
          </div>
          <button
            onClick={closeModal}
            className="p-1.5 rounded text-[#8c8477] hover:text-[#efe9dc] hover:bg-[#2c2822]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {audioUrl && (
          <audio
            ref={audioRef}
            src={audioUrl}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              if (loopRange && t >= loopRange.end) e.currentTarget.currentTime = loopRange.start;
            }}
            onEnded={() => setIsPlaying(false)}
          />
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <BeatPrepMetadata
            item={item}
            bpm={bpm}
            tagsDraft={tagsDraft}
            setTagsDraft={setTagsDraft}
            tagging={tagging}
            setTagging={setTagging}
            openRouterKey={openRouterKey}
            aiModel={aiModel}
            onSavePatch={saveBeatPatch}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded border border-[#2e2923] bg-[#141311] font-mono text-[10px]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={togglePlay}
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                  isPlaying ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#e09f3e]' : 'border-[#464037] bg-[#211e1a] text-[#efe9dc]'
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
                  onChange={(e) => saveBeatPatch({ bpm: Math.max(50, Math.min(200, Number(e.target.value) || 92)) })}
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

          <BeatPrepWaveform
            bpm={bpm}
            firstBeatSec={firstBeatSec}
            barSec={barSec}
            sections={sections}
            peaks={peaks}
            currentTime={currentTime}
            effectiveDuration={effectiveDuration}
            loopRange={loopRange}
            analyzing={analyzing}
            onMoveBoundary={moveBoundary}
            onSeekTo={seekTo}
            onSplitAtPlayhead={splitAtPlayhead}
            onReanalyze={() => void reanalyze()}
          />

          <BeatPrepSectionList
            sections={sections}
            barSec={barSec}
            notes={item.notes ?? ''}
            onSaveSections={(next) => saveBeatPatch({ sections: next })}
            onMoveBoundary={moveBoundary}
            onSeekTo={seekTo}
            onLoopSection={(range) => {
              setLoopRange(range);
              seekTo(range.start, true);
            }}
            onMergeDelete={mergeDelete}
            onChangeNotes={(notes) => saveBeatPatch({ notes })}
          />
        </div>

        <div className="px-4 py-3 border-t border-[#2e2923] bg-[#201d19] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="font-mono text-[10px] text-[#8c8477]">Mọi thay đổi tự động lưu vào Kho Beat</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                saveBeatPatch({ tags: parsedTags(), ready: true });
                closeModal();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/18 hover:bg-[#6c9a8b]/28 text-[#8fc2b1] font-mono text-xs"
            >
              <Check className="w-3.5 h-3.5" />
              Lưu &amp; Sẵn sàng
            </button>
            <button
              onClick={() => {
                saveBeatPatch({ tags: parsedTags(), ready: true });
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
