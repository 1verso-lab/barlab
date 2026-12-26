import { Plus, RefreshCw, Share2, Users } from 'lucide-react';
import type { CollabProjectSummary, Song } from '../../types';

interface CollabProjectListProps {
  projects: CollabProjectSummary[];
  selectedId: string | null;
  loadingList: boolean;
  newTitle: string;
  setNewTitle: (v: string) => void;
  activePersonalSong: Song | undefined;
  onSelectProject: (id: string) => void;
  onRefresh: () => void;
  onCreateBlank: () => void;
  onPushPersonalSong: () => void;
  inDrawer?: boolean;
}

export function CollabProjectList({
  projects,
  selectedId,
  loadingList,
  newTitle,
  setNewTitle,
  activePersonalSong,
  onSelectProject,
  onRefresh,
  onCreateBlank,
  onPushPersonalSong,
  inDrawer = false,
}: CollabProjectListProps) {
  return (
    <aside
      className={
        inDrawer
          ? 'w-full h-full border-r border-[#322d26] bg-[#191714] flex flex-col'
          : 'w-full md:w-[268px] shrink-0 border-b md:border-b-0 md:border-r border-[#322d26] bg-[#191714] flex flex-col max-h-48 md:max-h-none'
      }
    >
      <div className="p-3 border-b border-[#322d26] space-y-2.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#f0be71]">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Dự án Collab ({projects.length})
          </span>
          <button onClick={onRefresh} className="text-[#9a9183] hover:text-[#f3ede0]">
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
            onClick={onCreateBlank}
            className="btn-primary px-2.5 py-1.5 rounded-lg"
            title="Tạo Collab project mới"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        {activePersonalSong && (
          <button
            onClick={onPushPersonalSong}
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
            onClick={() => onSelectProject(p.id)}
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
  );
}
