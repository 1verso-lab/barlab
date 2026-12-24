import { useEffect, useState } from 'react';
import { Dices, Lock, Sparkles, Timer, Unlock, Play, Square } from 'lucide-react';
import type { PromptsData } from '../../types';
import { useBarLabStore } from '../../store/useBarLabStore';
import { askAiAssist } from '../../lib/sync';

function pickRandom(arr: string[]): string {
  if (!arr.length) return '';
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildLocalFallbackSuggestions(prompt: string, mode: string, tone: string): string {
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const last = words.slice(-2).join(' ') || prompt.trim();
  if (mode === 'wordplay') {
    return [
      `• Chơi nghĩa đối lập quanh "${last}" (bên ngoài ồn ào / bên trong im ắng).`,
      `• Dùng ẩn dụ thiết bị cũ (băng từ, loa rè, tần số, đồng hồ đứng kim) để tả "${last}".`,
      `• Đảo vị trí chủ–vị để tạo bất ngờ cuối câu theo tone ${tone}.`,
      `• Ghép 1 từ tiếng Anh ngắn cuối câu để mở rộng chuỗi đa vần.`,
    ].join('\n');
  }
  if (mode === 'rhyme_pairs') {
    return [
      `• Gợi ý hướng đa vần cho "${last}": giữ nguyên nguyên âm cuối, đổi phụ âm đầu để tạo cặp 2–3 tiếng.`,
      `• Thử tách "${last}" sang tab "Tìm Vần" → chế độ "Đa vần" để lấy danh sách từ khớp ngay.`,
    ].join('\n');
  }
  return [
    `• Câu 1 (thiết lập hình ảnh): Đặt "${last}" vào một khung cảnh cụ thể (giờ đêm, ánh đèn, âm thanh nền).`,
    `• Câu 2 (bẻ lái cảm xúc): Đối chiếu thực tế với kỳ vọng theo tone ${tone}.`,
    `• Câu 3 (giữ nhịp): Rút gọn âm tiết bằng số âm câu trước để ăn khớp snare phách 2 & 4.`,
    `• Câu 4 (chốt ý): Nhắc lại từ khóa ở đầu bar 1 để tạo callback.`,
  ].join('\n');
}

export function BrainstormPanel() {
  const { songs, activeSongId, bindings, addPunchline } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const bpm = song?.bpm ?? 92;

  const [prompts, setPrompts] = useState<PromptsData | null>(null);
  const [roll, setRoll] = useState({
    topic: '',
    perspective: '',
    flow: '',
    device: '',
    keyword: '',
  });
  const [locks, setLocks] = useState<Record<string, boolean>>({});

  // Freestyle Timer
  const [fsRunning, setFsRunning] = useState(false);
  const [fsBars, setFsBars] = useState<4 | 8>(4);
  const [fsWord, setFsWord] = useState('đèn vàng');
  const [fsCountdown, setFsCountdown] = useState(0);

  // AI Studio
  const [aiMode, setAiMode] = useState<'next_line' | 'wordplay' | 'rewrite' | 'rhyme_pairs'>('next_line');
  const [aiTone, setAiTone] = useState('đời thường, sâu lắng');
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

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

  const handleAskAi = async () => {
    const prompt = aiInput.trim() || roll.topic;
    if (!prompt) return;
    setAiLoading(true);
    setAiNotice(null);
    const res = await askAiAssist(prompt, aiMode, aiTone);
    setAiLoading(false);
    if (res.ok && res.text) {
      setAiOutput(res.text);
      setAiNotice('Workers AI (Llama 3.1)');
    } else {
      setAiOutput(buildLocalFallbackSuggestions(prompt, aiMode, aiTone));
      setAiNotice(res.message || 'Gợi ý khung local (chưa bật Workers AI).');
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

      {/* 2. Freestyle Timer */}
      <section className="p-2.5 rounded border border-[#332f29] bg-[#161412] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#81b29a] uppercase tracking-wider">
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
                    ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#81b29a]'
                    : 'border-[#2c2822] text-[#8c8477]'
                }`}
              >
                {b} bar
              </button>
            ))}
          </div>
        </div>

        <div className="py-3 px-2 rounded bg-[#141311] border border-[#2c2822] text-center">
          <div className="font-mono text-[10px] text-[#6f685d] mb-1">
            {fsRunning ? `ĐỔI TỪ SAU ${fsCountdown}s · ${bpm} BPM` : 'TỪ KHÓA THỬ THÁCH'}
          </div>
          <div className="text-lg font-semibold tracking-wide text-[#efe9dc]">{fsWord}</div>
        </div>

        <button
          onClick={() => setFsRunning((v) => !v)}
          className={`w-full py-1.5 rounded font-mono text-xs border flex items-center justify-center gap-1.5 transition-colors ${
            fsRunning
              ? 'border-[#d1603d]/60 bg-[#d1603d]/15 text-[#e07a5f]'
              : 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#81b29a] hover:bg-[#6c9a8b]/25'
          }`}
        >
          {fsRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {fsRunning ? 'DỪNG FREESTYLE' : 'BẮT ĐẦU'}
        </button>
      </section>

      {/* 3. AI Wordplay / Line Assist */}
      <section className="space-y-2 pt-1 border-t border-[#2b2722]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#b794c4]">
            <Sparkles className="w-3.5 h-3.5" />
            Gợi Ý AI
          </div>
          <span className="font-mono text-[9px] text-[#6f685d]">
            {bindings.ai ? 'WORKERS AI BẬT' : 'CHẾ ĐỘ LOCAL'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {([
            ['next_line', 'Câu nối'],
            ['wordplay', 'Wordplay'],
            ['rewrite', 'Viết lại'],
            ['rhyme_pairs', 'Đa vần'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setAiMode(key)}
              className={`py-1 rounded font-mono text-[10px] border ${
                aiMode === key
                  ? 'border-[#9b72aa]/60 bg-[#9b72aa]/20 text-[#d3b7e0]'
                  : 'border-[#2c2822] bg-[#161412] text-[#8c8477]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={aiTone}
          onChange={(e) => setAiTone(e.target.value)}
          placeholder="Tone (vd: đời thường, flex, buồn)..."
          className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#2c2822] text-xs text-[#efe9dc] placeholder:text-[#6f685d]"
        />

        <textarea
          value={aiInput}
          onChange={(e) => setAiInput(e.target.value)}
          rows={2}
          placeholder="Dán 1–2 câu hoặc từ khóa cần mở ý..."
          className="w-full px-2.5 py-1.5 rounded bg-[#141311] border border-[#2c2822] text-xs text-[#efe9dc] placeholder:text-[#6f685d] resize-none"
        />

        <button
          onClick={() => void handleAskAi()}
          disabled={aiLoading}
          className="w-full py-1.5 rounded border border-[#9b72aa]/60 bg-[#9b72aa]/20 hover:bg-[#9b72aa]/30 text-[#e0c7ea] font-mono text-xs disabled:opacity-50"
        >
          {aiLoading ? 'ĐANG GỢI Ý...' : 'GỢI Ý NGAY'}
        </button>

        {aiOutput && (
          <div className="p-2.5 rounded border border-[#332f29] bg-[#161412] space-y-2">
            {aiNotice && <div className="font-mono text-[9px] text-[#8c8477]">{aiNotice}</div>}
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#efe9dc]">
              {aiOutput}
            </pre>
            <button
              onClick={() => addPunchline(aiOutput, 'Từ Gợi Ý AI', ['ai'])}
              className="text-[10px] font-mono text-[#e09f3e] hover:underline"
            >
              + Lưu vào Kho Punchline
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
