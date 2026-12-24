import { useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  Disc3,
  FilePlus2,
  FolderPlus,
  Loader2,
  Play,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { analyzeAudioBlob } from '../../lib/beatAnalyzer';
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

export function BeatVaultPanel({ onAttachMobile }: { onAttachMobile?: () => void }) {
  const {
    beats,
    songs,
    activeSongId,
    addBeatItem,
    updateBeatItem,
    deleteBeatItem,
    attachBeatToActiveSong,
    createSongFromBeat,
    setEditingBeatId,
    user,
    bindings,
    setAuthModalOpen,
  } = useBarLabStore();
  const activeSong = songs.find((s) => s.id === activeSongId);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ingestFiles = async (files: FileList | File[]) => {
    setError(null);
    const audioFiles = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac)$/i.test(f.name),
    );
    if (audioFiles.length === 0) {
      setError('Vui lòng chọn file âm thanh (.mp3, .wav, .m4a, .ogg).');
      return;
    }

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
        const item: BeatItem = {
          id,
          title: file.name.replace(/\.[^.]+$/, ''),
          blobKey,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          durationSec: analysis?.durationSec,
          bpm: analysis?.bpm,
          firstBeatSec: analysis?.firstBeatSec,
          sections: analysis?.sections,
          waveformPeaks: analysis?.waveformPeaks,
          createdAt: new Date().toISOString(),
          syncedToR2: false,
        };
        addBeatItem(item);
        // Nếu bài hiện tại chưa có beat local nào, tự gắn beat đầu tiên vừa thả vào
        if (audioFiles.length === 1 && activeSong && activeSong.beat.kind !== 'local') {
          attachBeatToActiveSong(id);
        }
      } catch {
        setError(`Không lưu được "${file.name}".`);
      }
    }
    setProcessing(null);
  };

  const handleUploadR2 = async (item: BeatItem) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setError(null);
    setUploadingId(item.id);
    const blob = await loadBlob(item.blobKey);
    if (!blob) {
      setUploadingId(null);
      setError('Không tìm thấy file beat trên máy này.');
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
    await deleteBlob(item.blobKey).catch(() => undefined);
    if (item.syncedToR2 && user) {
      await deleteBeatFromR2(item.blobKey);
    }
    deleteBeatItem(item.id);
  };

  return (
    <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2.5">
      {/* Vùng thả nhiều file beat */}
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
        className={`rounded-lg border border-dashed p-3 text-center cursor-pointer transition-colors ${
          dragging
            ? 'border-[#e09f3e] bg-[#e09f3e]/15 text-[#e09f3e]'
            : 'border-[#464037] bg-[#161412] hover:border-[#e09f3e]/60 text-[#a0988a]'
        }`}
      >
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
        {processing ? (
          <div className="flex flex-col items-center gap-1 py-1 text-[#e09f3e]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="font-mono text-[10px] truncate max-w-full">
              Đang phân tích: {processing}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 py-1">
            <FolderPlus className="w-4 h-4 text-[#e09f3e]" />
            <span className="font-mono text-[10px] text-[#efe9dc]">
              THẢ BEAT MP3 / WAV VÀO ĐÂY
            </span>
            <span className="font-mono text-[9px] text-[#6f685d]">
              Tự dò BPM · tách phần · lưu IndexedDB {bindings.r2 ? '+ R2' : ''}
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="p-2 rounded border border-[#d1603d]/50 bg-[#d1603d]/10 text-[10px] text-[#f2a089]">
          {error}
        </div>
      )}

      {/* Danh sách beat trong kho */}
      <div className="space-y-2">
        {beats.map((item) => {
          const isAttached = activeSong?.beat.localBlobKey === item.blobKey;
          const peaks = item.waveformPeaks?.slice(0, 64) ?? [];
          return (
            <div
              key={item.id}
              className={`rounded border p-2.5 transition-colors space-y-2 ${
                isAttached
                  ? 'border-[#e09f3e]/65 bg-[#24201b]'
                  : 'border-[#2c2822] bg-[#1c1a17] hover:border-[#464037]'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => updateBeatItem(item.id, { title: e.target.value })}
                    className="w-full bg-transparent text-xs font-medium text-[#efe9dc] focus:outline-none truncate"
                    aria-label="Tên beat"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 font-mono text-[9px] text-[#8c8477]">
                    {item.ready ? (
                      <span className="px-1 rounded bg-[#6c9a8b]/18 text-[#8fc2b1] border border-[#6c9a8b]/40">
                        SẴN SÀNG
                      </span>
                    ) : (
                      <span className="px-1 rounded bg-[#e09f3e]/12 text-[#d9ab62] border border-[#e09f3e]/35">
                        CHƯA CHỈNH
                      </span>
                    )}
                    {item.bpm && <span className="text-[#e09f3e]">{item.bpm} BPM</span>}
                    {item.musicalKey && <span>{item.musicalKey}</span>}
                    {item.durationSec != null && <span>{formatTime(item.durationSec)}</span>}
                    {item.sections && item.sections.length > 0 && (
                      <span>{item.sections.length} phần</span>
                    )}
                    <span>{formatBytes(item.sizeBytes)}</span>
                  </div>
                </div>
                <Disc3 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isAttached ? 'text-[#e09f3e]' : 'text-[#5e584e]'}`} />
              </div>

              {/* Mini waveform preview */}
              {peaks.length > 0 && (
                <div className="h-5 flex items-center gap-[1.5px] opacity-80">
                  {peaks.filter((_, idx) => idx % 2 === 0).map((p, idx) => (
                    <span
                      key={idx}
                      className={`flex-1 rounded-full ${isAttached ? 'bg-[#e09f3e]/80' : 'bg-[#a0988a]/40'}`}
                      style={{ height: `${Math.max(16, Math.round(p * 100))}%` }}
                    />
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditingBeatId(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e] font-mono text-[10px]"
                    title="Chỉnh BPM, phách 1, Intro/Verse/Hook & lưu sẵn trước khi viết"
                  >
                    <SlidersHorizontal className="w-2.5 h-2.5" />
                    Chỉnh
                  </button>
                  <button
                    onClick={() => {
                      createSongFromBeat(item.id);
                      onAttachMobile?.();
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded border border-[#3a342c] bg-[#161412] hover:border-[#6c9a8b]/60 text-[#d3cbbd] hover:text-[#8fc2b1] font-mono text-[10px]"
                    title="Tạo bài mới từ cấu trúc beat đã chỉnh sẵn"
                  >
                    <FilePlus2 className="w-2.5 h-2.5" />
                    Bài mới
                  </button>
                  <button
                    onClick={() => {
                      attachBeatToActiveSong(item.id);
                      onAttachMobile?.();
                    }}
                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded border font-mono text-[10px] transition-colors ${
                      isAttached
                        ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/20 text-[#8fc2b1]'
                        : 'border-[#332f29] bg-[#161412] hover:border-[#e09f3e]/50 text-[#a0988a] hover:text-[#efe9dc]'
                    }`}
                    title="Gắn beat này vào bài đang mở"
                  >
                    <Play className="w-2.5 h-2.5" />
                    {isAttached ? 'Dùng' : 'Gắn'}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {item.syncedToR2 ? (
                    <span className="p-1 text-[#81b29a]" title="Đã sao lưu trên Cloudflare R2">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <button
                      onClick={() => void handleUploadR2(item)}
                      disabled={uploadingId === item.id}
                      className="p-1 rounded hover:bg-[#6c9a8b]/20 text-[#8c8477] hover:text-[#81b29a] disabled:opacity-40"
                      title="Tải beat lên Cloudflare R2 (tối đa 50MB)"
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
                    className="p-1 rounded hover:bg-[#d1603d]/20 text-[#6f685d] hover:text-[#d1603d]"
                    title="Xóa beat"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {beats.length === 0 && !processing && (
          <p className="text-[11px] text-[#6f685d] text-center py-6 leading-relaxed">
            Chưa có beat nào trong kho.<br />
            Thả file MP3/WAV vào khung trên để BarLab tự nhận diện nhịp &amp; tách sẵn các phần.
          </p>
        )}
      </div>
    </div>
  );
}
