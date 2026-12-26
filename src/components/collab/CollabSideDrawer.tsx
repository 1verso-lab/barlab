import { Disc3, Highlighter, MessageSquare, Play, Send, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { BeatItem, CollabComment, CollabMember, CollabProjectDetail, CollabSharedBeat } from '../../types';
import { RhymeFinder } from '../tools/RhymeFinder';
import { CustomSelect } from '../ui/CustomSelect';

interface CollabSideDrawerProps {
  detail: CollabProjectDetail;
  rightTab: 'chat' | 'rhyme' | 'team';
  setRightTab: (tab: 'chat' | 'rhyme' | 'team') => void;
  comments: CollabComment[];
  members: CollabMember[];
  sharedBeats: CollabSharedBeat[];
  beats: BeatItem[];
  myRole: string;
  filterBlockId: string;
  setFilterBlockId: (id: string) => void;
  replyTarget: { blockId?: string; blockLabel?: string; quoteText?: string } | null;
  setReplyTarget: (t: { blockId?: string; blockLabel?: string; quoteText?: string } | null) => void;
  commentBody: string;
  setCommentBody: (v: string) => void;
  memberHandle: string;
  setMemberHandle: (v: string) => void;
  memberRole: 'artist' | 'producer' | 'mixer';
  setMemberRole: (v: 'artist' | 'producer' | 'mixer') => void;
  onPickRhymeWord: (word: string) => void;
  onSendComment: (e: React.FormEvent) => void;
  onAddMember: (e: React.FormEvent) => void;
  onRemoveMember: (userId: string) => void;
  onShareBeat: (beatId: string) => void;
  onUseSharedBeat: (sb: CollabSharedBeat) => void;
  inDrawer?: boolean;
}

export function CollabSideDrawer({
  detail,
  rightTab,
  setRightTab,
  comments,
  members,
  sharedBeats,
  beats,
  myRole,
  filterBlockId,
  setFilterBlockId,
  replyTarget,
  setReplyTarget,
  commentBody,
  setCommentBody,
  memberHandle,
  setMemberHandle,
  memberRole,
  setMemberRole,
  onPickRhymeWord,
  onSendComment,
  onAddMember,
  onRemoveMember,
  onShareBeat,
  onUseSharedBeat,
  inDrawer = false,
}: CollabSideDrawerProps) {
  const visibleComments = filterBlockId ? comments.filter((c) => c.blockId === filterBlockId) : comments;

  return (
    <aside
      className={
        inDrawer
          ? 'w-full h-full border-l border-[#322d26] bg-[#191714] flex flex-col'
          : 'w-full md:w-[340px] shrink-0 border-t md:border-t-0 md:border-l border-[#322d26] bg-[#191714] flex flex-col max-h-80 md:max-h-none'
      }
    >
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
          <RhymeFinder onPickWord={onPickRhymeWord} />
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
                    <span className="px-1.5 py-0.5 rounded bg-[#23201c] text-[#8fc2b1]">{c.blockLabel}</span>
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

          <form onSubmit={onSendComment} className="p-3 border-t border-[#2b2722] space-y-2 shrink-0">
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
            <form onSubmit={onAddMember} className="flex gap-1.5">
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
              <button type="submit" className="btn-primary px-2.5 py-1.5 rounded-lg" title="Thêm thành viên">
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
                        onClick={() => onRemoveMember(m.userId)}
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
                  if (beatId) onShareBeat(beatId);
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
                <div
                  key={sb.id}
                  className="p-2.5 rounded-lg border border-[#2e2923] bg-[#141310] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#f3ede0] truncate">{sb.title}</div>
                    <div className="font-mono text-[10px] text-[#9a9183] mt-0.5">
                      bởi @{sb.uploaderHandle}
                      {typeof sb.meta?.bpm === 'number' ? ` · ${sb.meta.bpm} BPM` : ''}
                    </div>
                  </div>
                  {typeof sb.meta?.blobKey === 'string' && (
                    <button
                      onClick={() => onUseSharedBeat(sb)}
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
  );
}
