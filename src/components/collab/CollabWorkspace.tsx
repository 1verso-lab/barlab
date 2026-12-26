import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createCollabProject, fetchCollabDetail, listCollabProjects, postCollabComment, removeCollabMember, saveCollabProject, shareBeatToCollab, addCollabMember } from '../../lib/collabApi';
import { buildGridBlocksFromSections } from '../../lib/rhythmGrid';
import { useBarLabStore } from '../../store/useBarLabStore';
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
  type EditorView,
  type LyricBlock,
  type LyricLine,
} from '../../types';
import { BeatDock } from '../beat/BeatDock';
import { IpadPencilPalette } from '../ipad/IpadPencilPalette';
import { CollabLyricArea } from './CollabLyricArea';
import { CollabProjectList } from './CollabProjectList';
import { CollabSideDrawer } from './CollabSideDrawer';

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
  ipadMode?: boolean;
  pencilActive?: boolean;
  onTogglePlaySignal?: () => void;
  onJumpBar?: (deltaBars: number) => void;
  onJumpSection?: (dir: -1 | 1) => void;
  onLoopSectionSignal?: () => void;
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
  ipadMode = false,
  pencilActive = false,
  onTogglePlaySignal,
  onJumpBar,
  onJumpSection,
  onLoopSectionSignal,
}: CollabWorkspaceProps) {
  const {
    songs,
    activeSongId,
    beats,
    user,
    rhymeHighlight,
    toggleRhymeHighlight,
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
  const [collabView, setCollabView] = useState<EditorView>('verse');
  const [collabScratchLeftOpen, setCollabScratchLeftOpen] = useState(false);
  const [collabScratchRightOpen, setCollabScratchRightOpen] = useState(false);
  const [scratchByProject, setScratchByProject] = useState<Record<string, string>>({});
  const [collabLeftOpen, setCollabLeftOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 || !ipadMode : true,
  );
  const [collabRightOpen, setCollabRightOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 || !ipadMode : true,
  );
  const [collabDockHidden, setCollabDockHidden] = useState(false);
  const [collabFeedback, setCollabFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const showCollabFeedback = useCallback((msg: string) => {
    setCollabFeedback(msg);
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setCollabFeedback(null), 1300);
  }, []);

  const lineRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());

  const loadProjects = async () => {
    setLoadingList(true);
    const res = await listCollabProjects();
    setLoadingList(false);
    if (res.ok) {
      setProjects(res.projects);
      if (!selectedId && res.projects.length > 0) setSelectedId(res.projects[0].id);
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
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (collabView !== 'scratchpad') {
      setCollabScratchLeftOpen(false);
      setCollabScratchRightOpen(false);
    }
  }, [collabView]);

  const currentScratchpad = useMemo(() => {
    if (!detail) return '';
    if (scratchByProject[detail.id] !== undefined) return scratchByProject[detail.id];
    try {
      return window.localStorage.getItem(`barlab_collab_scratch_${detail.id}`) ?? '';
    } catch {
      return '';
    }
  }, [detail, scratchByProject]);

  const handleChangeCollabScratch = useCallback((next: string) => {
    if (!detail) return;
    setScratchByProject((prev) => ({ ...prev, [detail.id]: next }));
    try {
      window.localStorage.setItem(`barlab_collab_scratch_${detail.id}`, next);
    } catch {
      // ignore storage quota errors
    }
  }, [detail]);

  const handleInsertScratchToVerse = (text: string) => {
    if (!detail || detail.blocks.length === 0) return;
    const targetBlock = detail.blocks.find((b) => b.id === activeTarget?.blockId) ?? detail.blocks[0];
    const targetLine = targetBlock.lines.find((l) => l.id === activeTarget?.lineId) ?? targetBlock.lines[targetBlock.lines.length - 1];
    const newLine = makeCollabLine(text);
    updateBlock(targetBlock.id, (b) => {
      if (!targetLine) return { ...b, lines: [...b.lines, newLine] };
      const idx = b.lines.findIndex((l) => l.id === targetLine.id);
      if (idx === -1) return { ...b, lines: [...b.lines, newLine] };
      const next = [...b.lines];
      next.splice(idx + 1, 0, newLine);
      return { ...b, lines: next };
    });
    setActiveTarget({ blockId: targetBlock.id, lineId: newLine.id });
  };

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
      const nextId = orderedLineIds[nextIdx];
      if (ipadMode && detail) {
        const owner = detail.blocks.find((b) => b.lines.some((l) => l.id === nextId));
        if (owner) setActiveTarget({ blockId: owner.id, lineId: nextId });
      }
      window.requestAnimationFrame(() => focusLineById(nextId));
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

  const addLineAfter = (blockId: string, afterLineId?: string): string => {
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
    return newLine.id;
  };

  const insertWordFromRhymeFinder = (word: string) => {
    if (!detail || detail.blocks.length === 0) return;
    const targetBlock = detail.blocks.find((b) => b.id === activeTarget?.blockId) ?? detail.blocks[0];
    const targetLine = targetBlock.lines.find((l) => l.id === activeTarget?.lineId) ?? targetBlock.lines[0];
    if (!targetLine) return;
    const cur = targetLine.takes[targetLine.activeTakeIndex]?.text ?? '';
    const sep = cur.length === 0 || /\s$/.test(cur) ? '' : ' ';
    updateBlock(targetBlock.id, (b) => ({
      ...b,
      lines: b.lines.map((l) =>
        l.id === targetLine.id
          ? { ...l, takes: l.takes.map((t, ti) => (ti === l.activeTakeIndex ? { ...t, text: `${cur}${sep}${word}` } : t)) }
          : l,
      ),
    }));
  };

  const handleCreateBlank = async () => {
    const res = await createCollabProject({ title: newTitle.trim() || `Collab ${projects.length + 1}`, bpm: 92, mood: '' });
    if (!res.ok || !res.projectId) return setError(res.error || 'Không tạo được project.');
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
      blocks: activePersonalSong.blocks.map((b) => ({ ...b, assignee: b.assignee || user?.handle })),
    });
    if (!res.ok || !res.projectId) return setError(res.error || 'Không đẩy được bài sang Collab.');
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
    if (!res.ok) return setError(res.error || 'Lưu thất bại.');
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
    if (!res.ok || !res.member) return setError(res.error || 'Không thêm được thành viên.');
    setMemberHandle('');
    setMembers((prev) =>
      prev.some((m) => m.userId === res.member!.userId)
        ? prev.map((m) => (m.userId === res.member!.userId ? res.member! : m))
        : [...prev, res.member!],
    );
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
    if (!res.ok || !res.comment) return setError(res.error || 'Không gửi được nhận xét.');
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

  const handleCollabApplySections = (sections: BeatSection[], barsPerLine: 1 | 2 = 1) => {
    if (!detail || sections.length === 0) return;
    const newBlocks = buildGridBlocksFromSections(sections, {
      bpm: detail.bpm || 92,
      beatsPerBar: detail.beat.beatsPerBar,
      firstBeatSec: detail.beat.firstBeatSec,
      barsPerLine,
      existingBlocks: detail.blocks,
      makeLineFn: makeCollabLine,
      uidFn: (p = 'blk') => `${p}_${Math.random().toString(36).slice(2, 9)}`,
    }).map((b) => ({ ...b, assignee: b.assignee || user?.handle }));
    setDetail({ ...detail, blocks: newBlocks });
    if (newBlocks[0]?.lines[0]) setActiveTarget({ blockId: newBlocks[0].id, lineId: newBlocks[0].lines[0].id });
  };

  const handleCollabStamp = (advance: boolean) => {
    if (!detail || detail.blocks.length === 0) return;
    const flat: Array<{ blockId: string; lineId: string }> = [];
    for (const b of detail.blocks) for (const l of b.lines) flat.push({ blockId: b.id, lineId: l.id });
    if (flat.length === 0) return;
    const curIdx = flat.findIndex((x) => x.blockId === activeTarget?.blockId && x.lineId === activeTarget?.lineId);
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

  const toggleCollabLeft = useCallback(() => {
    if (collabView === 'scratchpad') {
      setCollabScratchLeftOpen((prev) => {
        const next = !prev;
        if (next && window.innerWidth < 1280) setCollabScratchRightOpen(false);
        return next;
      });
      return;
    }
    const next = !collabLeftOpen;
    setCollabLeftOpen(next);
    if (next && (ipadMode || window.innerWidth < 1280) && window.innerWidth < 1280) setCollabRightOpen(false);
  }, [collabLeftOpen, collabView, ipadMode]);

  const toggleCollabRight = useCallback(() => {
    if (collabView === 'scratchpad') {
      setCollabScratchRightOpen((prev) => {
        const next = !prev;
        if (next && window.innerWidth < 1280) setCollabScratchLeftOpen(false);
        return next;
      });
      return;
    }
    const next = !collabRightOpen;
    setCollabRightOpen(next);
    if (next && (ipadMode || window.innerWidth < 1280) && window.innerWidth < 1280) setCollabLeftOpen(false);
  }, [collabRightOpen, collabView, ipadMode]);

  const handleRestartLoop = useCallback(() => {
    const target = detail?.beat.loopStartSec ?? detail?.blocks[0]?.startSec ?? 0;
    requestSeek(target, true, false);
    showCollabFeedback('↺ Đầu loop');
  }, [detail, requestSeek, showCollabFeedback]);

  const isCollabScratch = collabView === 'scratchpad' && Boolean(detail);
  const effectiveLeftOpen = isCollabScratch ? collabScratchLeftOpen : collabLeftOpen;
  const effectiveRightOpen = isCollabScratch ? collabScratchRightOpen : collabRightOpen;

  const projectListNode = (inDrawer: boolean) => (
    <CollabProjectList
      projects={projects}
      selectedId={selectedId}
      loadingList={loadingList}
      newTitle={newTitle}
      setNewTitle={setNewTitle}
      activePersonalSong={activePersonalSong}
      onSelectProject={(id) => {
        setSelectedId(id);
        if (inDrawer && (isCollabScratch || window.innerWidth < 1280)) {
          setCollabLeftOpen(false);
          setCollabScratchLeftOpen(false);
        }
      }}
      onRefresh={() => void loadProjects()}
      onCreateBlank={() => void handleCreateBlank()}
      onPushPersonalSong={() => void handlePushPersonalSong()}
      inDrawer={inDrawer}
    />
  );

  const sideDrawerNode = (inDrawer: boolean) => detail && (
    <CollabSideDrawer
      detail={detail}
      rightTab={rightTab}
      setRightTab={setRightTab}
      comments={comments}
      members={members}
      sharedBeats={sharedBeats}
      beats={beats}
      myRole={myRole}
      filterBlockId={filterBlockId}
      setFilterBlockId={setFilterBlockId}
      replyTarget={replyTarget}
      setReplyTarget={setReplyTarget}
      commentBody={commentBody}
      setCommentBody={setCommentBody}
      memberHandle={memberHandle}
      setMemberHandle={setMemberHandle}
      memberRole={memberRole}
      setMemberRole={setMemberRole}
      onPickRhymeWord={insertWordFromRhymeFinder}
      onSendComment={(e) => void handleSendComment(e)}
      onAddMember={(e) => void handleAddMember(e)}
      onRemoveMember={(userId) => {
        void removeCollabMember(detail.id, userId).then((ok) => {
          if (ok) setMembers((prev) => prev.filter((x) => x.userId !== userId));
        });
      }}
      onShareBeat={(beatId) => void handleShareBeat(beatId)}
      onUseSharedBeat={handleUseSharedBeat}
      inDrawer={inDrawer}
    />
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#12110f]">
      <div className={`flex-1 min-h-0 flex ${ipadMode ? 'flex-row relative' : 'flex-col md:flex-row relative'} overflow-hidden`}>
        {isCollabScratch ? (
          collabScratchLeftOpen && (
            <>
              <div className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45" onClick={() => setCollabScratchLeftOpen(false)} />
              <div className="fixed top-12 bottom-0 left-0 z-30 w-[min(86vw,290px)] shadow-2xl">{projectListNode(true)}</div>
            </>
          )
        ) : ipadMode ? (
          collabLeftOpen && (
            <>
              <div className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45 xl:hidden" onClick={() => setCollabLeftOpen(false)} />
              <div className="fixed top-12 bottom-0 left-0 z-30 w-[min(86vw,290px)] shadow-2xl xl:static xl:z-auto xl:w-[268px] xl:shrink-0 xl:shadow-none h-auto xl:h-full">{projectListNode(true)}</div>
            </>
          )
        ) : (
          collabLeftOpen && projectListNode(false)
        )}

        <CollabLyricArea
          detail={detail}
          loadingDetail={loadingDetail}
          saving={saving}
          error={error}
          notice={notice}
          members={members}
          rhymeHighlight={rhymeHighlight}
          currentPlaybackSec={currentPlaybackSec}
          activeTarget={activeTarget}
          setActiveTarget={setActiveTarget}
          lineRefs={lineRefs}
          onChangeTitle={(title) => detail && setDetail({ ...detail, title })}
          onReload={() => detail && void loadDetail(detail.id)}
          onPullToPersonal={handlePullToPersonal}
          onSave={() => void handleSave()}
          onUpdateBlock={updateBlock}
          onAddBlock={addBlock}
          onMoveBlock={moveBlock}
          onDeleteBlock={deleteBlock}
          onAddLineAfter={addLineAfter}
          onMoveFocus={moveFocus}
          onStampAndAdvance={() => handleCollabStamp(true)}
          onRequestSeek={requestSeek}
          onQuoteToChat={(target) => {
            setRightTab('chat');
            setReplyTarget(target);
            if (isCollabScratch) {
              setCollabScratchRightOpen(true);
              if (window.innerWidth < 1280) setCollabScratchLeftOpen(false);
            } else if (ipadMode) {
              setCollabRightOpen(true);
              if (window.innerWidth < 1280) setCollabLeftOpen(false);
            } else {
              setCollabRightOpen(true);
            }
          }}
          editorView={collabView}
          onChangeView={setCollabView}
          scratchpad={currentScratchpad}
          onChangeScratchpad={handleChangeCollabScratch}
          onInsertScratchToVerse={handleInsertScratchToVerse}
          leftOpen={effectiveLeftOpen}
          onToggleLeft={toggleCollabLeft}
          rightOpen={effectiveRightOpen}
          onToggleRight={toggleCollabRight}
          ipadMode={ipadMode}
        />

        {detail && (isCollabScratch ? (
          collabScratchRightOpen && (
            <>
              <div className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45" onClick={() => setCollabScratchRightOpen(false)} />
              <div className="fixed top-12 bottom-0 right-0 z-30 w-[min(90vw,360px)] shadow-2xl">{sideDrawerNode(true)}</div>
            </>
          )
        ) : ipadMode ? (
          collabRightOpen && (
            <>
              <div className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45 xl:hidden" onClick={() => setCollabRightOpen(false)} />
              <div className="fixed top-12 bottom-0 right-0 z-30 w-[min(90vw,360px)] shadow-2xl xl:static xl:z-auto xl:w-[340px] xl:shrink-0 xl:shadow-none h-auto xl:h-full">{sideDrawerNode(true)}</div>
            </>
          )
        ) : (
          collabRightOpen && sideDrawerNode(false)
        ))}
      </div>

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
          ipadMode={ipadMode}
          ipadDockHidden={ipadMode ? collabDockHidden : false}
          onToggleIpadDockHidden={() => setCollabDockHidden((v) => !v)}
          override={{
            song: { id: detail.id, bpm: detail.bpm, beat: detail.beat, blocks: detail.blocks },
            activeLine: activeTarget,
            onUpdateSongMeta: (patch) =>
              setDetail((prev) => (prev ? { ...prev, bpm: patch.bpm ?? prev.bpm, beat: patch.beat ?? prev.beat } : prev)),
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
            onOpenBeatPicker: () => {
              setRightTab('team');
              if (ipadMode) {
                setCollabRightOpen(true);
                if (window.innerWidth < 1280) setCollabLeftOpen(false);
              }
            },
          }}
        />
      )}

      {ipadMode && detail && (
        <IpadPencilPalette
          isPlaying={isPlaying}
          rhymeHighlight={rhymeHighlight}
          pencilActive={pencilActive}
          leftDrawerOpen={effectiveLeftOpen}
          rightDrawerOpen={effectiveRightOpen}
          dockHidden={collabDockHidden}
          onToggleDockHidden={() => setCollabDockHidden((v) => !v)}
          hasLoop={detail.beat.loopStartSec != null}
          onRestartLoop={handleRestartLoop}
          feedback={collabFeedback}
          onFeedback={showCollabFeedback}
          onTogglePlay={() => onTogglePlaySignal?.()}
          onJumpBar={(d) => onJumpBar?.(d)}
          onJumpSection={(d) => onJumpSection?.(d)}
          onTapTempo={onTapTempo}
          onStampAndAdvance={() => handleCollabStamp(true)}
          onLoopSection={() => onLoopSectionSignal?.()}
          onToggleRhyme={toggleRhymeHighlight}
          onToggleLeftDrawer={toggleCollabLeft}
          onToggleRightDrawer={toggleCollabRight}
        />
      )}
    </div>
  );
}
