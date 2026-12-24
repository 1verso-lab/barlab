import { useEffect, useRef, useState } from 'react';
import { CloudUpload, Mic, Play, Square, Trash2, Check } from 'lucide-react';
import { VoiceRecorder, formatTime } from '../../lib/audioEngine';
import { deleteBlob, loadBlob, saveBlob } from '../../lib/storage';
import { uploadMemoToR2 } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';
import type { VoiceMemoMeta } from '../../types';

export function VoiceMemoPanel() {
  const {
    songs,
    activeSongId,
    memos,
    addMemo,
    markMemoSynced,
    deleteMemo,
    user,
    bindings,
    setAuthModalOpen,
  } = useBarLabStore();
  const activeSong = songs.find((s) => s.id === activeSongId) ?? songs[0];

  const recorderRef = useRef<VoiceRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const songMemos = memos.filter((m) => m.songId === activeSong?.id);

  useEffect(() => {
    if (!recording) return;
    setElapsedSec(0);
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const handleToggleRecord = async () => {
    setError(null);
    if (!recording) {
      try {
        const rec = new VoiceRecorder();
        await rec.start();
        recorderRef.current = rec;
        setRecording(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không truy cập được micro.');
      }
      return;
    }

    try {
      const rec = recorderRef.current;
      if (!rec) return;
      const result = await rec.stop();
      setRecording(false);
      const id = `memo_${Date.now()}`;
      const key = `${id}.webm`;
      await saveBlob(key, result.blob);
      const meta: VoiceMemoMeta = {
        id,
        key,
        songId: activeSong?.id ?? 'default',
        label: `Take nháp ${songMemos.length + 1}`,
        durationMs: result.durationMs,
        contentType: result.mimeType,
        createdAt: new Date().toISOString(),
        syncedToR2: false,
      };
      addMemo(meta);
    } catch (err) {
      setRecording(false);
      setError(err instanceof Error ? err.message : 'Lỗi khi lưu bản ghi.');
    }
  };

  const handlePlay = async (meta: VoiceMemoMeta) => {
    setError(null);
    if (playingId === meta.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    const blob = await loadBlob(meta.key);
    if (!blob) {
      setError('Không tìm thấy file audio cục bộ (có thể đã ghi trên thiết bị khác).');
      return;
    }
    const url = URL.createObjectURL(blob);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingId(meta.id);
    audio.onended = () => {
      setPlayingId(null);
      URL.revokeObjectURL(url);
    };
    void audio.play();
  };

  const handleUploadR2 = async (meta: VoiceMemoMeta) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setError(null);
    setUploadingId(meta.id);
    const blob = await loadBlob(meta.key);
    if (!blob) {
      setUploadingId(null);
      setError('Không tìm thấy file audio trong trình duyệt.');
      return;
    }
    const res = await uploadMemoToR2(meta, blob);
    setUploadingId(null);
    if (!res.ok) {
      setError(res.error || 'Chưa đồng bộ được lên R2.');
      return;
    }
    markMemoSynced(meta.id);
  };

  const handleDelete = async (meta: VoiceMemoMeta) => {
    if (playingId === meta.id) {
      audioRef.current?.pause();
      setPlayingId(null);
    }
    await deleteBlob(meta.key).catch(() => undefined);
    deleteMemo(meta.id);
  };

  return (
    <div className="h-full overflow-y-auto p-3 space-y-3">
      <div className="p-3 rounded border border-[#332f29] bg-[#161412] space-y-2.5 text-center">
        <div className="font-mono text-[10px] text-[#8c8477] uppercase tracking-wider">
          Ghi âm nháp cho: <span className="text-[#efe9dc]">{activeSong?.title}</span>
        </div>

        <button
          onClick={() => void handleToggleRecord()}
          className={`w-full py-2.5 rounded border font-mono text-xs flex items-center justify-center gap-2 transition-colors ${
            recording
              ? 'border-[#d1603d] bg-[#d1603d]/20 text-[#f2a089]'
              : 'border-[#464037] bg-[#211e1a] hover:border-[#d1603d]/70 text-[#efe9dc]'
          }`}
        >
          {recording ? (
            <>
              <span className="w-2 h-2 rounded-full bg-[#d1603d] animate-rec" />
              <Square className="w-3.5 h-3.5" />
              DỪNG ({formatTime(elapsedSec)})
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 text-[#d1603d]" />
              BẮT ĐẦU THU NHÁP
            </>
          )}
        </button>

        <div className="font-mono text-[9px] text-[#6f685d]">
          Lưu tức thì trong IndexedDB {bindings.r2 ? '· R2 Cloud sẵn sàng' : '· (R2 chưa gắn binding)'}
        </div>
      </div>

      {error && (
        <div className="p-2 rounded border border-[#d1603d]/50 bg-[#d1603d]/10 text-[11px] text-[#f2a089]">
          {error}
        </div>
      )}

      <div className="space-y-2">
        {songMemos.map((meta) => (
          <div
            key={meta.id}
            className="flex items-center justify-between gap-2 p-2.5 rounded border border-[#2c2822] bg-[#1c1a17]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => void handlePlay(meta)}
                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                  playingId === meta.id
                    ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#e09f3e]'
                    : 'border-[#3a342c] bg-[#141311] text-[#efe9dc] hover:border-[#e09f3e]/60'
                }`}
              >
                {playingId === meta.id ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
              </button>
              <div className="min-w-0">
                <div className="text-xs text-[#efe9dc] truncate">{meta.label}</div>
                <div className="font-mono text-[10px] text-[#8c8477]">
                  {formatTime(meta.durationMs / 1000)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {meta.syncedToR2 ? (
                <span className="p-1 text-[#81b29a]" title="Đã đồng bộ R2">
                  <Check className="w-3.5 h-3.5" />
                </span>
              ) : (
                <button
                  onClick={() => void handleUploadR2(meta)}
                  disabled={uploadingId === meta.id}
                  className="p-1 rounded hover:bg-[#6c9a8b]/20 text-[#8c8477] hover:text-[#81b29a] disabled:opacity-40"
                  title="Tải bản ghi lên Cloudflare R2"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => void handleDelete(meta)}
                className="p-1 rounded hover:bg-[#d1603d]/20 text-[#6f685d] hover:text-[#d1603d]"
                title="Xóa bản ghi"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}

        {songMemos.length === 0 && (
          <p className="text-xs text-[#6f685d] text-center py-6">
            Chưa có bản ghi nháp nào cho bài này.
          </p>
        )}
      </div>
    </div>
  );
}
