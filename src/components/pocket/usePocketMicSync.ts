import { useCallback, useEffect, useRef, useState } from 'react';
import { setLivePhoneMic } from '../../lib/livePhoneMic';

interface PocketRtcDesc {
  type: 'offer' | 'answer';
  sdp: string;
}

interface PocketRtcCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

interface RemotePocketSession {
  token: string;
  songId: string;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  phoneConnectedAt: number | null;
  webrtc?: {
    offer?: PocketRtcDesc;
    answer?: PocketRtcDesc;
    phoneCandidates: PocketRtcCandidate[];
    pcCandidates: PocketRtcCandidate[];
    offerId?: number;
    updatedAt: number;
  };
}

interface UsePocketMicSyncParams {
  songId: string | undefined;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  currentTime: number;
}

function startIceCollector(pc: RTCPeerConnection) {
  const collected: PocketRtcCandidate[] = [];
  const onCand = (e: RTCPeerConnectionIceEvent) => {
    if (e.candidate) {
      collected.push({
        candidate: e.candidate.candidate,
        sdpMid: e.candidate.sdpMid,
        sdpMLineIndex: e.candidate.sdpMLineIndex,
      });
    }
  };
  pc.addEventListener('icecandidate', onCand);

  const waitDone = (timeoutMs = 1500): Promise<PocketRtcCandidate[]> =>
    new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icecandidate', onCand);
        resolve(collected);
        return;
      }
      const finish = () => {
        window.clearTimeout(timer);
        pc.removeEventListener('icecandidate', onCand);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve(collected);
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') finish();
      };
      const timer = window.setTimeout(finish, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onState);
    });

  return { waitDone };
}

export function usePocketMicSync({
  songId,
  songTitle,
  bpm,
  beatsPerBar,
  currentTime,
}: UsePocketMicSyncParams) {
  const [modalOpen, setModalOpen] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [rtcState, setRtcState] = useState<RTCPeerConnectionState>('new');
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [latencyMs, setLatencyMs] = useState(60);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const hiddenAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const lastOfferIdRef = useRef<number | null>(null);
  const handlingOfferRef = useRef(false);

  const phoneConnected = rtcState === 'connected' && Boolean(remoteStream);

  const cleanupPeer = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (hiddenAudioRef.current) {
      hiddenAudioRef.current.srcObject = null;
      hiddenAudioRef.current.remove();
      hiddenAudioRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setRemoteStream(null);
    setMicLevel(0);
    setRtcState('closed');
    setLivePhoneMic({ stream: null, connected: false, audioCtx: null });
  }, []);

  useEffect(() => {
    setLivePhoneMic({ latencyMs });
  }, [latencyMs]);

  useEffect(() => cleanupPeer, [cleanupPeer]);

  const attachMeterAndKeepPull = useCallback((stream: MediaStream) => {
    // Hidden muted <audio> ensures Chromium continuously pulls remote WebRTC audio frames
    if (hiddenAudioRef.current) {
      hiddenAudioRef.current.remove();
    }
    const audioEl = document.createElement('audio');
    audioEl.srcObject = stream;
    audioEl.muted = true;
    audioEl.autoplay = true;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);
    hiddenAudioRef.current = audioEl;
    void audioEl.play().catch(() => undefined);

    if (meterTimerRef.current !== null) window.clearInterval(meterTimerRef.current);
    if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => undefined);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);

      // Route remote WebRTC audio into MediaStreamDestination so Chrome MediaRecorder always captures frames
      const dest = ctx.createMediaStreamDestination();
      src.connect(dest);

      audioCtxRef.current = ctx;
      setRemoteStream(dest.stream);
      setLivePhoneMic({ stream: dest.stream, connected: true, audioCtx: ctx });

      const data = new Uint8Array(analyser.frequencyBinCount);
      meterTimerRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = Math.abs(data[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setMicLevel(Math.min(1, peak * 2.2));
      }, 85);
    } catch {
      // Fallback to raw remote stream if AudioContext fails
      setRemoteStream(stream);
      setLivePhoneMic({ stream, connected: true, audioCtx: null });
    }
  }, []);

  const createSession = useCallback(async () => {
    setCreating(true);
    setError(null);
    cleanupPeer();
    lastOfferIdRef.current = null;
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
      setSessionToken(data.session.token);
      setRtcState('new');
    } catch {
      setError('Lỗi mạng khi tạo phiên Mic ĐT.');
    } finally {
      setCreating(false);
    }
  }, [beatsPerBar, bpm, cleanupPeer, currentTime, songId, songTitle]);

  const disconnectPhone = useCallback(() => {
    cleanupPeer();
    lastOfferIdRef.current = null;
  }, [cleanupPeer]);

  // Signaling poller: negotiates WebRTC P2P offer -> answer over KV
  useEffect(() => {
    if (!sessionToken) return;
    let active = true;

    const poll = async () => {
      if (!active || handlingOfferRef.current) return;
      try {
        const res = await fetch(
          `/api/pocket/session?token=${encodeURIComponent(sessionToken)}&role=pc`,
          { cache: 'no-store' },
        );
        if (!active || !res.ok) return;
        const data = (await res.json()) as { ok?: boolean; session?: RemotePocketSession };
        const rtc = data.session?.webrtc;
        if (!rtc?.offer?.sdp) return;

        const offerId = rtc.offerId ?? rtc.updatedAt;
        if (lastOfferIdRef.current === offerId) return;

        handlingOfferRef.current = true;
        lastOfferIdRef.current = offerId;
        cleanupPeer();
        setRtcState('connecting');
        setError(null);

        const pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });
        pcRef.current = pc;

        pc.onconnectionstatechange = () => {
          if (!active) return;
          setRtcState(pc.connectionState);
          if (pc.connectionState === 'connected') {
            setLivePhoneMic({ connected: true });
          } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
            setMicLevel(0);
            setLivePhoneMic({ connected: false });
          }
        };

        pc.ontrack = (ev) => {
          if (!active) return;
          const stream = ev.streams[0] ?? new MediaStream([ev.track]);
          attachMeterAndKeepPull(stream);
        };

        await pc.setRemoteDescription(new RTCSessionDescription(rtc.offer));
        for (const cand of rtc.phoneCandidates ?? []) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // Ignore late/unsupported ICE candidates
          }
        }

        // Attach ICE listener BEFORE setLocalDescription so local LAN candidates are never lost
        const iceCollector = startIceCollector(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const candidates = await iceCollector.waitDone(1500);

        await fetch(`/api/pocket/signal?token=${encodeURIComponent(sessionToken)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: 'pc',
            answer: { type: 'answer', sdp: pc.localDescription?.sdp || answer.sdp || '' },
            candidates,
          }),
        });
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Lỗi kết nối WebRTC.');
          setRtcState('failed');
        }
      } finally {
        handlingOfferRef.current = false;
      }
    };

    void poll();
    const intervalMs = phoneConnected ? 5000 : 1200;
    const id = window.setInterval(() => void poll(), intervalMs);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [attachMeterAndKeepPull, cleanupPeer, phoneConnected, sessionToken]);

  return {
    modalOpen,
    setModalOpen,
    sessionToken,
    phoneConnected,
    rtcState,
    remoteStream,
    micLevel,
    latencyMs,
    setLatencyMs,
    creating,
    error,
    createSession,
    disconnectPhone,
  };
}
