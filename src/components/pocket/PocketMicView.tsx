import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Moon, Radio, Square } from 'lucide-react';

interface PocketRtcDesc {
  type: 'offer' | 'answer';
  sdp: string;
}

interface PocketRtcCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

interface PocketSessionInfo {
  token: string;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  webrtc?: {
    answer?: PocketRtcDesc;
    pcCandidates: PocketRtcCandidate[];
    offerId?: number;
  };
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

function createSilentWavBlobUrl(): string {
  // Tiny 1-second silent 8kHz mono PCM WAV to keep mobile audio session alive in background
  const sampleRate = 8000;
  const numSamples = sampleRate;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

export function PocketMicView({ token }: { token: string }) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const keepAliveAudioRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const unlockTimerRef = useRef<number | null>(null);

  const [session, setSession] = useState<PocketSessionInfo | null>(null);
  const [live, setLive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [rtcState, setRtcState] = useState<RTCPeerConnectionState>('new');
  const [micLevel, setMicLevel] = useState(0);
  const [blackout, setBlackout] = useState(false);
  const [unlockTaps, setUnlockTaps] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const REQUIRED_UNLOCK_TAPS = 5;

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> } };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Ignore if unsupported
    }
  }, []);

  const enterBlackout = useCallback(() => {
    void acquireWakeLock();
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setUnlockTaps(0);
    setBlackout(true);
  }, [acquireWakeLock]);

  const exitBlackout = useCallback(() => {
    if (unlockTimerRef.current !== null) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    setUnlockTaps(0);
    setBlackout(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }, []);

  const stopLive = useCallback(() => {
    if (unlockTimerRef.current !== null) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
    }
    if (keepAliveAudioRef.current) {
      keepAliveAudioRef.current.pause();
      keepAliveAudioRef.current = null;
    }
    if (keepAliveUrlRef.current) {
      URL.revokeObjectURL(keepAliveUrlRef.current);
      keepAliveUrlRef.current = null;
    }
    setLive(false);
    setConnecting(false);
    setBlackout(false);
    setMicLevel(0);
    setRtcState('closed');
  }, []);

  useEffect(() => stopLive, [stopLive]);

  // Re-acquire Wake Lock when returning to tab while live
  useEffect(() => {
    if (!live) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [acquireWakeLock, live]);

  // Fetch initial session metadata
  useEffect(() => {
    void fetch(`/api/pocket/session?token=${encodeURIComponent(token)}&role=phone`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; session?: PocketSessionInfo } | null) => {
        if (data?.ok && data.session) setSession(data.session);
        else setError('Phiên kết nối không tồn tại hoặc đã hết hạn. Hãy quét mã QR mới trên PC.');
      })
      .catch(() => setError('Không kết nối được tới server.'));
  }, [token]);

  const startLive = async () => {
    setError(null);
    setConnecting(true);
    try {
      // Raw uncompressed mic signal (no echo cancellation / AGC pumping on vocals)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      // Keep screen awake + silent audio session so mobile OS doesn't suspend mic
      await acquireWakeLock();
      try {
        const silentUrl = createSilentWavBlobUrl();
        keepAliveUrlRef.current = silentUrl;
        const keepEl = new Audio(silentUrl);
        keepEl.loop = true;
        keepEl.volume = 0.01;
        keepAliveAudioRef.current = keepEl;
        void keepEl.play().catch(() => undefined);
        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: 'BarLab Live Mic',
            artist: session?.songTitle || 'Đang truyền trực tiếp tới PC',
          });
        }
      } catch {
        // Non-fatal
      }

      // Local VU meter
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        audioCtxRef.current = ctx;
        meterTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(buf);
          let peak = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = Math.abs(buf[i] - 128) / 128;
            if (v > peak) peak = v;
          }
          setMicLevel(Math.min(1, peak * 2.2));
        }, 85);
      } catch {
        // Non-fatal
      }

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;
      pc.onconnectionstatechange = () => {
        setRtcState(pc.connectionState);
        if (pc.connectionState === 'connected') {
          setConnecting(false);
        }
      };

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      // Attach ICE listener BEFORE setLocalDescription so local LAN candidates are never lost
      const iceCollector = startIceCollector(pc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const candidates = await iceCollector.waitDone(1500);
      const offerId = Date.now();

      const sigRes = await fetch(`/api/pocket/signal?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'phone',
          reset: true,
          offerId,
          offer: { type: 'offer', sdp: pc.localDescription?.sdp || offer.sdp || '' },
          candidates,
        }),
      });
      if (!sigRes.ok) {
        throw new Error('Không gửi được tín hiệu kết nối tới PC.');
      }
      setLive(true);

      // Poll for PC answer
      let answered = false;
      for (let attempt = 0; attempt < 40 && !answered; attempt++) {
        await new Promise((r) => window.setTimeout(r, 900));
        if (!pcRef.current || pcRef.current !== pc) return;
        const res = await fetch(`/api/pocket/session?token=${encodeURIComponent(token)}&role=phone`, {
          cache: 'no-store',
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { ok?: boolean; session?: PocketSessionInfo };
        const rtc = data.session?.webrtc;
        if (rtc?.offerId === offerId && rtc.answer?.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(rtc.answer));
          for (const cand of rtc.pcCandidates ?? []) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // Ignore late/unsupported ICE candidates
            }
          }
          answered = true;
        }
      }
      if (!answered) {
        setError('PC chưa phản hồi — hãy kiểm tra cửa sổ BarLab trên máy tính vẫn mở.');
        setConnecting(false);
      }
    } catch (err) {
      stopLive();
      setError(err instanceof Error ? err.message : 'Không mở được micro điện thoại.');
    }
  };

  if (blackout) {
    const remaining = Math.max(0, REQUIRED_UNLOCK_TAPS - unlockTaps);
    return (
      <div
        className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center gap-4 select-none touch-none"
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          const next = unlockTaps + 1;
          if (unlockTimerRef.current !== null) {
            window.clearTimeout(unlockTimerRef.current);
            unlockTimerRef.current = null;
          }
          if (next >= REQUIRED_UNLOCK_TAPS) {
            exitBlackout();
            return;
          }
          setUnlockTaps(next);
          unlockTimerRef.current = window.setTimeout(() => {
            setUnlockTaps(0);
            unlockTimerRef.current = null;
          }, 1800);
        }}
      >
        <span className="w-2 h-2 rounded-full bg-[#d1603d]/65 animate-pulse" />
        {unlockTaps > 0 && (
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: REQUIRED_UNLOCK_TAPS }, (_, i) => (
                <span
                  key={i}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    i < unlockTaps ? 'bg-[#e09f3e]/80' : 'bg-[#2a2520]'
                  }`}
                />
              ))}
            </div>
            <p className="font-mono text-[10px] text-[#4c453d]">
              Chạm thêm {remaining} lần để mở khóa
            </p>
          </div>
        )}
      </div>
    );
  }

  const isConnected = rtcState === 'connected';

  return (
    <div className="min-h-dvh w-full studio-grid-bg bg-[#12110f] text-[#efe9dc] flex flex-col items-center justify-between px-5 py-8">
      <header className="w-full max-w-sm text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 font-mono text-[10px] text-[#8fc2b1] uppercase tracking-wider">
          <Radio className="w-3 h-3" />
          BarLab Live Mic (P2P)
        </div>
        <h1 className="font-display text-2xl font-semibold text-[#f3ede0] truncate">
          {session?.songTitle || 'Đang kết nối PC...'}
        </h1>
        {session && (
          <p className="font-mono text-xs text-[#a0988a]">
            {session.bpm} BPM · {session.beatsPerBar}/4
          </p>
        )}
      </header>

      <main className="w-full max-w-sm flex flex-col items-center gap-5 my-6">
        <button
          onClick={() => {
            if (live || connecting) stopLive();
            else void startLive();
          }}
          className={`w-44 h-44 rounded-full border-2 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 ${
            isConnected
              ? 'border-[#6c9a8b] bg-[#6c9a8b]/22 text-[#9fd1be] shadow-[0_0_48px_rgba(108,154,139,0.4)]'
              : connecting
                ? 'border-[#e09f3e]/60 bg-[#23201c] text-[#f0be71]'
                : 'border-[#e09f3e]/75 bg-[#1e1b17] text-[#f0be71] shadow-[0_0_32px_rgba(224,159,62,0.18)]'
          }`}
        >
          {connecting ? (
            <>
              <Loader2 className="w-10 h-10 animate-spin" />
              <span className="font-mono text-xs">ĐANG NỐI PC...</span>
            </>
          ) : isConnected ? (
            <>
              <Mic className="w-11 h-11" />
              <span className="font-mono text-xs font-semibold">● ĐANG LIVE</span>
              <span className="font-mono text-[10px] opacity-80">Bấm để tắt</span>
            </>
          ) : live ? (
            <>
              <Square className="w-8 h-8" />
              <span className="font-mono text-xs">DỪNG MIC</span>
            </>
          ) : (
            <>
              <Mic className="w-11 h-11" />
              <span className="font-mono text-xs font-semibold">MỞ MICRO LIVE</span>
            </>
          )}
        </button>

        {/* VU meter */}
        {live && (
          <div className="w-full max-w-[240px] space-y-1.5">
            <div className="h-2.5 rounded-full bg-[#1c1a17] border border-[#332f29] overflow-hidden">
              <div
                className="h-full transition-all duration-75 rounded-full"
                style={{
                  width: `${Math.max(4, Math.round(micLevel * 100))}%`,
                  backgroundColor: micLevel > 0.85 ? '#d1603d' : micLevel > 0.4 ? '#e09f3e' : '#81b29a',
                }}
              />
            </div>
            <p className="text-center font-mono text-[10px] text-[#8c8477]">
              {isConnected ? 'PC đang nhận mic 100% — bấm REC ngay trên PC!' : 'Đang bắt tay Wi-Fi nội bộ với PC...'}
            </p>
          </div>
        )}

        {live && (
          <button
            onClick={enterBlackout}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#3a342c] bg-[#191714] hover:border-[#e09f3e]/50 text-[#d3cbbd] font-mono text-xs"
          >
            <Moon className="w-4 h-4 text-[#e09f3e]" />
            Tối màn hình (Giữ mic 100%)
          </button>
        )}

        {error && (
          <div className="w-full p-3 rounded-xl border border-[#d1603d]/55 bg-[#d1603d]/12 text-[#f2a089] text-xs">
            {error}
          </div>
        )}
      </main>

      <footer className="w-full max-w-sm text-center font-mono text-[10px] text-[#8c8477] space-y-1">
        <p>Đặt điện thoại gần miệng, bật &quot;Tối màn hình&quot; để không bị ngắt mic.</p>
        <p>Mọi thao tác bấm REC / dừng / nghe lại làm trực tiếp trên PC.</p>
      </footer>
    </div>
  );
}
