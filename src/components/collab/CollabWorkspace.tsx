import { useEffect, useState } from 'react';
import {
  Disc3,
  Download,
  Loader2,
  MessageSquare,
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
import { useBarLabStore } from '../../store/useBarLabStore';
import {
  BLOCK_TYPE_LABELS,
  type CollabComment,
  type CollabMember,
  type CollabProjectDetail,
  type CollabProjectSummary,
  type CollabSharedBeat,
  type LyricBlock,
} from '../../types';

export function CollabWorkspace() {
  const { songs, activeSongId, beats, user, importData, setWorkspaceMode } = useBarLabStore();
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

  const [rightTab, setRightTab] = useState<'chat' | 'team'>('chat');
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

  const updateBlock = (blockId: string, updater: (b: LyricBlock) => LyricBlock) => {
    setDetail((prev) =>
      prev ? { ...prev, blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)) } : prev,
    );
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
    });
    if (res.ok && res.sharedBeat) {
      setSharedBeats((prev) => [res.sharedBeat!, ...prev]);
      setNotice(`Đã chia sẻ beat "${item.title}" vào kho chung.`);
    }
  };

  const visibleComments = filterBlockId
    ? comments.filter((c) => c.blockId === filterBlockId)
    : comments;

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-[#141311]">
      {/* Cột trái: Danh sách Collab Projects */}
      <aside className="w-full md:w-[248px] shrink-0 border-b md:border-b-0 md:border-r border-[#332f29] bg-[#191714] flex flex-col max-h-48 md:max-h-none">
        <div className="p-2.5 border-b border-[#332f29] space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#e09f3e]">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Collab ({projects.length})
            </span>
            <button onClick={() => void loadProjects()} className="text-[#8c8477] hover:text-[#efe9dc]">
              <RefreshCw className={`w-3 h-3 ${loadingList ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên project..."
              className="flex-1 min-w-0 px-2 py-1 rounded bg-[#141311] border border-[#2c2822] text-xs text-[#efe9dc]"
            />
            <button
              onClick={() => void handleCreateBlank()}
              className="px-2 py-1 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]"
              title="Tạo Collab project mới"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {activePersonalSong && (
            <button
              onClick={() => void handlePushPersonalSong()}
              className="w-full py-1.5 rounded border border-dashed border-[#6c9a8b]/60 bg-[#6c9a8b]/10 hover:bg-[#6c9a8b]/20 text-[#8fc2b1] font-mono text-[10px] flex items-center justify-center gap-1"
            >
              <Share2 className="w-3 h-3" />
              Đẩy &quot;{activePersonalSong.title.slice(0, 14)}&quot; sang Collab
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              className={`w-full text-left rounded border p-2.5 transition-colors ${
                selectedId === p.id
                  ? 'border-[#e09f3e]/60 bg-[#24201b]'
                  : 'border-[#2c2822] bg-[#1c1a17] hover:border-[#464037]'
              }`}
            >
              <div className="text-xs font-medium text-[#efe9dc] truncate">{p.title}</div>
              <div className="flex items-center gap-2 mt-1 font-mono text-[9px] text-[#8c8477]">
                <span className="text-[#e09f3e]">{p.bpm} BPM</span>
                <span>{p.memberCount} tv</span>
                <span>{p.commentCount}cmt</span>
              </div>
            </button>
          ))}
          {projects.length === 0 && !loadingList && (
            <p className="text-[11px] text-[#6f685d] text-center py-6 px-2">
              Chưa có project collab. Tạo mới hoặc đẩy 1 bài cá nhân sang đây!
            </p>
          )}
        </div>
      </aside>

      {/* Giữa: Trình soạn lời chung + Phân vai ngay trên từng Block */}
      <main className="flex-1 min-w-0 overflow-y-auto studio-grid-bg p-4 sm:p-6">
        {loadingDetail ? (
          <div className="py-20 flex items-center justify-center gap-2 font-mono text-xs text-[#a0988a]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Đang tải project chung...
          </div>
        ) : !detail ? (
          <div className="py-20 text-center text-xs text-[#6f685d]">
            Chọn hoặc tạo 1 project collab bên trái để bắt đầu làm chung.
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4 pb-12">
            {/* Header bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2c2822]">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <input
                  type="text"
                  value={detail.title}
                  onChange={(e) => setDetail({ ...detail, title: e.target.value })}
                  className="bg-transparent text-base font-semibold text-[#efe9dc] px-1.5 py-0.5 rounded border border-transparent hover:border-[#332f29] focus:border-[#e09f3e]/50"
                />
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#23201c] border border-[#332f29] text-[#e09f3e]">
                  {detail.bpm} BPM
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => void loadDetail(detail.id)}
                  className="p-1.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#efe9dc]"
                  title="Tải mới từ D1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handlePullToPersonal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#332f29] text-[#d3cbbd] hover:border-[#6c9a8b]/60 font-mono text-[10px]"
                  title="Chép bản này về không gian cá nhân"
                >
                  <Download className="w-3 h-3" />
                  Chép về cá nhân
                </button>
                <button
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#e09f3e]/65 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#e09f3e] font-mono text-[10px] disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                  LƯU CHUNG
                </button>
              </div>
            </div>

            {error && (
              <div className="p-2 rounded border border-[#d1603d]/50 bg-[#d1603d]/10 text-xs text-[#f2a089]">
                {error}
              </div>
            )}
            {notice && (
              <div className="p-2 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/10 text-xs text-[#a5d2c0]">
                {notice}
              </div>
            )}

            {/* Blocks */}
            {detail.blocks.map((block) => (
              <section
                key={block.id}
                className="rounded-lg border border-[#36312a] bg-[#1b1916]/95 overflow-hidden"
              >
                <div className="px-3.5 py-2 border-b border-[#2b2722] bg-[#211e1a] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded border border-[#e09f3e]/45 bg-[#e09f3e]/10 font-mono text-[10px] uppercase text-[#e09f3e]">
                      {BLOCK_TYPE_LABELS[block.type]}
                    </span>
                    <span className="text-sm font-medium text-[#efe9dc]">{block.label}</span>
                  </div>

                  {/* Phân vai người phụ trách ngay trên đầu Block */}
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <select
                      value={block.assignee ?? ''}
                      onChange={(e) =>
                        updateBlock(block.id, (b) => ({ ...b, assignee: e.target.value || undefined }))
                      }
                      className="bg-[#141311] border border-[#332f29] rounded px-2 py-0.5 text-[#8fc2b1]"
                      title="Phân vai người phụ trách block này"
                    >
                      <option value="">Chưa phân vai</option>
                      {members.map((m) => (
                        <option key={m.userId} value={m.handle}>
                          @{m.handle} ({m.role})
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => {
                        setRightTab('chat');
                        setReplyTarget({ blockId: block.id, blockLabel: block.label });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#332f29] text-[#a0988a] hover:text-[#e09f3e]"
                      title="Nhận xét về block này"
                    >
                      <MessageSquare className="w-3 h-3" />
                      Góp ý
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[#23201c]">
                  {block.lines.map((line, idx) => {
                    const text = line.takes[line.activeTakeIndex]?.text ?? '';
                    return (
                      <div key={line.id} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-[#1e1c18]">
                        <span className="font-mono text-[10px] text-[#5e584e] w-5 text-right select-none">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={text}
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
                          placeholder="..."
                          className="flex-1 min-w-0 bg-transparent text-sm text-[#efe9dc] placeholder:text-[#554f46] py-0.5 focus:outline-none"
                        />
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
                            className="p-1 rounded text-[#6f685d] hover:text-[#e09f3e] opacity-0 group-hover:opacity-100 transition-opacity"
                            title="Trích dẫn câu này vào khung nhận xét"
                          >
                            <Quote className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Cột phải: Trao đổi theo Block/Câu & Beat chung / Thành viên */}
      {detail && (
        <aside className="w-full md:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-[#332f29] bg-[#191714] flex flex-col max-h-80 md:max-h-none">
          <div className="grid grid-cols-2 border-b border-[#332f29] shrink-0">
            <button
              onClick={() => setRightTab('chat')}
              className={`py-2.5 text-[10px] font-mono uppercase tracking-wider border-b-2 flex items-center justify-center gap-1.5 ${
                rightTab === 'chat'
                  ? 'border-[#e09f3e] text-[#e09f3e] bg-[#211e1a]'
                  : 'border-transparent text-[#8c8477]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Trao đổi ({comments.length})
            </button>
            <button
              onClick={() => setRightTab('team')}
              className={`py-2.5 text-[10px] font-mono uppercase tracking-wider border-b-2 flex items-center justify-center gap-1.5 ${
                rightTab === 'team'
                  ? 'border-[#e09f3e] text-[#e09f3e] bg-[#211e1a]'
                  : 'border-transparent text-[#8c8477]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Nhóm &amp; Beat
            </button>
          </div>

          {rightTab === 'chat' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-2 border-b border-[#2b2722] shrink-0">
                <select
                  value={filterBlockId}
                  onChange={(e) => setFilterBlockId(e.target.value)}
                  className="w-full bg-[#141311] border border-[#2c2822] rounded px-2 py-1 text-[10px] font-mono text-[#a0988a]"
                >
                  <option value="">Tất cả nhận xét</option>
                  {detail.blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      Lọc: {b.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {visibleComments.map((c) => (
                  <div key={c.id} className="rounded-lg border border-[#2c2822] bg-[#141311] p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[9px]">
                      <span className="text-[#e09f3e]">@{c.handle}</span>
                      {c.blockLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-[#23201c] text-[#8fc2b1]">
                          {c.blockLabel}
                        </span>
                      )}
                    </div>
                    {c.quoteText && (
                      <blockquote className="text-[11px] text-[#a0988a] italic border-l-2 border-[#e09f3e]/50 pl-2">
                        &ldquo;{c.quoteText}&rdquo;
                      </blockquote>
                    )}
                    <p className="text-xs text-[#efe9dc] leading-relaxed">{c.body}</p>
                  </div>
                ))}
                {visibleComments.length === 0 && (
                  <p className="text-xs text-[#6f685d] text-center py-8">
                    Chưa có nhận xét nào. Bấm icon trích dẫn trên câu lời để góp ý cụ thể!
                  </p>
                )}
              </div>

              <form onSubmit={(e) => void handleSendComment(e)} className="p-2.5 border-t border-[#2b2722] space-y-1.5 shrink-0">
                {replyTarget && (
                  <div className="flex items-start justify-between gap-2 px-2 py-1 rounded bg-[#23201c] border border-[#3a342c] text-[10px]">
                    <div className="min-w-0">
                      <span className="font-mono text-[#8fc2b1]">{replyTarget.blockLabel}</span>
                      {replyTarget.quoteText && (
                        <div className="text-[#a0988a] truncate italic">&ldquo;{replyTarget.quoteText}&rdquo;</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      className="text-[#6f685d] hover:text-[#efe9dc]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Nhận xét / trao đổi..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#141311] border border-[#332f29] text-xs text-[#efe9dc]"
                  />
                  <button
                    type="submit"
                    className="p-2 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/20 text-[#e09f3e]"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {/* Thành viên */}
              <section className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#e09f3e]">
                  Thành viên ({members.length})
                </div>
                <form onSubmit={(e) => void handleAddMember(e)} className="flex gap-1.5">
                  <input
                    type="text"
                    value={memberHandle}
                    onChange={(e) => setMemberHandle(e.target.value)}
                    placeholder="@handle"
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-[#141311] border border-[#2c2822] text-xs text-[#efe9dc]"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as 'artist' | 'producer' | 'mixer')}
                    className="bg-[#141311] border border-[#2c2822] rounded px-1.5 py-1 font-mono text-[10px] text-[#a0988a]"
                  >
                    <option value="artist">Artist</option>
                    <option value="producer">Producer</option>
                    <option value="mixer">Mixer</option>
                  </select>
                  <button
                    type="submit"
                    className="px-2 py-1 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]"
                    title="Thêm thành viên"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="space-y-1.5">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded border border-[#2c2822] bg-[#141311] text-xs"
                    >
                      <div className="min-w-0">
                        <span className="text-[#efe9dc]">{m.displayName}</span>
                        <span className="font-mono text-[10px] text-[#8c8477] ml-1.5">@{m.handle}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[9px] uppercase text-[#e09f3e]">{m.role}</span>
                        {myRole === 'owner' && m.role !== 'owner' && (
                          <button
                            onClick={async () => {
                              const ok = await removeCollabMember(detail.id, m.userId);
                              if (ok) setMembers((prev) => prev.filter((x) => x.userId !== m.userId));
                            }}
                            className="text-[#6f685d] hover:text-[#f2a089]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Kho Beat chung */}
              <section className="space-y-2 pt-2 border-t border-[#2b2722]">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#8fc2b1] flex items-center gap-1.5">
                  <Disc3 className="w-3.5 h-3.5" />
                  Kho Beat chung ({sharedBeats.length})
                </div>

                {beats.length > 0 && (
                  <div className="flex gap-1.5">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          void handleShareBeat(e.target.value);
                          e.target.value = '';
                        }
                      }}
                      className="w-full bg-[#141311] border border-[#2c2822] rounded px-2 py-1 text-[11px] text-[#d3cbbd]"
                    >
                      <option value="">+ Đưa beat từ kho riêng vào...</option>
                      {beats.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} {b.bpm ? `(${b.bpm} BPM)` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  {sharedBeats.map((sb) => (
                    <div key={sb.id} className="p-2 rounded border border-[#2c2822] bg-[#141311]">
                      <div className="text-xs text-[#efe9dc] truncate">{sb.title}</div>
                      <div className="font-mono text-[9px] text-[#8c8477] mt-0.5">
                        bởi @{sb.uploaderHandle}
                        {typeof sb.meta?.bpm === 'number' ? ` · ${sb.meta.bpm} BPM` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
