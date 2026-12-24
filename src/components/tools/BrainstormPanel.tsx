import { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Disc3, Lock, Play, Square, Timer, Unlock } from 'lucide-react';
import { MetronomeEngine } from '../../lib/audioEngine';
import { isFreestyleFriendlyBeat } from '../../lib/beatTagger';
import { loadBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';
import { CustomSelect } from '../ui/CustomSelect';
import type { PromptsData } from '../../types';

function pickRandom(arr: string[]): string {
  if (!arr.length) return '';
  return arr[Math.floor(Math.random() * arr.length)];
}

export function BrainstormPanel({
  onStartBeat,
}: {
  isPlaying?: boolean;
  onStartBeat?: () => void;
}) {
  const { songs, activeSongId, beats } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];

  const [prompts, setPrompts] = useState<PromptsData | null>(null);
  const [roll, setRoll] = useState({
    topic: '',
    perspective: '',
    flow: '',
    device: '',
    keyword: '',
  });
  const [locks, setLocks] = useState<Record<string, boolean>>({});

  // Freestyle: ưu tiên Metronome làm chủ đạo, chỉ dùng beat tag boombap / freestyle khi chọn
  const [fsMode, setFsMode] = useState<'metronome' | 'beat'>('metronome');
  const [fsBpm, setFsBpm] = useState(song?.bpm ?? 90);
  const [fsBpmDraft, setFsBpmDraft] = useState(String(song?.bpm ?? 90));
  const [fsBars, setFsBars] = useState<4 | 8>(4);
  const [fsRunning, setFsRunning] = useState(false);
  const [fsWord, setFsWord] = useState('đèn vàng');
  const [fsCountdown, setFsCountdown] = useState(0);
  const [fsBeatDot, setFsBeatDot] = useState(0);
  const [selectedFsBeatId, setSelectedFsBeatId] = useState<string>('');

  const metroRef = useRef<MetronomeEngine | null>(null);
  const fsAudioRef = useRef<HTMLAudioElement | null>(null);
  const fsAudioUrlRef = useRef<string | null>(null);

  const freestyleBeats = useMemo(
    () => beats.filter((b) => isFreestyleFriendlyBeat(b.tags, b.title)),
    [beats],
  );

  useEffect(() => {
    const engine = new MetronomeEngine();
    engine.setOnBeat((beatIdx) => {
      setFsBeatDot((beatIdx % 4) + 1);
    });
    metroRef.current = engine;
    return () => {
      engine.stop();
      fsAudioRef.current?.pause();
      if (fsAudioUrlRef.current) URL.revokeObjectURL(fsAudioUrlRef.current);
    };
  }, []);

  useEffect(() => {
    setFsBpmDraft(String(fsBpm));
    if (fsRunning && fsMode === 'metronome') {
      metroRef.current?.setBpm(fsBpm);
    }
  }, [fsBpm, fsMode, fsRunning]);

  useEffect(() => {
    if (freestyleBeats.length > 0 && !selectedFsBeatId) {
      setSelectedFsBeatId(freestyleBeats[0].id);
    }
  }, [freestyleBeats, selectedFsBeatId]);

  useEffect(() => {
    fetch('/data/prompts.json')
      .then((r) => r.json())
      .then((data: PromptsData) => {
        setPrompts(data);
        setRoll({
          topic: pickRandom(data.topics),
          perspective: pickRandom(data.perspectives),
          flow: pickRandom(data.flows),
          device: pickRandom(data.devices),
          keyword: pickRandom(data.keywords),
        });
        setFsWord(pickRandom(data.keywords));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!fsRunning || !prompts) return;
    const activeBeatBpm =
      fsMode === 'beat'
        ? freestyleBeats.find((b) => b.id === selectedFsBeatId)?.bpm ?? fsBpm
        : fsBpm;
    const cycleSec = Math.max(4, Math.round((60 / Math.max(55, activeBeatBpm)) * 4 * fsBars));
    setFsCountdown(cycleSec);
    setFsWord(pickRandom(prompts.keywords));

    const timer = window.setInterval(() => {
      setFsCountdown((prev) => {
        if (prev <= 1) {
          setFsWord(pickRandom(prompts.keywords));
          return cycleSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [fsRunning, fsBars, fsBpm, fsMode, freestyleBeats, selectedFsBeatId, prompts]);

  const spinAll = () => {
    if (!prompts) return;
    setRoll((prev) => ({
      topic: locks.topic ? prev.topic : pickRandom(prompts.topics),
      perspective: locks.perspective ? prev.perspective : pickRandom(prompts.perspectives),
      flow: locks.flow ? prev.flow : pickRandom(prompts.flows),
      device: locks.device ? prev.device : pickRandom(prompts.devices),
      keyword: locks.keyword ? prev.keyword : pickRandom(prompts.keywords),
    }));
  };

  const stopFreestyleAudio = () => {
    metroRef.current?.stop();
    setFsBeatDot(0);
    fsAudioRef.current?.pause();
    fsAudioRef.current = null;
    if (fsAudioUrlRef.current) {
      URL.revokeObjectURL(fsAudioUrlRef.current);
      fsAudioUrlRef.current = null;
    }
  };

  const handleToggleFreestyle = async () => {
    if (fsRunning) {
      stopFreestyleAudio();
      setFsRunning(false);
      return;
    }

    if (fsMode === 'beat' && selectedFsBeatId) {
      const target = freestyleBeats.find((b) => b.id === selectedFsBeatId);
      if (target) {
        const blob = await loadBlob(target.blobKey);
        if (blob) {
          const url = URL.createObjectURL(blob);
          fsAudioUrlRef.current = url;
          const audio = new Audio(url);
          audio.loop = true;
          fsAudioRef.current = audio;
          void audio.play().catch(() => undefined);
          setFsRunning(true);
          return;
        }
      }
      // Fallback sang metronome nếu không thấy file local
      if (onStartBeat) onStartBeat();
    }

    metroRef.current?.start(fsBpm);
    setFsRunning(true);
  };

  return (
    <div className="h-full overflow-y-auto p-3 space-y-4">
      {/* 1. Prompt Roulette */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#e09f3e]">
            Vòng Quay Ý Tưởng
          </h3>
          <button
            onClick={spinAll}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/15 hover:bg-[#e09f3e]/25 text-[#e09f3e] font-mono text-[10px]"
          >
            <Dices className="w-3 h-3" />
            QUAY
          </button>
        </div>

        <div className="space-y-1.5">
          {([
            ['topic', 'Chủ đề'],
            ['perspective', 'Góc nhìn'],
            ['flow', 'Flow'],
            ['device', 'Biện pháp'],
            ['keyword', 'Từ khóa'],
          ] as const).map(([key, label]) => (
            <div
              key={key}
              className="flex items-start justify-between gap-2 p-2 rounded border border-[#2c2822] bg-[#161412]"
            >
              <div className="min-w-0">
                <div className="font-mono text-[9px] uppercase tracking-wider text-[#6f685d]">
                  {label}
                </div>
                <div className="text-xs text-[#efe9dc] mt-0.5 leading-snug">
                  {roll[key] || '...'}
                </div>
              </div>
              <button
                onClick={() => setLocks((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={`p-1 rounded shrink-0 ${
                  locks[key] ? 'text-[#e09f3e]' : 'text-[#5e584e] hover:text-[#a0988a]'
                }`}
                title={locks[key] ? 'Bỏ khóa' : 'Giữ lại mục này'}
              >
                {locks[key] ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Freestyle Studio (Metronome chủ đạo + lọc beat #boombap/#freestyle) */}
      <section className="p-3 rounded-lg border border-[#332f29] bg-[#161412] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#8fc2b1] uppercase tracking-wider">
            <Timer className="w-3.5 h-3.5" />
            Freestyle
          </div>
          <div className="flex items-center gap-1">
            {([4, 8] as const).map((b) => (
              <button
                key={b}
                onClick={() => setFsBars(b)}
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                  fsBars === b
                    ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1]'
                    : 'border-[#2c2822] text-[#8c8477]'
                }`}
              >
                {b} bar
              </button>
            ))}
          </div>
        </div>

        {/* Chuyển nguồn: Metronome (mặc định) | Beat #boombap/#freestyle */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#141311] border border-[#2c2822] font-mono text-[10px]">
          <button
            onClick={() => {
              if (fsRunning) {
                stopFreestyleAudio();
                setFsRunning(false);
              }
              setFsMode('metronome');
            }}
            className={`py-1 rounded transition-colors ${
              fsMode === 'metronome'
                ? 'bg-[#25221d] text-[#8fc2b1]'
                : 'text-[#8c8477] hover:text-[#efe9dc]'
            }`}
          >
            Metronome
          </button>
          <button
            onClick={() => {
              if (fsRunning) {
                stopFreestyleAudio();
                setFsRunning(false);
              }
              setFsMode('beat');
            }}
            className={`py-1 rounded transition-colors ${
              fsMode === 'beat'
                ? 'bg-[#25221d] text-[#e09f3e]'
                : 'text-[#8c8477] hover:text-[#efe9dc]'
            }`}
          >
            Beat ({freestyleBeats.length})
          </button>
        </div>

        {fsMode === 'metronome' ? (
          <div className="space-y-2 px-0.5">
            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4].map((dot) => (
                  <span
                    key={dot}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      fsRunning && fsBeatDot === dot
                        ? dot === 1
                          ? 'bg-[#e2a241]'
                          : 'bg-[#8fc2b1]'
                        : 'bg-[#2f2b25]'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setFsBpm((v) => Math.max(50, v - 5))}
                  className="px-1.5 py-0.5 rounded-md border border-[#322d26] bg-[#141310] text-[#aba293] hover:text-[#f3ede0]"
                  title="Giảm 5 BPM"
                >
                  -5
                </button>
                <div className="inline-flex items-center rounded-md border border-[#38322a] bg-[#141310] px-1.5 py-0.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={fsBpmDraft}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                      setFsBpmDraft(raw);
                      const parsed = parseInt(raw, 10);
                      if (!Number.isNaN(parsed) && parsed >= 50 && parsed <= 220) {
                        setFsBpm(parsed);
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(fsBpmDraft, 10);
                      if (Number.isNaN(parsed)) {
                        setFsBpmDraft(String(fsBpm));
                      } else {
                        const clamped = Math.max(50, Math.min(220, parsed));
                        setFsBpm(clamped);
                        setFsBpmDraft(String(clamped));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="w-9 bg-transparent text-center text-[#e2a241] font-semibold focus:outline-none"
                    aria-label="Freestyle BPM"
                  />
                  <span className="text-[9px] text-[#756d61]">BPM</span>
                </div>
                <button
                  onClick={() => setFsBpm((v) => Math.min(220, v + 5))}
                  className="px-1.5 py-0.5 rounded-md border border-[#322d26] bg-[#141310] text-[#aba293] hover:text-[#f3ede0]"
                  title="Tăng 5 BPM"
                >
                  +5
                </button>
              </div>
            </div>

            {/* Preset tốc độ rap phổ biến */}
            <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
              {[80, 90, 100, 120, 140].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setFsBpm(preset)}
                  className={`flex-1 py-0.5 rounded border transition-colors ${
                    fsBpm === preset
                      ? 'border-[#e2a241]/60 bg-[#e2a241]/15 text-[#f0be71]'
                      : 'border-[#2c2822] bg-[#141310] text-[#8c8477] hover:text-[#f3ede0]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        ) : freestyleBeats.length > 0 ? (
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[#e2a241] shrink-0" />
            <CustomSelect
              size="xs"
              value={selectedFsBeatId}
              onChange={setSelectedFsBeatId}
              className="flex-1 min-w-0"
              ariaLabel="Chọn beat freestyle"
              options={freestyleBeats.map((b) => ({
                value: b.id,
                label: b.title,
                meta: b.bpm ? `${b.bpm} BPM` : undefined,
              }))}
            />
          </div>
        ) : (
          <p className="text-[10px] text-[#8c8477] leading-relaxed">
            Chưa có beat gắn tag <span className="text-[#e09f3e]">#boombap</span> / <span className="text-[#e09f3e]">#freestyle</span> / <span className="text-[#e09f3e]">#jazz</span> trong Kho Beat.
          </p>
        )}

        <div className="py-4 px-2 rounded bg-[#141311] border border-[#2c2822] text-center">
          <div className="font-mono text-[10px] text-[#6f685d] mb-1">
            {fsRunning ? `ĐỔI TỪ SAU ${fsCountdown}s` : 'TỪ KHÓA THỬ THÁCH'}
          </div>
          <div className="text-xl font-semibold tracking-wide text-[#efe9dc]">{fsWord}</div>
        </div>

        <button
          onClick={() => void handleToggleFreestyle()}
          className={`w-full py-2 rounded font-mono text-xs border flex items-center justify-center gap-1.5 transition-colors ${
            fsRunning
              ? 'border-[#d1603d]/60 bg-[#d1603d]/15 text-[#f2a089]'
              : 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1] hover:bg-[#6c9a8b]/25'
          }`}
        >
          {fsRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {fsRunning
            ? 'DỪNG FREESTYLE'
            : fsMode === 'metronome'
              ? `BẮT ĐẦU (${fsBpm} BPM)`
              : 'BẮT ĐẦU VỚI BEAT'}
        </button>
      </section>
    </div>
  );
}
