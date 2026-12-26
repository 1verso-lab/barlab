import { useCallback, useEffect, useRef, useState } from 'react';
import { detectSyncBeepFromBlob, playSyncBeep } from '../../lib/acousticSync';
import { formatTime } from '../../lib/audioEngine';
import { saveBlob } from '../../lib/storage';
import type { BeatConfig, VoiceMemoMeta } from '../../types';

interface RemotePocketTake {
  id: string;
  key: string;
  label: string;
  beatStartSec: number;
  durationMs: number;
  contentType: string;
  starred: boolean;
  createdAt: string;
}

interface RemotePocketSession {
  token: string;
  songId: string;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  beatStartSec: number;
  command: 'idle' | 'arm' | 'stop';
  commandNonce: number;
  phoneConnectedAt: number | null;
  takes: RemotePocketTake[];
}

interface UsePocketMicSyncParams {
  songId: string | undefined;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  beat: BeatConfig;
  currentTime: number;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  localUrl: string | null;
  setIsPlaying: (v: boolean) => void;
  addMemo: (memo: VoiceMemoMeta) => void;
  onTakeSynced?: () => void;
}

export function usePocketMicSync({
  songId,
  songTitle,
  bpm,
  beatsPerBar,
  beat,
  currentTime,
  audioRef,
  localUrl,
  setIsPlaying,
  addMemo,
  onTakeSynced,
}: UsePocketMicSyncParams) {
  const [modalOpen, setModalOpen] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [isArmedRecording, setIsArmedRecording] = useState(false);
  const [creating, setCreating] = useState(false);
  const [syncedCount, setSyncedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const importedTakeIdsRef = useRef<Set<string>>(new Set());

  const createSession = useCallback(async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/pocket/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          songId: songId ?? 'default',
          songTitle,
          bpm,
          beatsPerBar,
          beatStartSec: Math.round(currentTime * 100) / 100,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; session?: RemotePocketSession };
      if (!res.ok || !data.ok || !data.session) {
        setError(data.error || 'Không tạo được phiên Mic ĐT.');
        return;
      }
      importedTakeIdsRef.current.clear();
      setSessionToken(data.session.token);
      setSyncedCount(0);
      setPhoneConnected(false);
    } catch {
      setError('Lỗi mạng khi tạo phiên Mic ĐT.');
    } finally {
      setCreating(false);
    }
  }, [beatsPerBar, bpm, currentTime, songId, songTitle]);

  const toggleArmRecord = useCallback(async () => {
    if (!sessionToken) return;
    setError(null);

    if (isArmedRecording) {
      // Stop PC beat & tell phone to stop and upload immediately
      audioRef.current?.pause();
      setIsPlaying(false);
      setIsArmedRecording(false);
      await fetch(`/api/pocket/session?token=${encodeURIComponent(sessionToken)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'stop', commandNonce: Date.now() }),
      }).catch(() => undefined);
      return;
    }

    const startSec = beat.kind === 'local' && audioRef.current ? audioRef.current.currentTime : 0;
    try {
      await fetch(`/api/pocket/session?token=${encodeURIComponent(sessionToken)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: 'arm',
          commandNonce: Date.now(),
          beatStartSec: Math.round(startSec * 100) / 100,
          bpm,
          beatsPerBar,
          songTitle,
        }),
      });
      setIsArmedRecording(true);

      // Give phone mic ~350ms to open, emit acoustic sync beep, then start PC speaker beat
      window.setTimeout(() => {
        void playSyncBeep().then(() => {
          if (beat.kind === 'local' && localUrl && audioRef.current) {
            audioRef.current.currentTime = startSec;
            audioRef.current.volume = 1;
            void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
          }
        });
      }, 350);
    } catch {
      setError('Không gửi được lệnh thu tới điện thoại.');
    }
  }, [audioRef, beat.kind, beatsPerBar, bpm, isArmedRecording, localUrl, sessionToken, setIsPlaying, songTitle]);

  // Background poller: stays active even when modal is closed so takes appear live on waveform
  useEffect(() => {
    if (!sessionToken) return;
    let active = true;

    const poll = async () => {
      try {
        const res = await fetch(
          `/api/pocket/session?token=${encodeURIComponent(sessionToken)}&role=pc`,
          { cache: 'no-store' },
        );
        if (!active || !res.ok) return;
        const data = (await res.json()) as { ok?: boolean; session?: RemotePocketSession };
        if (!data.ok || !data.session) return;
        const s = data.session;

        const isOnline = Boolean(s.phoneConnectedAt && Date.now() - s.phoneConnectedAt < 25_000);
        setPhoneConnected(isOnline);

        for (const take of s.takes) {
          if (importedTakeIdsRef.current.has(take.id)) continue;
          importedTakeIdsRef.current.add(take.id);

          const audioRes = await fetch(
            `/api/pocket/audio?token=${encodeURIComponent(sessionToken)}&key=${encodeURIComponent(take.key)}`,
          );
          if (!audioRes.ok) continue;
          const blob = await audioRes.blob();
          const localKey = `${take.id}.webm`;
          await saveBlob(localKey, blob);

          // Acoustic sync: detect exact end of the 2600 Hz beep inside the phone recording
          const sync = await detectSyncBeepFromBlob(blob);
          const effectiveDurSec = Math.max(0.5, take.durationMs / 1000 - sync.offsetSec);
          const beatEndSec = Math.round((take.beatStartSec + effectiveDurSec) * 100) / 100;

          const memo: VoiceMemoMeta = {
            id: take.id,
            key: localKey,
            songId: songId ?? s.songId,
            label: sync.found
              ? `Mic ĐT @ ${formatTime(take.beatStartSec)} ✓`
              : take.label,
            takeTag: 'Rough',
            note: sync.found
              ? `Tự cắt trễ ${Math.round(sync.offsetSec * 1000)}ms (đồng bộ tiếng tích)`
              : 'Thu phòng qua loa PC',
            durationMs: Math.round(effectiveDurSec * 1000),
            contentType: take.contentType,
            createdAt: take.createdAt,
            syncedToR2: true,
            beatStartSec: take.beatStartSec,
            beatEndSec,
            beatBlobKey: beat.localBlobKey,
            starred: take.starred,
            trimOffsetSec: sync.found ? sync.offsetSec : 0,
            isRoomTake: true,
          };
          addMemo(memo);
          setSyncedCount((c) => c + 1);
          onTakeSynced?.();
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void poll();
    const id = window.setInterval(() => void poll(), 1800);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [addMemo, beat.localBlobKey, onTakeSynced, sessionToken, songId]);

  return {
    modalOpen,
    setModalOpen,
    sessionToken,
    phoneConnected,
    isArmedRecording,
    creating,
    syncedCount,
    error,
    createSession,
    toggleArmRecord,
  };
}
