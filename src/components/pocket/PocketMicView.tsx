import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Heart, Loader2, Mic, Radio, Square } from 'lucide-react';
import { formatTime, VoiceRecorder } from '../../lib/audioEngine';

interface PocketSessionInfo {
  token: string;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  beatStartSec: number;
  command: 'idle' | 'arm' | 'stop';
  commandNonce: number;
  takes: Array<{ id: string; label: string; durationMs: number; beatStartSec: number; starred: boolean }>;
}

export function PocketMicView({ token }: { token: string }) {
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const lastNonceRef = useRef<number>(0);
  const recordingRef = useRef(false);
  const beatStartRef = useRef(0);
  const starredRef = useRef(false);

  const [session, setSession] = useState<PocketSessionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [micReady, setMicReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [starred, setStarred] = useState(false);
  const [lastUploadedMsg, setLastUploadedMsg] = useState<string | null>(null);

  recordingRef.current = recording;
  starredRef.current = starred;

  useEffect(() => {
    if (!recording) return;
    setElapsedSec(0);
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const startRecording = useCallback(async (beatStartSec: number) => {
    if (recordingRef.current) return;
    setError(null);
    setLastUploadedMsg(null);
    try {
      const rec = new VoiceRecorder();
      await rec.start();
      recorderRef.current = rec;
      beatStartRef.current = beatStartSec;
      setMicReady(true);
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không mở được micro điện thoại (kiểm tra quyền mic).');
    }
  }, []);

  const stopAndUpload = useCallback(async () => {
    if (!recordingRef.current || !recorderRef.current) return;
    setRecording(false);
    setUploading(true);
    setError(null);
    try {
      const result = await recorderRef.current.stop();
      const params = new URLSearchParams({
        token,
        beatStartSec: String(Math.round(beatStartRef.current * 100) / 100),
        durationMs: String(result.durationMs),
        starred: starredRef.current ? '1' : '0',
        label: `Mic ĐT @ ${formatTime(beatStartRef.current)}`,
      });
      const res = await fetch(`/api/pocket/upload?${params.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': result.mimeType || 'audio/webm' },
        body: result.blob,
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; take?: { label: string } };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Tải bản thu lên thất bại.');
      } else {
        setLastUploadedMsg(`Đã gửi "${data.take?.label || 'bản thu'}" lên Waveform PC!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi dừng & gửi bản thu.');
    } finally {
      setUploading(false);
    }
  }, [token]);

  const handleEnableMic = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hãy cho phép quyền Micro trên trình duyệt điện thoại.');
    }
  };

  // Poll session & react to PC remote arm/stop commands
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/pocket/session?token=${encodeURIComponent(token)}&role=phone`, {
          cache: 'no-store',
        });
        if (!active) return;
        if (!res.ok) {
          setError('Phiên kết nối đã hết hạn. Hãy quét mã QR mới trên PC.');
          return;
        }
        const data = (await res.json()) as { ok?: boolean; session?: PocketSessionInfo };
        if (!data.ok || !data.session) return;
        const s = data.session;
        setSession(s);

        if (s.commandNonce && s.commandNonce !== lastNonceRef.current) {
          lastNonceRef.current = s.commandNonce;
          if (s.command === 'arm' && !recordingRef.current) {
            void startRecording(s.beatStartSec);
          } else if (s.command === 'stop' && recordingRef.current) {
            void stopAndUpload();
          }
        }
      } catch {
        // Ignore transient mobile network blips
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 1200);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [token, startRecording, stopAndUpload]);

  return (
    <div className="min-h-dvh w-full studio-grid-bg bg-[#12110f] text-[#efe9dc] flex flex-col items-center justify-between px-5 py-8">
      <header className="w-full max-w-sm text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 font-mono text-[10px] text-[#8fc2b1] uppercase tracking-wider">
          <Radio className="w-3 h-3" />
          BarLab Pocket Mic
        </div>
        <h1 className="font-display text-2xl font-semibold text-[#f3ede0] truncate">
          {session?.songTitle || 'Đang kết nối PC...'}
        </h1>
        {session && (
          <p className="font-mono text-xs text-[#a0988a]">
            {session.bpm} BPM · {session.beatsPerBar}/4 · Mốc {formatTime(session.beatStartSec)}
          </p>
        )}
      </header>

      <main className="w-full max-w-sm flex flex-col items-center gap-6 my-6">
        {!micReady && !recording && (
          <button
            onClick={() => void handleEnableMic()}
            className="w-full py-3 rounded-xl border border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#f0be71] font-mono text-xs flex items-center justify-center gap-2"
          >
            <Mic className="w-4 h-4" />
            Bật Micro để PC tự điều khiển
          </button>
        )}

        <button
          onClick={() => {
            if (recording) void stopAndUpload();
            else void startRecording(session?.beatStartSec ?? 0);
          }}
          disabled={uploading}
          className={`w-44 h-44 rounded-full border-2 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 ${
            recording
              ? 'border-[#e05b3f] bg-[#d1603d]/25 text-[#f7c0b0] shadow-[0_0_48px_rgba(209,96,61,0.4)]'
              : uploading
                ? 'border-[#464037] bg-[#1c1a17] text-[#a0988a]'
                : 'border-[#e09f3e]/75 bg-[#1e1b17] text-[#f0be71] shadow-[0_0_32px_rgba(224,159,62,0.18)]'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-10 h-10 animate-spin" />
              <span className="font-mono text-xs">ĐANG GỬI...</span>
            </>
          ) : recording ? (
            <>
              <Square className="w-10 h-10 fill-current" />
              <span className="font-mono text-lg font-semibold">{formatTime(elapsedSec)}</span>
              <span className="font-mono text-[10px] opacity-80">BẤM ĐỂ DỪNG</span>
            </>
          ) : (
            <>
              <Mic className="w-11 h-11" />
              <span className="font-mono text-sm font-semibold">THU NGAY</span>
            </>
          )}
        </button>

        <button
          onClick={() => setStarred((v) => !v)}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border font-mono text-xs transition-colors ${
            starred
              ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#f0be71]'
              : 'border-[#332f29] bg-[#191714] text-[#a0988a]'
          }`}
        >
          <Heart className={`w-4 h-4 ${starred ? 'fill-current' : ''}`} />
          {starred ? 'Đang đánh dấu Nền tảng ♥' : 'Đánh dấu Nền tảng'}
        </button>

        {lastUploadedMsg && (
          <div className="w-full p-3 rounded-xl border border-[#6c9a8b]/50 bg-[#6c9a8b]/12 text-[#9fd1be] text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{lastUploadedMsg}</span>
          </div>
        )}

        {error && (
          <div className="w-full p-3 rounded-xl border border-[#d1603d]/55 bg-[#d1603d]/12 text-[#f2a089] text-xs">
            {error}
          </div>
        )}
      </main>

      <footer className="w-full max-w-sm text-center font-mono text-[10px] text-[#8c8477] space-y-1">
        <p>Đặt điện thoại gần bạn &amp; để PC phát tiếng &quot;tích&quot; + beat ra loa.</p>
        <p>Bấm dừng là tự cắt trễ Wi-Fi và hiện thẳng lên Waveform PC.</p>
        {session && session.takes.length > 0 && (
          <p className="text-[#8fc2b1] pt-1">Đã gửi {session.takes.length} bản thu trong phiên này</p>
        )}
      </footer>
    </div>
  );
}
