import { useEffect, useState } from 'react';
import { Dices, Disc3, Lock, Play, Square, Timer, Unlock } from 'lucide-react';
import type { PromptsData } from '../../types';
import { useBarLabStore } from '../../store/useBarLabStore';

function pickRandom(arr: string[]): string {
  if (!arr.length) return '';
  return arr[Math.floor(Math.random() * arr.length)];
}

export function BrainstormPanel({
  isPlaying,
  onStartBeat,
}: {
  isPlaying?: boolean;
  onStartBeat?: () => void;
}) {
  const { songs, activeSongId, setBeatPickerOpen } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const bpm = song?.bpm ?? 92;
  const hasLocalBeat = song?.beat.kind === 'local';

  const [prompts, setPrompts] = useState<PromptsData | null>(null);
  const [roll, setRoll] = useState({
    topic: '',
    perspective: '',
    flow: '',
    device: '',
    keyword: '',
  });
  const [locks, setLocks] = useState<Record<string, boolean>>({});

  // Freestyle Timer (tự chạy kèm beat/metronome)
  const [fsRunning, setFsRunning] = useState(false);
  const [fsBars, setFsBars] = useState<4 | 8>(4);
  const [fsWord, setFsWord] = useState('đèn vàng');
  const [fsCountdown, setFsCountdown] = useState(0);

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
    const cycleSec = Math.max(4, Math.round((60 / Math.max(55, bpm)) * 4 * fsBars));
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
  }, [fsRunning, fsBars, bpm, prompts]);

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

  const handleToggleFreestyle = () => {
    if (!fsRunning) {
      // Tự bật beat (hoặc metronome nếu chưa gắn beat) để freestyle đúng nhịp
      if (!isPlaying && onStartBeat) {
        onStartBeat();
      }
      setFsRunning(true);
    } else {
      setFsRunning(false);
    }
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

      {/* 2. Freestyle Timer (tự phát kèm beat / metronome) */}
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

        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#8c8477]">
          <span className="truncate flex items-center gap-1">
            <Disc3 className={`w-3 h-3 text-[#e09f3e] shrink-0 ${isPlaying ? 'animate-reel' : ''}`} />
            {hasLocalBeat ? song.beat.label : `Metronome ${bpm} BPM`}
          </span>
          <button
            onClick={() => setBeatPickerOpen(true)}
            className="text-[#e09f3e] hover:underline shrink-0"
          >
            {hasLocalBeat ? 'Đổi' : 'Chọn beat'}
          </button>
        </div>

        <div className="py-4 px-2 rounded bg-[#141311] border border-[#2c2822] text-center">
          <div className="font-mono text-[10px] text-[#6f685d] mb-1">
            {fsRunning ? `ĐỔI TỪ SAU ${fsCountdown}s · ${bpm} BPM` : 'TỪ KHÓA THỬ THÁCH'}
          </div>
          <div className="text-xl font-semibold tracking-wide text-[#efe9dc]">{fsWord}</div>
        </div>

        <button
          onClick={handleToggleFreestyle}
          className={`w-full py-2 rounded font-mono text-xs border flex items-center justify-center gap-1.5 transition-colors ${
            fsRunning
              ? 'border-[#d1603d]/60 bg-[#d1603d]/15 text-[#f2a089]'
              : 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1] hover:bg-[#6c9a8b]/25'
          }`}
        >
          {fsRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {fsRunning ? 'DỪNG FREESTYLE' : 'BẮT ĐẦU (CÙNG BEAT)'}
        </button>
      </section>
    </div>
  );
}
