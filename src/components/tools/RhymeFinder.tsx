import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Cpu, Loader2, Plus, Search } from 'lucide-react';
import {
  buildRhymeIndex,
  findRhymesIndexed,
  TONE_LABELS,
  type RhymeIndex,
  type RhymeMode,
} from '../../lib/rhymeEngine';
import { askAiAssist } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';

// Module-level cache so switching tabs or opening RhymeFinder in Collab never re-fetches or re-indexes!
let cachedRhymeIndexPromise: Promise<RhymeIndex | null> | null = null;

function loadCachedRhymeIndex(): Promise<RhymeIndex | null> {
  if (!cachedRhymeIndexPromise) {
    cachedRhymeIndexPromise = fetch('/data/vn-rhymes.json')
      .then((r) => r.json())
      .then((data: string[]) => (Array.isArray(data) ? buildRhymeIndex(data) : null))
      .catch(() => null);
  }
  return cachedRhymeIndexPromise;
}

export function RhymeFinder({ onPickWord }: { onPickWord?: (word: string) => void } = {}) {
  const [rhymeIndex, setRhymeIndex] = useState<RhymeIndex | null>(null);
  const [query, setQuery] = useState('đêm dài');
  const deferredQuery = useDeferredValue(query);
  const [mode, setMode] = useState<RhymeMode>('exact');
  const [lengthFilter, setLengthFilter] = useState<'all' | 'single' | 'phrase'>('all');
  const [copiedWord, setCopiedWord] = useState<string | null>(null);
  const insertTextIntoActiveLine = useBarLabStore((s) => s.insertTextIntoActiveLine);
  const bindings = useBarLabStore((s) => s.bindings);
  const openRouterKey = useBarLabStore((s) => s.openRouterKey);
  const aiModel = useBarLabStore((s) => s.aiModel);
  const defaultAiTone = useBarLabStore((s) => s.aiTone);
  const setAuthModalOpen = useBarLabStore((s) => s.setAuthModalOpen);
  const songs = useBarLabStore((s) => s.songs);
  const activeSongId = useBarLabStore((s) => s.activeSongId);
  const activeSong = songs.find((s) => s.id === activeSongId) ?? songs[0];

  // AI phụ trợ: Lọc vần ĐỒNG ÂM/ĐỒNG DẤU hợp vibe bài nhạc, hoặc trau chuốt câu
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<'rhyme_pairs' | 'polish'>('rhyme_pairs');
  const [aiDraft, setAiDraft] = useState('');
  const [aiTone, setAiTone] = useState(defaultAiTone || 'đời thường, sắc gọn');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiCuratedWords, setAiCuratedWords] = useState<string[]>([]);
  const [aiProvider, setAiProvider] = useState<string | null>(null);

  const handleAskAi = async () => {
    const input = aiMode === 'rhyme_pairs' ? aiDraft.trim() || query.trim() : aiDraft.trim();
    if (!input) return;
    setAiLoading(true);
    setAiResult(null);
    setAiCuratedWords([]);
    setAiProvider(null);

    // Tự lấy ngữ cảnh bài đang viết (tên bài, mood, vài câu gần nhất) để AI lọc đúng vibe!
    const recentLines = (activeSong?.blocks ?? [])
      .flatMap((b) => b.lines.map((l) => l.takes[l.activeTakeIndex]?.text?.trim() ?? ''))
      .filter(Boolean)
      .slice(-4);
    const songContext = [
      activeSong?.title ? `Bài "${activeSong.title}"` : '',
      activeSong?.mood ? `Vibe: ${activeSong.mood}` : '',
      recentLines.length ? `Lời gần đây: ${recentLines.join(' / ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    // Nếu là chế độ "Lọc vần hợp vibe": lấy ứng viên ĐÃ KHỚP ĐỒNG ÂM & ĐỒNG DẤU từ kho 39K trước!
    let candidates: string[] | undefined;
    if (aiMode === 'rhyme_pairs' && rhymeIndex) {
      const exactMatches = findRhymesIndexed(input, rhymeIndex, 'exact', 90).matches;
      const multiMatches = findRhymesIndexed(input, rhymeIndex, 'multi', 40).matches;
      const exactSameTone = exactMatches.filter((m) => m.kind === 'exact');
      const pool = Array.from(
        new Set([
          ...multiMatches.map((m) => m.word),
          ...exactSameTone.map((m) => m.word),
          ...exactMatches.map((m) => m.word),
        ]),
      );
      candidates = pool.slice(0, 90);
    }

    const res = await askAiAssist(input, aiMode, aiTone, {
      openRouterKey,
      model: aiModel,
      candidates,
      songContext,
    });
    setAiLoading(false);
    if (res.ok && res.text) {
      setAiProvider(res.provider ?? null);
      if (aiMode === 'rhyme_pairs' && candidates && candidates.length > 0) {
        // Chỉ giữ những cụm thực sự nằm trong danh sách đồng âm/đồng dấu (chống AI bịa vần sai!)
        const candSet = new Set(candidates.map((c) => c.toLowerCase()));
        const picked = res.text
          .split(/\r?\n|,/)
          .map((line) => line.replace(/^[\d.\-*•\s]+/, '').trim())
          .filter((w) => candSet.has(w.toLowerCase()));
        if (picked.length > 0) {
          setAiCuratedWords(Array.from(new Set(picked)));
          return;
        }
      }
      setAiResult(res.text);
    } else {
      setAiResult(res.message || 'AI chưa sẵn sàng.');
    }
  };

  useEffect(() => {
    let active = true;
    void loadCachedRhymeIndex().then((idx) => {
      if (active && idx) setRhymeIndex(idx);
    });
    return () => {
      active = false;
    };
  }, []);

  const result = useMemo(
    () => findRhymesIndexed(deferredQuery, rhymeIndex, mode, 160),
    [deferredQuery, rhymeIndex, mode],
  );
  const filteredMatches = useMemo(() => {
    if (lengthFilter === 'all') return result.matches;
    if (lengthFilter === 'single') return result.matches.filter((m) => !m.word.includes(' '));
    return result.matches.filter((m) => m.word.includes(' '));
  }, [result.matches, lengthFilter]);
  const lastTarget = result.target[result.target.length - 1];

  const handleCopy = (word: string) => {
    void navigator.clipboard?.writeText(word);
    setCopiedWord(word);
    window.setTimeout(() => setCopiedWord((prev) => (prev === word ? null : prev)), 1200);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-[#332f29] space-y-2.5 shrink-0">
        <div className="flex items-center gap-2 px-2.5 py-2 rounded bg-[#141311] border border-[#332f29] focus-within:border-[#e09f3e]/60">
          <Search className="w-3.5 h-3.5 text-[#8c8477] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập từ / cụm (vd: lạc lối, midnight)..."
            className="w-full bg-transparent text-sm text-[#efe9dc] placeholder:text-[#6f685d] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-3 gap-1">
          {([
            ['exact', 'Vần chính'],
            ['slant', 'Vần thông'],
            ['multi', 'Đa vần'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className={`py-1.5 rounded font-mono text-[10px] border transition-colors ${
                mode === key
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                  : 'border-[#2c2822] bg-[#161412] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1">
          {([
            ['all', 'Tất cả'],
            ['phrase', 'Cụm 2+'],
            ['single', 'Từ đơn'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setLengthFilter(key)}
              className={`py-1 rounded font-mono text-[10px] border transition-colors ${
                lengthFilter === key
                  ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1]'
                  : 'border-[#2c2822] bg-[#161412] text-[#8c8477] hover:text-[#efe9dc]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {lastTarget && (
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#a0988a]">
            <span className="px-1.5 py-0.5 rounded bg-[#23201c] border border-[#332f29] text-[#e09f3e]">
              vần -{result.target.map((t) => t.rime).join('-')}
            </span>
            <span>{TONE_LABELS[lastTarget.toneGroup]}</span>
            {lastTarget.isEnglish && (
              <span className="px-1.5 py-0.5 rounded bg-[#6c8ead]/15 border border-[#6c8ead]/40 text-[#84a9c9]">
                EN→VN
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {query.trim() === '' ? (
          <p className="text-xs text-[#6f685d] text-center py-8">
            Gõ một từ tiếng Việt hoặc tiếng Anh để tìm vần tức thì.
          </p>
        ) : filteredMatches.length === 0 ? (
          <p className="text-xs text-[#6f685d] text-center py-8">
            Chưa có vần khớp trực tiếp ở bộ lọc này. Thử chuyển sang <span className="text-[#e09f3e]">Vần thông</span> hoặc <span className="text-[#8fc2b1]">Tất cả</span>!
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#6f685d]">
              <span>{filteredMatches.length} / {(rhymeIndex?.total ?? 0).toLocaleString('vi-VN')} MỤC</span>
              <span>BẤM ĐỂ CHÈN</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filteredMatches.map((m) => (
                <div
                  key={m.word}
                  className={`group inline-flex items-center rounded border text-xs transition-colors ${
                    m.kind === 'exact' || m.kind === 'multi'
                      ? 'border-[#3a342c] bg-[#211e1a] hover:border-[#e09f3e]/60 text-[#efe9dc]'
                      : m.kind === 'near_tone'
                        ? 'border-[#2f2b25] bg-[#1b1916] hover:border-[#6c9a8b]/60 text-[#d3cbbd]'
                        : 'border-[#2a2621] bg-[#171513] hover:border-[#6c8ead]/60 text-[#b5ad9e]'
                  }`}
                >
                  <button
                    onClick={() => (onPickWord ? onPickWord(m.word) : insertTextIntoActiveLine(m.word, 'append'))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px] hover:text-[#f0be71] transition-colors"
                    title="Chèn vào cuối câu đang viết"
                  >
                    <Plus className="w-3 h-3 opacity-60" />
                    {m.word}
                  </button>
                  <button
                    onClick={() => handleCopy(m.word)}
                    className="px-1.5 py-1 border-l border-[#2c2822] text-[#6f685d] hover:text-[#efe9dc]"
                    title="Copy"
                  >
                    {copiedWord === m.word ? (
                      <Check className="w-2.5 h-2.5 text-[#81b29a]" />
                    ) : (
                      <Copy className="w-2.5 h-2.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Ngăn AI phụ vần / trau chuốt câu từ (gọn, chỉ bật khi cần) */}
      <div className="border-t border-[#332f29] bg-[#161412] shrink-0">
        <button
          onClick={() => setAiOpen((v) => !v)}
          className="w-full px-3 py-2 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#b794c4] hover:bg-[#1e1b18]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="w-3 h-3" />
            AI Phụ Vần &amp; Trau Chuốt
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#8c8477]">
            <span className={openRouterKey ? 'text-[#8fc2b1]' : ''}>
              {openRouterKey ? 'OPENROUTER' : bindings.ai ? 'CF AI' : 'OFF'}
            </span>
            {aiOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </span>
        </button>

        {aiOpen && (
          <div className="px-3 pb-3 space-y-2 border-t border-[#26231e] pt-2">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-[#8c8477]">
                {openRouterKey ? `Key đã gắn · ${aiModel === 'auto' ? 'Auto Free' : aiModel.split('/')[1]?.replace(':free', '')}` : 'Đang dùng Workers AI'}
              </span>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="text-[#e2a241] hover:underline"
              >
                {openRouterKey ? 'Đổi model' : '+ Gắn OpenRouter key'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => setAiMode('rhyme_pairs')}
                className={`py-1 rounded font-mono text-[10px] border ${
                  aiMode === 'rhyme_pairs'
                    ? 'border-[#9b72aa]/60 bg-[#9b72aa]/20 text-[#e0c7ea]'
                    : 'border-[#2c2822] text-[#8c8477]'
                }`}
              >
                Lọc vần hợp vibe
              </button>
              <button
                onClick={() => setAiMode('polish')}
                className={`py-1 rounded font-mono text-[10px] border ${
                  aiMode === 'polish'
                    ? 'border-[#9b72aa]/60 bg-[#9b72aa]/20 text-[#e0c7ea]'
                    : 'border-[#2c2822] text-[#8c8477]'
                }`}
              >
                Trau chuốt câu
              </button>
            </div>

            {aiMode === 'polish' && (
              <input
                type="text"
                value={aiTone}
                onChange={(e) => setAiTone(e.target.value)}
                placeholder="Tone (vd: đời thường, sâu lắng, sắc gọn)"
                className="w-full px-2 py-1 rounded bg-[#141311] border border-[#2c2822] text-[11px] text-[#efe9dc] placeholder:text-[#6f685d]"
              />
            )}

            <textarea
              value={aiDraft}
              onChange={(e) => setAiDraft(e.target.value)}
              rows={2}
              placeholder={
                aiMode === 'rhyme_pairs'
                  ? `Để trống sẽ dùng "${query || '...'}" ở ô trên`
                  : 'Dán câu nháp bạn muốn trau chuốt câu từ...'
              }
              className="w-full px-2 py-1.5 rounded bg-[#141311] border border-[#2c2822] text-xs text-[#efe9dc] placeholder:text-[#6f685d] resize-none"
            />

            <button
              onClick={() => void handleAskAi()}
              disabled={aiLoading}
              className="w-full py-1.5 rounded border border-[#9b72aa]/60 bg-[#9b72aa]/20 hover:bg-[#9b72aa]/30 text-[#e0c7ea] font-mono text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiLoading && <Loader2 className="w-3 h-3 animate-spin" />}
              {aiMode === 'rhyme_pairs' ? 'LỌC VẦN HỢP BÀI' : 'TRAU CHUỐT CÂU'}
            </button>

            {aiCuratedWords.length > 0 && (
              <div className="space-y-2 p-2.5 rounded-lg border border-[#332f29] bg-[#141311]">
                {aiProvider && (
                  <div className="font-mono text-[9px] text-[#e2a241] truncate">
                    {aiProvider} · 100% khớp vần
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {aiCuratedWords.map((w) => (
                    <button
                      key={w}
                      onClick={() => (onPickWord ? onPickWord(w) : insertTextIntoActiveLine(w, 'append'))}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#9b72aa]/45 bg-[#9b72aa]/15 hover:bg-[#9b72aa]/28 text-xs text-[#f3ede0] transition-colors"
                      title="Bấm để chèn vào câu đang viết"
                    >
                      <Plus className="w-2.5 h-2.5 text-[#d3b7e0]" />
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {aiResult && (
              <div className="space-y-1 p-2.5 rounded-lg border border-[#332f29] bg-[#141311]">
                {aiProvider && (
                  <div className="font-mono text-[9px] text-[#e2a241] truncate">{aiProvider}</div>
                )}
                <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#f3ede0]">
                  {aiResult}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
