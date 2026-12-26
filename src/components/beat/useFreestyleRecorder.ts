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
  const recWallStartMsRef = useRef(0);
  const recVoiceOffsetSecRef = useRef(0);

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

  // Track manual beat seeks during active recording so playback jumps to where the user actually started rapping
  useEffect(() => {
    if (!recording || beat.kind !== 'local') return;
    const audio = audioRef.current;
    if (!audio) return;

    let lastTime = audio.currentTime;
    const handleTimeUpdate = () => {
      lastTime = audio.currentTime;
    };
    const handleSeeked = () => {
      const targetSec = audio.currentTime;
      const isLoopActive =
        beat.loopStartSec != null &&
        beat.loopEndSec != null &&
        beat.loopEndSec > beat.loopStartSec + 0.15;
      const isLoopWrap =
        isLoopActive &&
        Math.abs(targetSec - beat.loopStartSec!) <= 0.15 &&
        lastTime >= beat.loopEndSec! - 0.5;
      lastTime = targetSec;
      if (isLoopWrap) return;

      const roundedSec = Math.round(targetSec * 100) / 100;
      recStartSecRef.current = roundedSec;
      recVoiceOffsetSecRef.current = Math.max(0, (Date.now() - recWallStartMsRef.current) / 1000);
      setRecStartSec(roundedSec);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('seeked', handleSeeked);
    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('seeked', handleSeeked);
    };
  }, [audioRef, beat.kind, beat.loopEndSec, beat.loopStartSec, recording]);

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
      const startSyncedPlayback = () => {
        if (voiceAudioRef.current !== voiceAudio) return;

        const hasBeatSync = memo.beatStartSec != null && beat.kind === 'local' && Boolean(localUrl) && audioRef.current;
        if (hasBeatSync && audioRef.current) {
          audioRef.current.currentTime = memo.beatStartSec!;
          audioRef.current.volume = isRoom ? 0 : soloVoice ? 0 : 0.6;
          if (audioRef.current.paused) {
            void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
          }
        }

        void voiceAudio.play().catch(() => {
          if (voiceAudioRef.current === voiceAudio) {
            stopMemoPlayback();
          }
        });
      };

      voiceAudio.onended = () => {
        stopMemoPlayback();
      };
      voiceAudio.onerror = () => {
        stopMemoPlayback();
        setRecError('Không phát được đoạn freestyle này.');
      };

      if (trim > 0) {
        let started = false;
        let fallbackTimer: number | null = null;
        const clearFallback = () => {
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
        };
        const launchOnce = () => {
          if (started) return;
          started = true;
          clearFallback();
          startSyncedPlayback();
        };
        const seekAndWait = () => {
          if (voiceAudioRef.current !== voiceAudio) {
            clearFallback();
            return;
          }
          if (Number.isFinite(voiceAudio.duration) && trim >= voiceAudio.duration) {
            launchOnce();
            return;
          }
          clearFallback();
          voiceAudio.addEventListener('seeked', launchOnce, { once: true });
          // Chrome .webm blobs with Infinity duration may not fire seeked reliably
          fallbackTimer = window.setTimeout(launchOnce, 350);
          try {
            voiceAudio.currentTime = trim;
          } catch {
            launchOnce();
          }
        };

        if (voiceAudio.readyState >= 1) {
          seekAndWait();
        } else {
          voiceAudio.addEventListener('loadedmetadata', seekAndWait, { once: true });
          fallbackTimer = window.setTimeout(launchOnce, 1200);
          voiceAudio.load();
        }
      } else {
        startSyncedPlayback();
      }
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
        recWallStartMsRef.current = Date.now();
        recVoiceOffsetSecRef.current = 0;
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
      const voiceOffsetSec = recVoiceOffsetSecRef.current;
      const effectiveDurationMs = Math.max(400, Math.round(result.durationMs - voiceOffsetSec * 1000));
      const beatStartSec = recStartSecRef.current;
      const beatEndSec = Math.max(beatStartSec + 0.5, Math.round((beatStartSec + effectiveDurationMs / 1000) * 100) / 100);
      const usingPhone = Boolean(externalStream && externalStream.getAudioTracks().some((t) => t.readyState === 'live'));
      const latencySec = usingPhone ? externalLatencyMs / 1000 : 0;
      const trimOffsetSec = Math.round((voiceOffsetSec + latencySec) * 1000) / 1000;
      const id = `${usingPhone ? 'live' : 'free'}_${Date.now()}`;
      const key = `${id}.webm`;
      await saveBlob(key, result.blob);
      const meta: VoiceMemoMeta = {
        id,
        key,
        songId: songId ?? 'default',
        label: usingPhone
          ? `Mic ĐT @ ${formatTime(beatStartSec)}`
          : beat.kind === 'local'
            ? `Freestyle @ ${formatTime(beatStartSec)}`
            : `Freestyle #${memos.length + 1}`,
        takeTag: 'Rough',
        note: usingPhone ? `Thu trực tiếp từ ĐT (bù trễ ${externalLatencyMs}ms)` : undefined,
        durationMs: effectiveDurationMs,
        contentType: result.mimeType,
        createdAt: new Date().toISOString(),
        syncedToR2: false,
        beatStartSec: beat.kind === 'local' ? beatStartSec : undefined,
        beatEndSec: beat.kind === 'local' ? beatEndSec : undefined,
        beatBlobKey: beat.kind === 'local' ? beat.localBlobKey : undefined,
        starred: false,
        trimOffsetSec,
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
