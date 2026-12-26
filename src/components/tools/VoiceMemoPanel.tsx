import { useEffect, useRef, useState } from 'react';
import { Check, CloudUpload, Heart, Mic, Play, Square, Trash2 } from 'lucide-react';
import { VoiceRecorder, formatTime } from '../../lib/audioEngine';
import { resumeLivePhoneMicAudio, useLivePhoneMic } from '../../lib/livePhoneMic';
import { deleteBlob, loadBlob, saveBlob } from '../../lib/storage';
import { uploadMemoToR2 } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';
import { CustomSelect } from '../ui/CustomSelect';
import type { VoiceMemoMeta } from '../../types';

const TAKE_TAGS: Array<NonNullable<VoiceMemoMeta['takeTag']>> = [
  'Take A',
  'Take B',
  'Take C',
  'Rough',
  'Final',
];

export function VoiceMemoPanel() {
  const {
    songs,
    activeSongId,
    memos,
    addMemo,
    updateMemo,
    markMemoSynced,
    deleteMemo,
    requestPlayMemo,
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
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [selectedTakeTag, setSelectedTakeTag] = useState<NonNullable<VoiceMemoMeta['takeTag']>>('Take A');
  const [noteDraft, setNoteDraft] = useState('');
  const [starredOnly, setStarredOnly] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const livePhone = useLivePhoneMic();
  const usingPhoneMic = Boolean(
    livePhone.connected && livePhone.stream && livePhone.stream.getAudioTracks().some((t) => t.readyState === 'live'),
  );

  const songMemos = memos.filter((m) => m.songId === activeSong?.id);
  const visibleMemos = starredOnly ? songMemos.filter((m) => m.starred) : songMemos;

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
        if (usingPhoneMic) {
          await resumeLivePhoneMicAudio();
          await rec.start(livePhone.stream!);
        } else {
          await rec.start();
        }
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
      const id = `demo_${Date.now()}`;
      const key = `${id}.webm`;
      await saveBlob(key, result.blob);
      const blkLabel = activeSong?.blocks.find((b) => b.id === selectedBlockId)?.label;
      const meta: VoiceMemoMeta = {
        id,
        key,
        songId: activeSong?.id ?? 'default',
        blockId: selectedBlockId || undefined,
        label: blkLabel
          ? `${blkLabel} · ${selectedTakeTag}`
          : usingPhoneMic
            ? `Mic ĐT · ${selectedTakeTag} #${songMemos.length + 1}`
            : `${selectedTakeTag} #${songMemos.length + 1}`,
        takeTag: selectedTakeTag,
        note: noteDraft.trim() || (usingPhoneMic ? `Thu từ Mic ĐT Live (bù trễ ${livePhone.latencyMs}ms)` : ''),
        durationMs: result.durationMs,
        contentType: result.mimeType,
        createdAt: new Date().toISOString(),
        syncedToR2: false,
        trimOffsetSec: usingPhoneMic ? Math.round((livePhone.latencyMs / 1000) * 1000) / 1000 : 0,
        isRoomTake: usingPhoneMic,
      };
      addMemo(meta);
      setNoteDraft('');
    } catch (err) {
      setRecording(false);
      setError(err instanceof Error ? err.message : 'Lỗi khi lưu bản demo.');
    }
  };

  const handlePlay = async (meta: VoiceMemoMeta) => {
    setError(null);
    if (meta.beatStartSec != null) {
      requestPlayMemo(meta.id);
      return;
    }
    if (playingId === meta.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    const blob = await loadBlob(meta.key);
    if (!blob) {
      setError('Không tìm thấy file demo cục bộ (có thể thu trên máy khác).');
      return;
    }
    const url = URL.createObjectURL(blob);
    audioRef.current?.pause();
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
      {/* Khu thu Demo theo Block + Take A/B/C/Rough/Final */}
      <div className="p-3 rounded-lg border border-[#332f29] bg-[#161412] space-y-2.5">
        <div className="font-mono text-[10px] text-[#e09f3e] uppercase tracking-wider flex items-center justify-between">
          <span>Kho Demo · {songMemos.length} bản</span>
          <span
            className={
              usingPhoneMic
                ? 'inline-flex items-center gap-1 text-[#8fc2b1]'
                : 'text-[#6f685d]'
            }
          >
            {usingPhoneMic && <span className="w-1.5 h-1.5 rounded-full bg-[#81b29a] animate-pulse" />}
            {usingPhoneMic ? 'MIC ĐT LIVE' : bindings.r2 ? 'R2 ON' : 'LOCAL'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <CustomSelect
            size="xs"
            value={selectedBlockId}
            onChange={setSelectedBlockId}
            className="w-full"
            ariaLabel="Chọn Block cho bản demo"
            options={[
              { value: '', label: 'Toàn bài' },
              ...(activeSong?.blocks.map((b) => ({ value: b.id, label: b.label })) ?? []),
            ]}
          />
          <CustomSelect
            size="xs"
            value={selectedTakeTag}
            onChange={(v) => setSelectedTakeTag(v as NonNullable<VoiceMemoMeta['takeTag']>)}
            className="w-full"
            ariaLabel="Chọn nhãn Take"
            options={TAKE_TAGS.map((t) => ({ value: t, label: t }))}
          />
        </div>

        <input
          type="text"
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="Ghi chú take (vd: nhấn phách 4 chậm hơn)..."
          className="w-full px-2 py-1 rounded bg-[#141311] border border-[#2c2822] text-[11px] text-[#efe9dc] placeholder:text-[#5e584e]"
        />

        <button
          onClick={() => void handleToggleRecord()}
          className={`w-full py-2 rounded border font-mono text-xs flex items-center justify-center gap-2 transition-colors ${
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
              {usingPhoneMic ? `THU ${selectedTakeTag.toUpperCase()} · MIC ĐT` : `THU ${selectedTakeTag.toUpperCase()}`}
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="p-2 rounded border border-[#d1603d]/50 bg-[#d1603d]/10 text-[11px] text-[#f2a089]">
          {error}
        </div>
      )}

      <div className="flex items-center gap-1.5 font-mono text-[10px]">
        <button
          onClick={() => setStarredOnly(false)}
          className={`px-2 py-0.5 rounded border transition-colors ${
            !starredOnly
              ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#f0be71]'
              : 'border-[#2c2822] text-[#8c8477] hover:text-[#efe9dc]'
          }`}
        >
          Tất cả ({songMemos.length})
        </button>
        <button
          onClick={() => setStarredOnly(true)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border transition-colors ${
            starredOnly
              ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#f0be71]'
              : 'border-[#2c2822] text-[#8c8477] hover:text-[#efe9dc]'
          }`}
        >
          <Heart className="w-2.5 h-2.5 fill-current" />
          Nền tảng ({songMemos.filter((m) => m.starred).length})
        </button>
      </div>

      <div className="space-y-2">
        {visibleMemos.map((meta) => (
          <div
            key={meta.id}
            className="rounded-lg border border-[#2c2822] bg-[#1c1a17] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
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
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-[#efe9dc] truncate">{meta.label}</span>
                    {meta.takeTag === 'Final' && (
                      <span className="px-1 rounded bg-[#6c9a8b]/20 text-[#8fc2b1] font-mono text-[8px] border border-[#6c9a8b]/40">
                        FINAL
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-[#8c8477] flex items-center gap-1.5">
                    <span>{formatTime(meta.durationMs / 1000)}</span>
                    {meta.beatStartSec != null && (
                      <span className="px-1 rounded bg-[#23201c] border border-[#3a342c] text-[#e09f3e] text-[9px]">
                        @ {formatTime(meta.beatStartSec)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => updateMemo(meta.id, { starred: !meta.starred })}
                  className={`p-1 rounded transition-colors ${
                    meta.starred ? 'text-[#f0be71]' : 'text-[#6f685d] hover:text-[#f0be71]'
                  }`}
                  title="Đánh dấu đoạn nền tảng để phát triển thành lời/melody"
                >
                  <Heart className={`w-3.5 h-3.5 ${meta.starred ? 'fill-current' : ''}`} />
                </button>
                {meta.syncedToR2 ? (
                  <span className="p-1 text-[#81b29a]" title="Đã đồng bộ R2">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <button
                    onClick={() => void handleUploadR2(meta)}
                    disabled={uploadingId === meta.id}
                    className="p-1 rounded hover:bg-[#6c9a8b]/20 text-[#8c8477] hover:text-[#81b29a] disabled:opacity-40"
                    title="Tải bản demo lên Cloudflare R2"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => void handleDelete(meta)}
                  className="p-1 rounded hover:bg-[#d1603d]/20 text-[#6f685d] hover:text-[#d1603d]"
                  title="Xóa bản demo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {meta.note && <p className="text-[11px] text-[#a0988a] italic pl-9">{meta.note}</p>}
            <div className="flex items-center gap-1 pl-9">
              {TAKE_TAGS.map((tag) => (
                <button
                  key={tag}
                  onClick={() => updateMemo(meta.id, { takeTag: tag })}
                  className={`px-1 py-0.5 rounded font-mono text-[8px] border ${
                    meta.takeTag === tag
                      ? 'border-[#e09f3e]/50 bg-[#e09f3e]/15 text-[#e09f3e]'
                      : 'border-transparent text-[#6f685d] hover:text-[#a0988a]'
                  }`}
                >
                  {tag.replace('Take ', 'T')}
                </button>
              ))}
            </div>
          </div>
        ))}

        {visibleMemos.length === 0 && (
          <p className="text-xs text-[#6f685d] text-center py-6">
            {starredOnly
              ? 'Chưa có đoạn nào được thả tim.'
              : 'Chưa có bản demo nào cho bài này.'}
          </p>
        )}
      </div>
    </div>
  );
}
