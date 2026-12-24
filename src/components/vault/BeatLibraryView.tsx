import { useMemo, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  Disc3,
  FilePlus2,
  FolderPlus,
  Loader2,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { analyzeAudioBlob } from '../../lib/beatAnalyzer';
import { detectTagsFromTitleAndBpm } from '../../lib/beatTagger';
import { formatTime } from '../../lib/audioEngine';
import { deleteBlob, loadBlob, saveBlob } from '../../lib/storage';
import { deleteBeatFromR2, uploadBeatToR2 } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';
import type { BeatItem } from '../../types';

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BeatLibraryView() {
  const {
    beats,
    addBeatItem,
    updateBeatItem,
    deleteBeatItem,
    setEditingBeatId,
    createSongFromBeat,
    attachBeatToActiveSong,
    setWorkspaceMode,
    user,
    bindings,
  } = useBarLabStore();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'ready' | 'pending'>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    beats.forEach((b) => (b.tags ?? []).forEach((t) => set.add(t.toLowerCase())));
    return Array.from(set).sort();
  }, [beats]);

  const filteredBeats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return beats.filter((b) => {
      if (filter === 'ready' && !b.ready) return false;
      if (filter === 'pending' && b.ready) return false;
      if (selectedTag && !(b.tags ?? []).map((t) => t.toLowerCase()).includes(selectedTag)) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.producer ?? '').toLowerCase().includes(q) ||
        (b.musicalKey ?? '').toLowerCase().includes(q) ||
        (b.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [beats, filter, selectedTag, search]);

  const readyCount = beats.filter((b) => b.ready).length;
  const pendingCount = beats.length - readyCount;

  const ingestFiles = async (files: FileList | File[]) => {
    setError(null);
    const audioFiles = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac)$/i.test(f.name),
    );
    if (audioFiles.length === 0) {
      setError('Vui lòng chọn file âm thanh (.mp3, .wav, .m4a, .ogg).');
      return;
    }

    let firstAddedId: string | null = null;
    for (const file of audioFiles) {
      setProcessing(file.name);
      const id = `bt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const blobKey = `${id}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      try {
        await saveBlob(blobKey, file);
        let analysis: Awaited<ReturnType<typeof analyzeAudioBlob>> | null = null;
        try {
          analysis = await analyzeAudioBlob(file);
        } catch {
          analysis = null;
        }
        const cleanTitle = file.name.replace(/\.[^.]+$/, '');
        const item: BeatItem = {
          id,
          title: cleanTitle,
          tags: detectTagsFromTitleAndBpm(cleanTitle, analysis?.bpm),
          blobKey,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          durationSec: analysis?.durationSec,
          bpm: analysis?.bpm,
          firstBeatSec: analysis?.firstBeatSec,
          sections: analysis?.sections,
          waveformPeaks: analysis?.waveformPeaks,
          ready: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          syncedToR2: false,
        };
        addBeatItem(item);
        if (!firstAddedId) firstAddedId = id;
      } catch {
        setError(`Không lưu được "${file.name}".`);
      }
    }
    setProcessing(null);
    // Nếu thả đúng 1 beat, mở thẳng Beat Prep Studio để chỉnh cho xong ngay
    if (audioFiles.length === 1 && firstAddedId) {
      setEditingBeatId(firstAddedId);
    }
  };

  const handleTogglePreview = async (item: BeatItem) => {
    if (playingId === item.id) {
      previewAudioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    const blob = await loadBlob(item.blobKey);
    if (!blob) {
      setError('Không tìm thấy file audio cục bộ (beat này có thể lưu trên máy khác).');
      return;
    }
    const url = URL.createObjectURL(blob);
    previewAudioRef.current?.pause();
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    setPlayingId(item.id);
    audio.onended = () => {
      setPlayingId(null);
      URL.revokeObjectURL(url);
    };
    void audio.play();
  };

  const handleUploadR2 = async (item: BeatItem) => {
    setError(null);
    setUploadingId(item.id);
    const blob = await loadBlob(item.blobKey);
    if (!blob) {
      setUploadingId(null);
      setError('Không tìm thấy file audio trên máy này.');
      return;
    }
    const res = await uploadBeatToR2(item, blob);
    setUploadingId(null);
    if (!res.ok) {
      setError(res.error || 'Chưa tải được lên R2.');
      return;
    }
    updateBeatItem(item.id, { syncedToR2: true });
  };

  const handleDelete = async (item: BeatItem) => {
    if (playingId === item.id) {
      previewAudioRef.current?.pause();
      setPlayingId(null);
    }
    await deleteBlob(item.blobKey).catch(() => undefined);
    if (item.syncedToR2 && user) {
      await deleteBeatFromR2(item.blobKey);
    }
    deleteBeatItem(item.id);
  };

  return (
    <main className="flex-1 overflow-y-auto studio-grid-bg px-4 sm:px-8 py-6 pb-20">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#efe9dc] tracking-tight">Kho Beat</h1>
            <p className="text-xs text-[#a0988a] mt-1">
              Chuẩn bị BPM, phách 1 và chia sẵn <span className="text-[#efe9dc]">Intro / Verse / Chorus / Hook</span> một lần — lúc viết chỉ việc lấy ra dùng.
            </p>
          </div>
          <button
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#e09f3e]/65 bg-[#e09f3e]/18 hover:bg-[#e09f3e]/28 text-[#e09f3e] font-mono text-xs transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
            THÊM BEAT VÀO KHO
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.m4a,.ogg"
            onChange={(e) => {
              if (e.target.files) void ingestFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void ingestFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-xl border border-dashed px-6 py-5 text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-[#e09f3e] bg-[#e09f3e]/12'
              : 'border-[#3d372f] bg-[#1a1815]/70 hover:border-[#e09f3e]/50'
          }`}
        >
          {processing ? (
            <div className="inline-flex items-center gap-2 font-mono text-xs text-[#e09f3e]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang phân tích BPM &amp; cấu trúc: {processing}
            </div>
          ) : (
            <div className="font-mono text-xs text-[#a0988a]">
              Kéo thả nhiều file <span className="text-[#efe9dc]">.MP3 / .WAV / .M4A</span> vào đây để tự nhận diện nhịp &amp; cất vào kho
              {bindings.r2 && <span className="text-[#81b29a]"> · Hỗ trợ sao lưu R2 (tối đa 50MB)</span>}
            </div>
          )}
        </div>

        {error && (
          <div className="p-2.5 rounded-lg border border-[#d1603d]/50 bg-[#d1603d]/10 text-xs text-[#f2a089]">
            {error}
          </div>
        )}

        {/* Filter & search bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            {([
              ['all', `Tất cả (${beats.length})`],
              ['ready', `Sẵn sàng (${readyCount})`],
              ['pending', `Chưa chỉnh (${pendingCount})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`px-3 py-1 rounded-full border transition-colors ${
                  filter === key
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#332f29] bg-[#1a1815] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#141311] border border-[#332f29] w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#6f685d]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, producer, key, tag..."
              className="w-full bg-transparent text-xs text-[#efe9dc] placeholder:text-[#6f685d] focus:outline-none"
            />
          </div>
        </div>

        {/* Tag pills filter */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setSelectedTag(null)}
              className={`px-2 py-0.5 rounded-full font-mono text-[10px] border transition-colors ${
                selectedTag === null
                  ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/18 text-[#8fc2b1]'
                  : 'border-[#2c2822] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
            >
              #tất cả
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] border transition-colors ${
                  selectedTag === tag
                    ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                    : 'border-[#2c2822] text-[#8c8477] hover:text-[#efe9dc]'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {/* Grid of Beat cards */}
        {filteredBeats.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredBeats.map((item) => {
              const peaks = item.waveformPeaks?.slice(0, 96) ?? [];
              const isPlaying = playingId === item.id;
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-[#332f29] bg-[#1b1916]/95 hover:border-[#464037] p-4 space-y-3 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        onClick={() => void handleTogglePreview(item)}
                        className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          isPlaying
                            ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#e09f3e]'
                            : 'border-[#3d372f] bg-[#23201c] hover:border-[#e09f3e]/60 text-[#efe9dc]'
                        }`}
                        title={isPlaying ? 'Dừng nghe thử' : 'Nghe thử'}
                      >
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-[#efe9dc] truncate">{item.title}</h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 font-mono text-[10px] text-[#8c8477]">
                          {item.ready ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#6c9a8b]/18 text-[#8fc2b1] border border-[#6c9a8b]/40">
                              SẴN SÀNG
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-[#e09f3e]/12 text-[#e0b266] border border-[#e09f3e]/35">
                              CHƯA CHỈNH
                            </span>
                          )}
                          {item.bpm && <span className="text-[#e09f3e]">{item.bpm} BPM</span>}
                          {item.musicalKey && <span>{item.musicalKey}</span>}
                          {item.durationSec != null && <span>{formatTime(item.durationSec)}</span>}
                          {item.sections && <span>{item.sections.length} phần</span>}
                          <span>{formatBytes(item.sizeBytes)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.syncedToR2 ? (
                        <span className="p-1 text-[#81b29a]" title="Đã sao lưu trên R2">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <button
                          onClick={() => void handleUploadR2(item)}
                          disabled={uploadingId === item.id}
                          className="p-1.5 rounded hover:bg-[#6c9a8b]/20 text-[#8c8477] hover:text-[#8fc2b1] disabled:opacity-40"
                          title="Sao lưu file beat lên Cloudflare R2"
                        >
                          {uploadingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CloudUpload className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => void handleDelete(item)}
                        className="p-1.5 rounded hover:bg-[#d1603d]/20 text-[#6f685d] hover:text-[#f2a089]"
                        title="Xóa beat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mini waveform */}
                  {peaks.length > 0 && (
                    <div className="h-8 flex items-center gap-[2px] px-1 rounded bg-[#141311] border border-[#2a2621]">
                      {peaks.filter((_, idx) => idx % 2 === 0).map((p, idx) => (
                        <span
                          key={idx}
                          className={`flex-1 rounded-full ${isPlaying ? 'bg-[#e09f3e]/80' : 'bg-[#a0988a]/40'}`}
                          style={{ height: `${Math.max(14, Math.round(p * 86))}%` }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Tags */}
                  {(item.tags ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {(item.tags ?? []).map((t) => (
                        <span
                          key={t}
                          className="px-1.5 py-0.5 rounded bg-[#141311] border border-[#2c2822] font-mono text-[9px] text-[#e09f3e]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Section pills summary */}
                  {item.sections && item.sections.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.sections.slice(0, 8).map((sec) => (
                        <span
                          key={sec.id}
                          className="px-1.5 py-0.5 rounded bg-[#23201c] border border-[#332f29] font-mono text-[9px] text-[#b5ad9e]"
                        >
                          {sec.label} · {formatTime(sec.startSec)}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#26231e]">
                    <button
                      onClick={() => setEditingBeatId(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e09f3e]/55 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e] font-mono text-[11px]"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Chuẩn bị / Chỉnh
                    </button>
                    <button
                      onClick={() => createSongFromBeat(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#6c9a8b]/55 bg-[#6c9a8b]/14 hover:bg-[#6c9a8b]/24 text-[#8fc2b1] font-mono text-[11px]"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      Viết bài mới
                    </button>
                    <button
                      onClick={() => {
                        attachBeatToActiveSong(item.id);
                        setWorkspaceMode('studio');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc] font-mono text-[11px]"
                    >
                      <Disc3 className="w-3.5 h-3.5" />
                      Gắn bài đang mở
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-[#2c2822] bg-[#181613] py-14 text-center space-y-2">
            <Disc3 className="w-7 h-7 mx-auto text-[#5e584e]" />
            <p className="text-sm text-[#a0988a]">Chưa có beat nào khớp bộ lọc.</p>
            <p className="text-xs text-[#6f685d]">Kéo thả file MP3/WAV vào khung phía trên để bắt đầu.</p>
          </div>
        )}
      </div>
    </main>
  );
}
