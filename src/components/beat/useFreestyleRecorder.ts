import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime, VoiceRecorder } from '../../lib/audioEngine';
import { resumeLivePhoneMicAudio } from '../../lib/livePhoneMic';
import { loadBlob, saveBlob } from '../../lib/storage';
import type { BeatConfig, VoiceMemoMeta } from '../../types';

interface UseFreestyleRecorderParams {
  songId: string | undefined;
  beat: BeatConfig;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  localUrl: string | null;
  setIsPlaying: (v: boolean) => void;
  memos: VoiceMemoMeta[];
  addMemo: (memo: VoiceMemoMeta) => void;
  memoPlayRequest: { memoId: string; nonce: number } | null;
  clearMemoPlayRequest: () => void;
  externalStream?: MediaStream | null;
  externalLatencyMs?: number;
}

export function useFreestyleRecorder({
  songId,
  beat,
  audioRef,
  localUrl,
  setIsPlaying,
  memos,
  addMemo,
  memoPlayRequest,
  clearMemoPlayRequest,
  externalStream,
  externalLatencyMs = 60,
}: UseFreestyleRecorderParams) {
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceUrlRef = useRef<string | null>(null);
  const recStartSecRef = useRef(0);

  const [recording, setRecording] = useState(false);
  const [recStartSec, setRecStartSec] = useState(0);
  const [recElapsedSec, setRecElapsedSec] = useState(0);
  const [playingMemoId, setPlayingMemoId] = useState<string | null>(null);
  const [soloVoice, setSoloVoice] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const activeMemoIsRoomRef = useRef(false);

  useEffect(() => {
    if (!recording) return;
    setRecElapsedSec(0);
    const id = window.setInterval(() => setRecElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const stopMemoPlayback = useCallback(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }
    if (voiceUrlRef.current) {
      URL.revokeObjectURL(voiceUrlRef.current);
      voiceUrlRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.volume = 1;
    }
    setPlayingMemoId(null);
  }, [audioRef]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recorderRef.current?.cleanup();
      stopMemoPlayback();
    };
  }, [stopMemoPlayback]);

  // Keep beat volume synced with soloVoice toggle during playback
  useEffect(() => {
    if (playingMemoId && audioRef.current) {
      if (activeMemoIsRoomRef.current) {
        // Room take already includes PC speaker bleed: soloVoice=true means pure room take, false mixes faint PC beat
        audioRef.current.volume = soloVoice ? 0 : 0.45;
      } else {
        audioRef.current.volume = soloVoice ? 0 : 0.6;
      }
    }
  }, [playingMemoId, soloVoice, audioRef]);

  const playMemoWithBeat = useCallback(
    async (memo: VoiceMemoMeta) => {
      setRecError(null);
      if (playingMemoId === memo.id) {
        stopMemoPlayback();
        return;
      }
      stopMemoPlayback();

      const blob = await loadBlob(memo.key);
      if (!blob) {
        setRecError('Không tìm thấy file freestyle trên máy này.');
        return;
      }

      const url = URL.createObjectURL(blob);
      voiceUrlRef.current = url;
      const voiceAudio = new Audio(url);
      voiceAudioRef.current = voiceAudio;
      const isRoom = Boolean(memo.isRoomTake);
      activeMemoIsRoomRef.current = isRoom;
      if (isRoom) setSoloVoice(true);
      setPlayingMemoId(memo.id);

      const trim = Math.max(0, memo.trimOffsetSec ?? 0);
      if (trim > 0) {
        voiceAudio.addEventListener(
          'loadedmetadata',
          () => {
            if (trim < (voiceAudio.duration || Infinity)) {
              voiceAudio.currentTime = trim;
            }
          },
          { once: true },
        );
      }

      const hasBeatSync = memo.beatStartSec != null && beat.kind === 'local' && Boolean(localUrl) && audioRef.current;
      if (hasBeatSync && audioRef.current) {
        audioRef.current.currentTime = memo.beatStartSec!;
        audioRef.current.volume = isRoom ? 0 : soloVoice ? 0 : 0.6;
        if (audioRef.current.paused) {
          void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
        }
      }

      voiceAudio.onended = () => {
        stopMemoPlayback();
      };
      voiceAudio.onerror = () => {
        stopMemoPlayback();
        setRecError('Không phát được đoạn freestyle này.');
      };
      void voiceAudio.play().catch(() => {
        stopMemoPlayback();
      });
    },
    [audioRef, beat.kind, localUrl, playingMemoId, setIsPlaying, soloVoice, stopMemoPlayback],
  );

  // Listen to external play requests from VoiceMemoPanel
  useEffect(() => {
    if (!memoPlayRequest) return;
    const target = memos.find((m) => m.id === memoPlayRequest.memoId);
    clearMemoPlayRequest();
    if (target) {
      void playMemoWithBeat(target);
    }
  }, [clearMemoPlayRequest, memoPlayRequest, memos, playMemoWithBeat]);

  const toggleFreestyleRec = useCallback(async () => {
    setRecError(null);
    if (!recording) {
      stopMemoPlayback();
      const rec = new VoiceRecorder();
      const usingPhone = Boolean(externalStream && externalStream.getAudioTracks().some((t) => t.readyState === 'live'));
      if (usingPhone) {
        await resumeLivePhoneMicAudio();
      }
      try {
        await rec.start(usingPhone ? externalStream! : undefined);
        recorderRef.current = rec;
        const startSec = beat.kind === 'local' && audioRef.current ? audioRef.current.currentTime : 0;
        recStartSecRef.current = Math.round(startSec * 100) / 100;
        setRecStartSec(recStartSecRef.current);
        setRecording(true);
        if (beat.kind === 'local' && localUrl && audioRef.current && audioRef.current.paused) {
          void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
        }
      } catch (err) {
        setRecError(err instanceof Error ? err.message : 'Không truy cập được micro.');
      }
      return;
    }

    try {
      const rec = recorderRef.current;
      if (!rec) return;
      const result = await rec.stop();
      setRecording(false);
      const startSec = recStartSecRef.current;
      const liveEnd = beat.kind === 'local' && audioRef.current ? audioRef.current.currentTime : startSec + result.durationMs / 1000;
      const endSec = Math.max(startSec + 0.5, Math.round(liveEnd * 100) / 100);
      const usingPhone = Boolean(externalStream && externalStream.getAudioTracks().some((t) => t.readyState === 'live'));
      const id = `${usingPhone ? 'live' : 'free'}_${Date.now()}`;
      const key = `${id}.webm`;
      await saveBlob(key, result.blob);
      const meta: VoiceMemoMeta = {
        id,
        key,
        songId: songId ?? 'default',
        label: usingPhone
          ? `Mic ĐT @ ${formatTime(startSec)}`
          : beat.kind === 'local'
            ? `Freestyle @ ${formatTime(startSec)}`
            : `Freestyle #${memos.length + 1}`,
        takeTag: 'Rough',
        note: usingPhone ? `Thu trực tiếp từ ĐT (bù trễ ${externalLatencyMs}ms)` : undefined,
        durationMs: result.durationMs,
        contentType: result.mimeType,
        createdAt: new Date().toISOString(),
        syncedToR2: false,
        beatStartSec: beat.kind === 'local' ? startSec : undefined,
        beatEndSec: beat.kind === 'local' ? endSec : undefined,
        beatBlobKey: beat.kind === 'local' ? beat.localBlobKey : undefined,
        starred: false,
        trimOffsetSec: usingPhone ? Math.round((externalLatencyMs / 1000) * 1000) / 1000 : 0,
        isRoomTake: usingPhone,
      };
      addMemo(meta);
    } catch (err) {
      setRecording(false);
      setRecError(err instanceof Error ? err.message : 'Lỗi khi lưu freestyle.');
    }
  }, [addMemo, audioRef, beat.kind, beat.localBlobKey, externalLatencyMs, externalStream, localUrl, memos.length, recording, setIsPlaying, songId, stopMemoPlayback]);

  return {
    recording,
    recStartSec,
    recElapsedSec,
    playingMemoId,
    soloVoice,
    setSoloVoice,
    recError,
    toggleFreestyleRec,
    playMemoWithBeat,
    stopMemoPlayback,
  };
}
