import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Disc3,
  Download,
  Highlighter,
  Layers,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Quote,
  RefreshCw,
  Save,
  Send,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';
import { BeatDock } from '../beat/BeatDock';
import {
  addCollabMember,
  createCollabProject,
  fetchCollabDetail,
  listCollabProjects,
  postCollabComment,
  removeCollabMember,
  saveCollabProject,
  shareBeatToCollab,
} from '../../lib/collabApi';
import { analyzeSongRhymes, RHYME_PALETTE } from '../../lib/rhymeEngine';
import { countLineSyllables, estimateBars } from '../../lib/syllableCounter';
import { useBarLabStore } from '../../store/useBarLabStore';
import { RhymeFinder } from '../tools/RhymeFinder';
import { CustomSelect } from '../ui/CustomSelect';
import {
  BLOCK_TYPE_LABELS,
  type BeatConfig,
  type BeatSection,
  type BlockType,
  type CollabComment,
  type CollabMember,
  type CollabProjectDetail,
  type CollabProjectSummary,
  type CollabSharedBeat,
  type LyricBlock,
  type LyricLine,
} from '../../types';

const BLOCK_TYPES: BlockType[] = ['intro', 'verse', 'pre-hook', 'hook', 'chorus', 'bridge', 'outro'];

const BLOCK_BADGE_STYLES: Record<BlockType, string> = {
  intro: 'border-[#6c8ead]/50 text-[#84a9c9] bg-[#6c8ead]/10',
  verse: 'border-[#e09f3e]/50 text-[#e09f3e] bg-[#e09f3e]/10',
  'pre-hook': 'border-[#9b72aa]/50 text-[#b794c4] bg-[#9b72aa]/10',
  hook: 'border-[#d1603d]/50 text-[#e07a5f] bg-[#d1603d]/10',
  chorus: 'border-[#c97a40]/55 text-[#e69a5c] bg-[#c97a40]/12',
  bridge: 'border-[#6c9a8b]/50 text-[#81b29a] bg-[#6c9a8b]/10',
  outro: 'border-[#8c8477]/50 text-[#b5ad9e] bg-[#8c8477]/10',
};

