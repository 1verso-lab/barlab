export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private timerId: number | null = null;
  private beatIndex = 0;
  private bpm = 92;
  private running = false;
  private onBeat?: (beatIndex: number, barCount: number) => void;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  triggerClick(accent: boolean) {
    this.playClick(accent);
  }

  private playClick(accent: boolean) {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      // Âm woodblock/rimshot retro ấm áp
      osc.frequency.setValueAtTime(accent ? 980 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(accent ? 360 : 240, now + 0.04);

      gain.gain.setValueAtTime(accent ? 0.18 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  setBpm(bpm: number) {
    const safe = Math.max(50, Math.min(200, Math.round(bpm)));
    this.bpm = safe;
    if (this.running) {
      this.restartInterval();
    }
  }

  setOnBeat(cb?: (beatIndex: number, barCount: number) => void) {
    this.onBeat = cb;
  }

  private restartInterval() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
    }
    const intervalMs = Math.max(250, Math.round((60 / this.bpm) * 1000));
    this.timerId = window.setInterval(() => {
      const currentBeat = this.beatIndex;
      const barCount = Math.floor(currentBeat / 4) + 1;
      const isDownbeat = currentBeat % 4 === 0;
      this.playClick(isDownbeat);
      this.onBeat?.(currentBeat, barCount);
      this.beatIndex += 1;
    }, intervalMs);
  }

  start(bpm: number) {
    this.bpm = Math.max(50, Math.min(200, Math.round(bpm)));
    this.beatIndex = 0;
    this.running = true;
    this.playClick(true);
    this.onBeat?.(0, 1);
    this.beatIndex = 1;
    this.restartInterval();
  }

  stop() {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  isRunning() {
    return this.running;
  }
}

export function extractYouTubeId(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').slice(0, 11);
      return id.length === 11 ? id : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && v.length === 11) return v;
      const embedMatch = u.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch) return embedMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

export interface RecordedAudio {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export class VoiceRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private ownsStream = false;
  private chunks: BlobPart[] = [];
  private startedAt = 0;

  async start(externalStream?: MediaStream): Promise<void> {
    if (externalStream) {
      this.stream = externalStream;
      this.ownsStream = false;
    } else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Trình duyệt không hỗ trợ ghi âm micro.');
      }
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.ownsStream = true;
    }
    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const supported = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
    this.recorder = supported
      ? new MediaRecorder(this.stream, { mimeType: supported })
      : new MediaRecorder(this.stream);
    this.chunks = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };
    this.startedAt = Date.now();
    this.recorder.start();
  }

  stop(): Promise<RecordedAudio> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        reject(new Error('Không có phiên ghi âm nào đang chạy.'));
        return;
      }
      const activeRecorder = this.recorder;
      activeRecorder.onstop = () => {
        const mimeType = activeRecorder.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type: mimeType });
        const durationMs = Math.max(0, Date.now() - this.startedAt);
        this.cleanup();
        resolve({ blob, mimeType, durationMs });
      };
      activeRecorder.stop();
    });
  }

  cleanup() {
    if (this.ownsStream) {
      this.stream?.getTracks().forEach((t) => t.stop());
    }
    this.stream = null;
    this.ownsStream = false;
    this.recorder = null;
    this.chunks = [];
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