function makeCollabLine(text = ''): LyricLine {
  const id = `ln_${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    takes: [{ id: `tk_${Math.random().toString(36).slice(2, 8)}`, text, createdAt: new Date().toISOString() }],
    activeTakeIndex: 0,
  };
}

interface CollabWorkspaceProps {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  onTapTempo: () => void;
  togglePlaySignal: number;
  jumpBarSignal: { deltaBars: number; nonce: number } | null;
  jumpSectionSignal: { dir: -1 | 1; nonce: number } | null;
  loopCurrentSectionSignal: number;
  openFileSignal: number;
}

export function CollabWorkspace({
  isPlaying,
  setIsPlaying,
  onTapTempo,
  togglePlaySignal,
  jumpBarSignal,
  jumpSectionSignal,
  loopCurrentSectionSignal,
  openFileSignal,
}: CollabWorkspaceProps) {
  const {
    songs,
    activeSongId,
    beats,
    user,
    rhymeHighlight,
    importData,
    setWorkspaceMode,
    currentPlaybackSec,
    requestSeek,
  } = useBarLabStore();
  const activePersonalSong = songs.find((s) => s.id === activeSongId) ?? songs[0];

  const [projects, setProjects] = useState<CollabProjectSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CollabProjectDetail | null>(null);
  const [members, setMembers] = useState<CollabMember[]>([]);
  const [comments, setComments] = useState<CollabComment[]>([]);
  const [sharedBeats, setSharedBeats] = useState<CollabSharedBeat[]>([]);
  const [myRole, setMyRole] = useState<string>('member');

  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [rightTab, setRightTab] = useState<'chat' | 'rhyme' | 'team'>('chat');
  const [activeTarget, setActiveTarget] = useState<{ blockId: string; lineId: string } | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [memberHandle, setMemberHandle] = useState('');
  const [memberRole, setMemberRole] = useState<'artist' | 'producer' | 'mixer'>('artist');
  const [commentBody, setCommentBody] = useState('');
  const [replyTarget, setReplyTarget] = useState<{
    blockId?: string;
    blockLabel?: string;
    quoteText?: string;
  } | null>(null);
  const [filterBlockId, setFilterBlockId] = useState<string>('');

  const lineRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const loadProjects = async () => {
    setLoadingList(true);
    const res = await listCollabProjects();
    setLoadingList(false);
    if (res.ok) {
      setProjects(res.projects);
      if (!selectedId && res.projects.length > 0) {
        setSelectedId(res.projects[0].id);
      }
    }
  };

  const loadDetail = async (id: string) => {
    setLoadingDetail(true);
    setError(null);
    const res = await fetchCollabDetail(id);
    setLoadingDetail(false);
    if (!res.ok || !res.project) {
      setError(res.error || 'Không tải được project.');
      return;
    }
    setDetail(res.project);
    setMembers(res.members ?? []);
    setComments(res.comments ?? []);
    setSharedBeats(res.sharedBeats ?? []);
    setMyRole(res.myRole || 'member');
    const b0 = res.project.blocks[0];
    const l0 = b0?.lines[0];
    setActiveTarget(b0 && l0 ? { blockId: b0.id, lineId: l0.id } : null);
  };

  useEffect(() => {
    void loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    }
  }, [selectedId]);

  const orderedLineIds = useMemo(
    () => (detail ? detail.blocks.flatMap((b) => b.lines.map((l) => l.id)) : []),
    [detail],
  );

  const focusLineById = (lineId: string) => {
    const el = lineRefs.current.get(lineId);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const moveFocus = (fromLineId: string, delta: -1 | 1) => {
    const idx = orderedLineIds.indexOf(fromLineId);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < orderedLineIds.length) {
      focusLineById(orderedLineIds[nextIdx]);
    }
  };

  const updateBlock = (blockId: string, updater: (b: LyricBlock) => LyricBlock) => {
    setDetail((prev) =>
      prev ? { ...prev, blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)) } : prev,
    );
  };

  const addBlock = (type: BlockType) => {
    if (!detail) return;
    const sameCount = detail.blocks.filter((b) => b.type === type).length;
    const base = BLOCK_TYPE_LABELS[type];
    const label = sameCount > 0 || type === 'verse' ? `${base} ${sameCount + 1}` : base;
    const line = makeCollabLine('');
    const newBlock: LyricBlock = {
      id: `blk_${Math.random().toString(36).slice(2, 9)}`,
      type,
      label,
      assignee: user?.handle,
      lines: [line],
    };
    setDetail({ ...detail, blocks: [...detail.blocks, newBlock] });
    setActiveTarget({ blockId: newBlock.id, lineId: line.id });
    window.requestAnimationFrame(() => focusLineById(line.id));
  };

  const moveBlock = (blockId: string, dir: 'up' | 'down') => {
    if (!detail) return;
    const idx = detail.blocks.findIndex((b) => b.id === blockId);
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || targetIdx < 0 || targetIdx >= detail.blocks.length) return;
    const next = [...detail.blocks];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setDetail({ ...detail, blocks: next });
  };

  const deleteBlock = (blockId: string) => {
    if (!detail) return;
    const next = detail.blocks.filter((b) => b.id !== blockId);
    setDetail({
      ...detail,
      blocks:
        next.length > 0
          ? next
          : [{ id: `blk_${Date.now()}`, type: 'verse', label: 'Verse 1', lines: [makeCollabLine('')] }],
    });
  };

  const addLineAfter = (blockId: string, afterLineId?: string) => {
    const newLine = makeCollabLine('');
    updateBlock(blockId, (b) => {
      if (!afterLineId) return { ...b, lines: [...b.lines, newLine] };
      const idx = b.lines.findIndex((l) => l.id === afterLineId);
      if (idx === -1) return { ...b, lines: [...b.lines, newLine] };
      const next = [...b.lines];
      next.splice(idx + 1, 0, newLine);
      return { ...b, lines: next };
    });
    setActiveTarget({ blockId, lineId: newLine.id });
    window.requestAnimationFrame(() => focusLineById(newLine.id));
  };

  const insertWordFromRhymeFinder = (word: string) => {
    if (!detail || detail.blocks.length === 0) return;
    const targetBlock =
      detail.blocks.find((b) => b.id === activeTarget?.blockId) ?? detail.blocks[0];
    const targetLine =
      targetBlock.lines.find((l) => l.id === activeTarget?.lineId) ?? targetBlock.lines[0];
    if (!targetLine) return;
    const cur = targetLine.takes[targetLine.activeTakeIndex]?.text ?? '';
    const sep = cur.length === 0 || /\s$/.test(cur) ? '' : ' ';
    updateBlock(targetBlock.id, (b) => ({
      ...b,
      lines: b.lines.map((l) =>
        l.id === targetLine.id
          ? {
              ...l,
              takes: l.takes.map((t, ti) =>
                ti === l.activeTakeIndex ? { ...t, text: `${cur}${sep}${word}` } : t,
              ),
            }
          : l,
      ),
    }));
  };

  const handleCreateBlank = async () => {
    const title = newTitle.trim() || `Collab ${projects.length + 1}`;
    const res = await createCollabProject({ title, bpm: 92, mood: '' });
    if (!res.ok || !res.projectId) {
      setError(res.error || 'Không tạo được project.');
      return;
    }
    setNewTitle('');
    await loadProjects();
    setSelectedId(res.projectId);
  };

  const handlePushPersonalSong = async () => {
    if (!activePersonalSong) return;
    const res = await createCollabProject({
      title: activePersonalSong.title,
      bpm: activePersonalSong.bpm,
      mood: activePersonalSong.mood,
      beat: activePersonalSong.beat,
      blocks: activePersonalSong.blocks.map((b) => ({
        ...b,
        assignee: b.assignee || user?.handle,
      })),
    });
    if (!res.ok || !res.projectId) {
      setError(res.error || 'Không đẩy được bài sang Collab.');
      return;
    }
    await loadProjects();
    setSelectedId(res.projectId);
    setNotice('Đã đẩy bản nháp cá nhân sang không gian Collab!');
  };

  const handleSave = async () => {
    if (!detail) return;
    setSaving(true);
    setError(null);
    const res = await saveCollabProject(detail.id, {
      title: detail.title,
      bpm: detail.bpm,
      mood: detail.mood,
      blocks: detail.blocks,
      beat: detail.beat,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Lưu thất bại.');
      return;
    }
    setNotice('Đã lưu & đồng bộ cho cả nhóm.');
    window.setTimeout(() => setNotice(null), 2200);
    void loadProjects();
  };

  const handlePullToPersonal = () => {
    if (!detail) return;
    importData(
      [
        {
          id: `song_from_${detail.id}`,
          title: `${detail.title} (Collab)`,
          bpm: detail.bpm,
          mood: detail.mood,
          beat: detail.beat,
          blocks: detail.blocks,
          updatedAt: new Date().toISOString(),
        },
      ],
      [],
    );
    setWorkspaceMode('studio');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !memberHandle.trim()) return;
    setError(null);
    const res = await addCollabMember(detail.id, memberHandle, memberRole);
    if (!res.ok || !res.member) {
      setError(res.error || 'Không thêm được thành viên.');
      return;
    }
    setMemberHandle('');
    setMembers((prev) => {
      const exists = prev.some((m) => m.userId === res.member!.userId);
      return exists
        ? prev.map((m) => (m.userId === res.member!.userId ? res.member! : m))
        : [...prev, res.member!];
    });
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !commentBody.trim()) return;
    const res = await postCollabComment(detail.id, {
      body: commentBody,
      blockId: replyTarget?.blockId,
      blockLabel: replyTarget?.blockLabel,
      quoteText: replyTarget?.quoteText,
    });
    if (!res.ok || !res.comment) {
      setError(res.error || 'Không gửi được nhận xét.');
      return;
    }
    setComments((prev) => [...prev, res.comment!]);
    setCommentBody('');
    setReplyTarget(null);
  };

  const handleShareBeat = async (beatId: string) => {
    if (!detail) return;
    const item = beats.find((b) => b.id === beatId);
    if (!item) return;
    const res = await shareBeatToCollab(detail.id, item.title, {
      bpm: item.bpm,
      musicalKey: item.musicalKey,
      durationSec: item.durationSec,
      tags: item.tags ?? [],
      sectionsCount: item.sections?.length ?? 0,
      blobKey: item.blobKey,
      firstBeatSec: item.firstBeatSec,
      sections: item.sections,
      waveformPeaks: item.waveformPeaks,
      kickTimes: item.kickTimes,
      snareTimes: item.snareTimes,
    });
    if (res.ok && res.sharedBeat) {
      setSharedBeats((prev) => [res.sharedBeat!, ...prev]);
      // Nạp ngay beat vừa chia sẻ vào Waveform của project Collab
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              bpm: item.bpm ?? prev.bpm,
              beat: {
                kind: 'local',
                label: item.title,
                localBlobKey: item.blobKey,
                beatItemId: item.id,
                durationSec: item.durationSec,
                firstBeatSec: item.firstBeatSec,
                detectedBpm: item.bpm,
                sections: item.sections,
                waveformPeaks: item.waveformPeaks,
                kickTimes: item.kickTimes,
                snareTimes: item.snareTimes,
                loopStartSec: null,
                loopEndSec: null,
              },
            }
          : prev,
      );
      setNotice(`Đã chia sẻ & nạp beat "${item.title}" vào Collab (bấm Lưu chung để đồng bộ).`);
    }
  };

  const handleUseSharedBeat = (sb: CollabSharedBeat) => {
    const meta = sb.meta as Partial<BeatConfig> & { blobKey?: string; bpm?: number };
    if (!meta?.blobKey) return;
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            bpm: typeof meta.bpm === 'number' ? meta.bpm : prev.bpm,
            beat: {
              kind: 'local',
              label: sb.title,
              localBlobKey: meta.blobKey,
              durationSec: meta.durationSec,
              firstBeatSec: meta.firstBeatSec,
              detectedBpm: meta.bpm,
              sections: meta.sections,
              waveformPeaks: meta.waveformPeaks,
              kickTimes: meta.kickTimes,
              snareTimes: meta.snareTimes,
              loopStartSec: null,
              loopEndSec: null,
            },
          }
        : prev,
    );
    setNotice(`Đã nạp beat "${sb.title}" lên Waveform.`);
  };

  const handleCollabApplySections = (sections: BeatSection[]) => {
    if (!detail || sections.length === 0) return;
    const barSec = (60 / Math.max(40, detail.bpm || 92)) * 4;
    const newBlocks: LyricBlock[] = sections.map((sec) => {
      const barsInSec = Math.max(1, Math.round((sec.endSec - sec.startSec) / barSec));
      const lineCount = Math.max(2, Math.min(16, barsInSec));
      const step = (sec.endSec - sec.startSec) / lineCount;
      const lines: LyricLine[] = Array.from({ length: lineCount }, (_, idx) => ({
        ...makeCollabLine(''),
        cueSec: Math.round((sec.startSec + idx * step) * 100) / 100,
      }));
      return {
        id: `blk_${Math.random().toString(36).slice(2, 9)}`,
        type: sec.type,
        label: sec.label,
        startSec: sec.startSec,
        endSec: sec.endSec,
        assignee: user?.handle,
        lines,
      };
    });
    setDetail({ ...detail, blocks: newBlocks });
    if (newBlocks[0]?.lines[0]) {
      setActiveTarget({ blockId: newBlocks[0].id, lineId: newBlocks[0].lines[0].id });
    }
  };

  const handleCollabStamp = (advance: boolean) => {
    if (!detail || detail.blocks.length === 0) return;
    const flat: Array<{ blockId: string; lineId: string }> = [];
    for (const b of detail.blocks) {
      for (const l of b.lines) flat.push({ blockId: b.id, lineId: l.id });
    }
    if (flat.length === 0) return;
    const curIdx = flat.findIndex(
      (x) => x.blockId === activeTarget?.blockId && x.lineId === activeTarget?.lineId,
    );
    const idx = curIdx >= 0 ? curIdx : 0;
    const cur = flat[idx];
    const rounded = Math.max(0, Math.round(currentPlaybackSec * 100) / 100);
    updateBlock(cur.blockId, (b) => ({
      ...b,
      lines: b.lines.map((l) => (l.id === cur.lineId ? { ...l, cueSec: rounded } : l)),
    }));
    if (advance && flat[idx + 1]) {
      setActiveTarget(flat[idx + 1]);
      window.requestAnimationFrame(() => focusLineById(flat[idx + 1].lineId));
    }
  };

  const visibleComments = filterBlockId
    ? comments.filter((c) => c.blockId === filterBlockId)
    : comments;

  const totalLines = detail
    ? detail.blocks.reduce(
        (acc, b) => acc + b.lines.filter((l) => (l.takes[l.activeTakeIndex]?.text ?? '').trim()).length,
        0,
      )
    : 0;
  const totalSyll = detail
    ? detail.blocks.reduce(
        (acc, b) =>
          acc + b.lines.reduce((la, l) => la + countLineSyllables(l.takes[l.activeTakeIndex]?.text ?? ''), 0),
        0,
      )
    : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#12110f]">
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      {/* Cột trái: đúng chuẩn 268px giống Phòng Viết */}
      <aside className="w-full md:w-[268px] shrink-0 border-b md:border-b-0 md:border-r border-[#322d26] bg-[#191714] flex flex-col max-h-48 md:max-h-none">
        <div className="p-3 border-b border-[#322d26] space-y-2.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#f0be71]">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Dự án Collab ({projects.length})
            </span>
            <button onClick={() => void loadProjects()} className="text-[#9a9183] hover:text-[#f3ede0]">
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên project mới..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#13120f] border border-[#322d26] text-xs text-[#f3ede0] placeholder:text-[#756d61]"
            />
            <button
              onClick={() => void handleCreateBlank()}
              className="btn-primary px-2.5 py-1.5 rounded-lg"
              title="Tạo Collab project mới"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          {activePersonalSong && (
            <button
              onClick={() => void handlePushPersonalSong()}
              className="w-full py-2 rounded-lg border border-dashed border-[#6f9e8e]/60 bg-[#6f9e8e]/10 hover:bg-[#6f9e8e]/20 text-[#93c6b5] text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              Đẩy &quot;{activePersonalSong.title.slice(0, 14)}&quot; sang
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              className={`w-full text-left rounded-xl border p-3 transition-colors ${
                selectedId === p.id
                  ? 'border-[#e2a241]/60 bg-[#24201b]'
                  : 'border-[#2e2923] bg-[#1c1a17] hover:border-[#494238]'
              }`}
            >
              <div className="text-sm font-medium text-[#f3ede0] truncate">{p.title}</div>
              <div className="flex items-center gap-2 mt-1 font-mono text-[10px] text-[#9a9183]">
                <span className="text-[#e2a241]">{p.bpm} BPM</span>
                <span>·</span>
                <span>{p.memberCount} tv</span>
                <span>·</span>
                <span>{p.commentCount} góp ý</span>
              </div>
            </button>
          ))}
          {projects.length === 0 && !loadingList && (
            <p className="text-xs text-[#756d61] text-center py-8 px-2 leading-relaxed">
              Chưa có project collab. Tạo mới hoặc đẩy 1 bài cá nhân sang đây!
            </p>
          )}
        </div>
      </aside>

      {/* Giữa: Trình soạn lời giống hệt Phòng Viết (Rhyme Highlight, Syllables, Multi-Take, Tab nav + Phân vai) */}
      <main className="flex-1 min-w-0 overflow-y-auto studio-grid-bg px-3 sm:px-6 py-5 pb-20">
        {loadingDetail ? (
          <div className="py-20 flex items-center justify-center gap-2 font-mono text-xs text-[#aba293]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Đang tải project chung...
          </div>
        ) : !detail ? (
          <div className="py-20 text-center text-sm text-[#756d61]">
            Chọn hoặc tạo 1 project collab bên trái để bắt đầu làm chung.
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Header giống Phòng Viết */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2e2923]">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <input
                  type="text"
                  value={detail.title}
                  onChange={(e) => setDetail({ ...detail, title: e.target.value })}
                  className="font-display bg-transparent text-xl font-semibold text-[#f3ede0] px-1.5 py-0.5 rounded-lg border border-transparent hover:border-[#353029] focus:border-[#e2a241]/55 min-w-0 w-52 sm:w-64"
                />
                <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-[#221f1a] border border-[#353029] text-[#e2a241]">
                  {detail.bpm} BPM
                </span>
                <span className="font-mono text-[11px] text-[#9a9183] hidden sm:inline">
                  {detail.blocks.length} block · {totalLines} câu · {totalSyll} âm
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => void loadDetail(detail.id)}
                  className="p-2 rounded-lg border border-[#353029] bg-[#1e1b17] text-[#aba293] hover:text-[#f3ede0]"
                  title="Tải mới từ D1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handlePullToPersonal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#353029] bg-[#1e1b17] text-[#d8d0c2] hover:border-[#6f9e8e]/60 text-xs"
                  title="Chép bản này về Phòng Viết cá nhân"
                >
                  <Download className="w-3.5 h-3.5" />
                  Về cá nhân
                </button>
                <button
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Lưu chung
                </button>
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg border border-[#d46642]/50 bg-[#d46642]/10 text-xs text-[#f2a089]">
                {error}
              </div>
            )}
            {notice && (
              <div className="p-2.5 rounded-lg border border-[#6f9e8e]/50 bg-[#6f9e8e]/10 text-xs text-[#a5d2c0]">
                {notice}
              </div>
            )}

            {/* Danh sách Block — cùng UX chuẩn với Phòng Viết */}
            <div className="space-y-4">
              {detail.blocks.map((block, bIdx) => {
                const lineTexts = block.lines.map((l) => l.takes[l.activeTakeIndex]?.text ?? '');
                const syllCounts = lineTexts.map((t) => countLineSyllables(t));
                const blkSyll = syllCounts.reduce((a, b) => a + b, 0);
                const nonEmpty = syllCounts.filter((c) => c > 0);
                const avgSyll = nonEmpty.length ? nonEmpty.reduce((a, b) => a + b, 0) / nonEmpty.length : 0;
                const estBars = estimateBars(blkSyll, detail.bpm);
                const rhymeAnalysis = rhymeHighlight ? analyzeSongRhymes(lineTexts) : null;
                const isBlockFocused = activeTarget?.blockId === block.id;

                return (
                  <section
                    key={block.id}
                    className={`studio-card overflow-hidden transition-all ${
                      isBlockFocused ? 'block-card-active' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#2e2923] bg-[#211e1a]/90">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-md border font-mono text-[10px] uppercase tracking-wider shrink-0 ${
                            BLOCK_BADGE_STYLES[block.type] ?? BLOCK_BADGE_STYLES.verse
                          }`}
                        >
                          {BLOCK_TYPE_LABELS[block.type] ?? 'Verse'}
                        </span>
                        <input
                          type="text"
                          value={block.label}
                          onChange={(e) => updateBlock(block.id, (b) => ({ ...b, label: e.target.value }))}
                          className="font-display bg-transparent text-base font-medium text-[#f3ede0] px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#3c362e] focus:border-[#e2a241]/55 min-w-0 w-32 sm:w-40"
                        />
                        <span className="font-mono text-[10px] text-[#9a9183] hidden sm:inline">
                          {block.lines.length} dòng · {blkSyll} âm · ~{estBars} bar
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <CustomSelect
                          size="xs"
                          value={block.assignee ?? ''}
                          onChange={(val) =>
                            updateBlock(block.id, (b) => ({ ...b, assignee: val || undefined }))
                          }
                          placeholder="Phân vai"
                          className="min-w-[125px]"
                          ariaLabel="Phân vai người phụ trách block"
                          options={[
                            { value: '', label: 'Chưa phân vai' },
                            ...members.map((m) => ({
                              value: m.handle,
                              label: `@${m.handle}`,
                              meta: m.role,
                            })),
                          ]}
                        />
                        <button
                          onClick={() => {
                            setRightTab('chat');
                            setReplyTarget({ blockId: block.id, blockLabel: block.label });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#353029] text-[#aba293] hover:text-[#f0be71] text-[11px]"
                          title="Góp ý cho block này"
                        >
                          <MessageSquare className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => moveBlock(block.id, 'up')}
                          disabled={bIdx === 0}
                          className="p-1 rounded text-[#8c8477] hover:text-[#f3ede0] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveBlock(block.id, 'down')}
                          disabled={bIdx === detail.blocks.length - 1}
                          className="p-1 rounded text-[#8c8477] hover:text-[#f3ede0] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteBlock(block.id)}
                          className="p-1 rounded text-[#8c8477] hover:text-[#f2a089]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {rhymeHighlight && rhymeAnalysis && rhymeAnalysis.legend.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 px-4 py-1.5 border-b border-[#26231e] bg-[#171512]">
                        <span className="font-mono text-[10px] text-[#756d61] mr-1">VẦN:</span>
                        {rhymeAnalysis.legend.map((g) => {
                          const pal = RHYME_PALETTE[g.groupId % RHYME_PALETTE.length];
                          return (
                            <span
                              key={g.groupId}
                              className="px-1.5 py-0.5 rounded font-mono text-[10px] border"
                              style={{ color: pal.color, backgroundColor: pal.bg, borderColor: pal.border }}
                            >
                              -{g.rime} ×{g.count}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="divide-y divide-[#23201c]">
                      {block.lines.map((line, lIdx) => {
                        const text = lineTexts[lIdx];
                        const syll = syllCounts[lIdx];
                        const isFocused = activeTarget?.blockId === block.id && activeTarget?.lineId === line.id;
                        const isLongWarning = syll > 0 && avgSyll >= 5 && Math.abs(syll - avgSyll) >= 4.5;
                        const tokens = rhymeAnalysis?.lineTokens[lIdx];
                        const hasRhyme = Boolean(tokens?.some((t) => t.groupId !== null));

                        return (
                          <div
                            key={line.id}
                            className={`group px-4 py-2.5 transition-colors border-l-2 ${
                              isFocused
                                ? 'border-l-[#e2a241]/75 bg-[#23201b]/85'
                                : 'border-l-transparent hover:bg-[#1f1c18]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] select-none">
                                {line.cueSec != null && (
                                  <button
                                    onClick={() => requestSeek(line.cueSec!, true, true)}
                                    className="px-1.5 py-0.5 rounded text-[9px] border border-[#6c9a8b]/45 bg-[#6c9a8b]/12 hover:bg-[#6c9a8b]/25 text-[#8fc2b1] transition-colors"
                                    title={`Tua tới câu này (${formatTime(line.cueSec)})`}
                                  >
                                    {formatTime(line.cueSec)}
                                  </button>
                                )}
                                <span className="text-[#6c6459] w-4 text-right">
                                  {String(lIdx + 1).padStart(2, '0')}
                                </span>
                                <span
                                  className={`min-w-[22px] text-center px-1 rounded text-[10px] border ${
                                    syll === 0
                                      ? 'text-[#5a5349] border-transparent'
                                      : isLongWarning
                                        ? 'text-[#e07a5f] border-[#d1603d]/50 bg-[#d1603d]/10'
                                        : 'text-[#a89f90] border-[#332f29] bg-[#141311]'
                                  }`}
                                >
                                  {syll > 0 ? String(syll).padStart(2, '0') : '--'}
                                </span>
                              </div>

                              <input
                                ref={(el) => {
                                  if (el) lineRefs.current.set(line.id, el);
                                  else lineRefs.current.delete(line.id);
                                }}
                                type="text"
                                value={text}
                                onFocus={() => setActiveTarget({ blockId: block.id, lineId: line.id })}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    lines: b.lines.map((l) =>
                                      l.id === line.id
                                        ? {
                                            ...l,
                                            takes: l.takes.map((t, ti) =>
                                              ti === l.activeTakeIndex ? { ...t, text: val } : t,
                                            ),
                                          }
                                        : l,
                                    ),
                                  }));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Tab') {
                                    e.preventDefault();
                                    moveFocus(line.id, e.shiftKey ? -1 : 1);
                                  } else if (e.key === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                                    e.preventDefault();
                                    moveFocus(line.id, 1);
                                  } else if (e.key === 'ArrowUp' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                                    e.preventDefault();
                                    moveFocus(line.id, -1);
                                  } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addLineAfter(block.id, line.id);
                                  } else if (e.key === 'Backspace' && text === '' && block.lines.length > 1) {
                                    e.preventDefault();
                                    moveFocus(line.id, -1);
                                    updateBlock(block.id, (b) => ({
                                      ...b,
                                      lines: b.lines.filter((l) => l.id !== line.id),
                                    }));
                                  }
                                }}
                                placeholder={lIdx === 0 ? 'Viết câu mở đầu... (Tab xuống câu tiếp)' : '...'}
                                className="flex-1 min-w-0 bg-transparent text-[16px] leading-relaxed text-[#f3ede0] placeholder:text-[#665e53] py-0.5 focus:outline-none"
                              />

                              <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                                {line.takes.length > 1 && (
                                  <div className="flex items-center gap-0.5 bg-[#141311] border border-[#332f29] rounded p-0.5">
                                    {line.takes.map((tk, tIdx) => (
                                      <button
                                        key={tk.id}
                                        onClick={() =>
                                          updateBlock(block.id, (b) => ({
                                            ...b,
                                            lines: b.lines.map((l) =>
                                              l.id === line.id ? { ...l, activeTakeIndex: tIdx } : l,
                                            ),
                                          }))
                                        }
                                        className={`px-1.5 py-0.5 rounded font-mono text-[9px] ${
                                          tIdx === line.activeTakeIndex
                                            ? 'bg-[#e2a241]/25 text-[#e2a241]'
                                            : 'text-[#8c8477] hover:text-[#f3ede0]'
                                        }`}
                                      >
                                        {String.fromCharCode(65 + tIdx)}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <button
                                  onClick={() =>
                                    updateBlock(block.id, (b) => ({
                                      ...b,
                                      lines: b.lines.map((l) => {
                                        if (l.id !== line.id) return l;
                                        const cur = l.takes[l.activeTakeIndex]?.text ?? '';
                                        const nextTakes = [
                                          ...l.takes,
                                          { id: `tk_${Date.now()}`, text: cur, createdAt: new Date().toISOString() },
                                        ];
                                        return { ...l, takes: nextTakes, activeTakeIndex: nextTakes.length - 1 };
                                      }),
                                    }))
                                  }
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#332f29] bg-[#141311] text-[#8c8477] hover:text-[#e2a241] font-mono text-[10px]"
                                  title="Thêm Take mới cho câu này"
                                >
                                  <Layers className="w-2.5 h-2.5" />
                                  +T
                                </button>
                                {text.trim() && (
                                  <button
                                    onClick={() => {
                                      setRightTab('chat');
                                      setReplyTarget({
                                        blockId: block.id,
                                        blockLabel: block.label,
                                        quoteText: text.trim(),
                                      });
                                    }}
                                    className="p-1 rounded text-[#8c8477] hover:text-[#f0be71]"
                                    title="Trích dẫn câu này vào Trao đổi"
                                  >
                                    <Quote className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {rhymeHighlight && hasRhyme && tokens && (
                              <div className="mt-1 pl-12 pr-2 text-[13px] leading-relaxed flex flex-wrap gap-y-0.5">
                                {tokens.map((tok, tIdx) => {
                                  if (tok.groupId === null) {
                                    return (
                                      <span key={tIdx} className="text-[#8a8275] whitespace-pre">
                                        {tok.text}
                                      </span>
                                    );
                                  }
                                  const pal = RHYME_PALETTE[tok.groupId % RHYME_PALETTE.length];
                                  return (
                                    <span
                                      key={tIdx}
                                      className="px-1 -mx-0.5 rounded-[3px] whitespace-pre font-medium"
                                      style={{
                                        color: pal.color,
                                        backgroundColor: pal.bg,
                                        boxShadow: `inset 0 -1px 0 ${pal.border}`,
                                      }}
                                    >
                                      {tok.text}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="px-4 py-2 border-t border-[#26231e] bg-[#171512]">
                      <button
                        onClick={() => addLineAfter(block.id)}
                        className="inline-flex items-center gap-1 text-xs text-[#9a9183] hover:text-[#e2a241] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Thêm câu
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Thêm Block mới */}
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] text-[#756d61] mr-1">+ THÊM BLOCK:</span>
              {BLOCK_TYPES.map((t) => (
                <button
                  key={t}
                  onClick={() => addBlock(t)}
                  className="px-2.5 py-1 rounded-lg border border-[#353029] bg-[#1a1815] hover:border-[#e2a241]/60 hover:text-[#f0be71] text-[#aba293] font-mono text-[11px] transition-colors"
                >
                  + {BLOCK_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Cột phải: đúng chuẩn 340px giống Phòng Viết (Trao đổi | Tìm Vần | Nhóm & Beat) */}
      {detail && (
        <aside className="w-full md:w-[340px] shrink-0 border-t md:border-t-0 md:border-l border-[#322d26] bg-[#191714] flex flex-col max-h-80 md:max-h-none">
          <div className="grid grid-cols-3 border-b border-[#322d26] shrink-0">
            <button
              onClick={() => setRightTab('chat')}
              className={`py-2.5 text-[11px] font-medium border-b-2 flex flex-col items-center justify-center gap-1 transition-colors ${
                rightTab === 'chat'
                  ? 'border-[#e2a241] text-[#f0be71] bg-[#211e1a]'
                  : 'border-transparent text-[#9a9183] hover:text-[#f3ede0]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Trao đổi ({comments.length})
            </button>
            <button
              onClick={() => setRightTab('rhyme')}
              className={`py-2.5 text-[11px] font-medium border-b-2 flex flex-col items-center justify-center gap-1 transition-colors ${
                rightTab === 'rhyme'
                  ? 'border-[#e2a241] text-[#f0be71] bg-[#211e1a]'
                  : 'border-transparent text-[#9a9183] hover:text-[#f3ede0]'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              Tìm Vần
            </button>
            <button
              onClick={() => setRightTab('team')}
              className={`py-2.5 text-[11px] font-medium border-b-2 flex flex-col items-center justify-center gap-1 transition-colors ${
                rightTab === 'team'
                  ? 'border-[#e2a241] text-[#f0be71] bg-[#211e1a]'
                  : 'border-transparent text-[#9a9183] hover:text-[#f3ede0]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Nhóm &amp; Beat
            </button>
          </div>

          {rightTab === 'rhyme' ? (
            <div className="flex-1 min-h-0">
              <RhymeFinder onPickWord={insertWordFromRhymeFinder} />
            </div>
          ) : rightTab === 'chat' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-2.5 border-b border-[#2b2722] shrink-0">
                <CustomSelect
                  size="sm"
                  value={filterBlockId}
                  onChange={setFilterBlockId}
                  className="w-full"
                  ariaLabel="Lọc nhận xét theo block"
                  options={[
                    { value: '', label: 'Tất cả nhận xét' },
                    ...detail.blocks.map((b) => ({ value: b.id, label: `Lọc: ${b.label}` })),
                  ]}
                />
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {visibleComments.map((c) => (
                  <div key={c.id} className="rounded-xl border border-[#2e2923] bg-[#141310] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="text-[#e2a241]">@{c.handle}</span>
                      {c.blockLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-[#23201c] text-[#8fc2b1]">
                          {c.blockLabel}
                        </span>
                      )}
                    </div>
                    {c.quoteText && (
                      <blockquote className="text-xs text-[#aba293] italic border-l-2 border-[#e2a241]/55 pl-2">
                        &ldquo;{c.quoteText}&rdquo;
                      </blockquote>
                    )}
                    <p className="text-[13px] text-[#f3ede0] leading-relaxed">{c.body}</p>
                  </div>
                ))}
                {visibleComments.length === 0 && (
                  <p className="text-xs text-[#756d61] text-center py-8 leading-relaxed">
                    Chưa có nhận xét nào. Bấm icon trích dẫn trên câu lời để góp ý cụ thể!
                  </p>
                )}
              </div>

              <form onSubmit={(e) => void handleSendComment(e)} className="p-3 border-t border-[#2b2722] space-y-2 shrink-0">
                {replyTarget && (
                  <div className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#23201c] border border-[#3a342c] text-[11px]">
                    <div className="min-w-0">
                      <span className="font-mono text-[#8fc2b1]">{replyTarget.blockLabel}</span>
                      {replyTarget.quoteText && (
                        <div className="text-[#aba293] truncate italic">&ldquo;{replyTarget.quoteText}&rdquo;</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      className="text-[#756d61] hover:text-[#f3ede0]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Nhận xét / trao đổi..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#141310] border border-[#353029] text-xs text-[#f3ede0]"
                  />
                  <button type="submit" className="btn-primary p-2 rounded-lg">
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <section className="space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#e2a241]">
                  Thành viên ({members.length})
                </div>
                <form onSubmit={(e) => void handleAddMember(e)} className="flex gap-1.5">
                  <input
                    type="text"
                    value={memberHandle}
                    onChange={(e) => setMemberHandle(e.target.value)}
                    placeholder="@handle"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#141310] border border-[#322d26] text-xs text-[#f3ede0]"
                  />
                  <CustomSelect
                    size="xs"
                    value={memberRole}
                    onChange={(v) => setMemberRole(v as 'artist' | 'producer' | 'mixer')}
                    className="w-24"
                    ariaLabel="Vai trò thành viên"
                    options={[
                      { value: 'artist', label: 'Artist' },
                      { value: 'producer', label: 'Producer' },
                      { value: 'mixer', label: 'Mixer' },
                    ]}
                  />
                  <button
                    type="submit"
                    className="btn-primary px-2.5 py-1.5 rounded-lg"
                    title="Thêm thành viên"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="space-y-1.5">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between px-3 py-2 rounded-lg border border-[#2e2923] bg-[#141310] text-xs"
                    >
                      <div className="min-w-0">
                        <span className="text-[#f3ede0] font-medium">{m.displayName}</span>
                        <span className="font-mono text-[10px] text-[#9a9183] ml-1.5">@{m.handle}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase text-[#e2a241]">{m.role}</span>
                        {myRole === 'owner' && m.role !== 'owner' && (
                          <button
                            onClick={async () => {
                              const ok = await removeCollabMember(detail.id, m.userId);
                              if (ok) setMembers((prev) => prev.filter((x) => x.userId !== m.userId));
                            }}
                            className="text-[#756d61] hover:text-[#f2a089]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-2.5 pt-3 border-t border-[#2b2722]">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#8fc2b1] flex items-center gap-1.5">
                  <Disc3 className="w-3.5 h-3.5" />
                  Kho Beat chung ({sharedBeats.length})
                </div>

                {beats.length > 0 && (
                  <CustomSelect
                    size="sm"
                    value=""
                    placeholder="+ Đưa beat từ kho riêng vào..."
                    className="w-full"
                    ariaLabel="Đưa beat từ kho riêng vào kho chung"
                    onChange={(beatId) => {
                      if (beatId) void handleShareBeat(beatId);
                    }}
                    options={beats.map((b) => ({
                      value: b.id,
                      label: b.title,
                      meta: b.bpm ? `${b.bpm} BPM` : undefined,
                    }))}
                  />
                )}

                <div className="space-y-1.5">
                  {sharedBeats.map((sb) => (
                    <div key={sb.id} className="p-2.5 rounded-lg border border-[#2e2923] bg-[#141310] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#f3ede0] truncate">{sb.title}</div>
                        <div className="font-mono text-[10px] text-[#9a9183] mt-0.5">
                          bởi @{sb.uploaderHandle}
                          {typeof sb.meta?.bpm === 'number' ? ` · ${sb.meta.bpm} BPM` : ''}
                        </div>
                      </div>
                      {typeof sb.meta?.blobKey === 'string' && (
                        <button
                          onClick={() => handleUseSharedBeat(sb)}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded border border-[#e09f3e]/50 bg-[#e09f3e]/12 hover:bg-[#e09f3e]/22 text-[#e09f3e] font-mono text-[10px]"
                          title="Nạp beat này lên thanh Waveform"
                        >
                          <Play className="w-2.5 h-2.5" />
                          Dùng
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </aside>
      )}
      </div>

      {/* Thanh BeatDock + Waveform đầy đủ ngay dưới không gian Collab */}
      {detail && (
        <BeatDock
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          onTapTempo={onTapTempo}
          togglePlaySignal={togglePlaySignal}
          jumpBarSignal={jumpBarSignal}
          jumpSectionSignal={jumpSectionSignal}
          loopCurrentSectionSignal={loopCurrentSectionSignal}
          openFileSignal={openFileSignal}
          override={{
            song: {
              id: detail.id,
              bpm: detail.bpm,
              beat: detail.beat,
              blocks: detail.blocks,
            },
            activeLine: activeTarget,
            onUpdateSongMeta: (patch) =>
              setDetail((prev) =>
                prev
                  ? {
                      ...prev,
                      bpm: patch.bpm ?? prev.bpm,
                      beat: patch.beat ?? prev.beat,
                    }
                  : prev,
              ),
            onApplySectionsToBlocks: handleCollabApplySections,
            onStampCurrentTime: () => handleCollabStamp(false),
            onStampAndAdvance: () => handleCollabStamp(true),
            onFocusLine: (blockId, lineId) => {
              setActiveTarget({ blockId, lineId });
              window.requestAnimationFrame(() => focusLineById(lineId));
            },
            onLoopSection: (startSec, endSec) => {
              setDetail((prev) =>
                prev
                  ? {
                      ...prev,
                      beat: {
                        ...prev.beat,
                        loopStartSec: Math.round(startSec * 100) / 100,
                        loopEndSec: Math.round(endSec * 100) / 100,
                      },
                    }
                  : prev,
              );
              requestSeek(startSec, true, false);
            },
            onOpenBeatPicker: () => setRightTab('team'),
          }}
        />
      )}
    </div>
  );
}
