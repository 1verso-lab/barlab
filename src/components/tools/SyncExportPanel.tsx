import { useRef, useState } from 'react';
import { Cloud, Download, FileJson, FileText, Upload } from 'lucide-react';
import {
  downloadTextFile,
  exportAllToJson,
  exportSongToMarkdown,
  exportSongToTxt,
  parseImportJson,
} from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';

export function SyncExportPanel() {
  const {
    songs,
    activeSongId,
    punchlines,
    importData,
    bindings,
    user,
    syncNow,
    syncStatus,
    syncMessage,
    lastSyncedAt,
    setAuthModalOpen,
  } = useBarLabStore();
  const activeSong = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const safeSlug = (activeSong?.title || 'barlab-song')
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, '-')
    .replace(/^-|-$/g, '') || 'barlab-song';

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportJson(text);
      importData(parsed.songs, parsed.punchlines);
      setNotice(`Đã nhập ${parsed.songs.length} bài & ${parsed.punchlines.length} punchline.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Lỗi đọc file JSON.');
    }
    e.target.value = '';
  };

  return (
    <div className="h-full overflow-y-auto p-3 space-y-4">
      {/* Export bài hiện tại */}
      <section className="space-y-2">
        <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#e09f3e]">
          Xuất Lời &amp; Backup
        </h3>
        <div className="space-y-1.5">
          <button
            onClick={() => activeSong && downloadTextFile(`${safeSlug}.txt`, exportSongToTxt(activeSong))}
            className="w-full py-2 px-3 rounded border border-[#332f29] bg-[#161412] hover:border-[#e09f3e]/60 text-xs text-[#efe9dc] flex items-center gap-2 transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-[#e09f3e]" />
            Xuất bài này (.txt sạch)
          </button>
          <button
            onClick={() =>
              activeSong && downloadTextFile(`${safeSlug}.md`, exportSongToMarkdown(activeSong), 'text/markdown;charset=utf-8')
            }
            className="w-full py-2 px-3 rounded border border-[#332f29] bg-[#161412] hover:border-[#e09f3e]/60 text-xs text-[#efe9dc] flex items-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#81b29a]" />
            Xuất bài này (.md)
          </button>
          <button
            onClick={() =>
              downloadTextFile('barlab-backup.json', exportAllToJson(songs, punchlines), 'application/json;charset=utf-8')
            }
            className="w-full py-2 px-3 rounded border border-[#332f29] bg-[#161412] hover:border-[#e09f3e]/60 text-xs text-[#efe9dc] flex items-center gap-2 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-[#84a9c9]" />
            Sao lưu toàn bộ (.json)
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="w-full py-2 px-3 rounded border border-dashed border-[#464037] bg-[#161412] hover:border-[#e09f3e]/60 text-xs text-[#a0988a] hover:text-[#efe9dc] flex items-center gap-2 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Nhập bản sao lưu (.json)
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => void handleImportFile(e)} className="hidden" />
        </div>
        {notice && <p className="text-[11px] font-mono text-[#81b29a]">{notice}</p>}
      </section>

      {/* Trạng thái Cloudflare Edge */}
      <section className="p-3 rounded border border-[#332f29] bg-[#161412] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#81b29a]">
            <Cloud className="w-3.5 h-3.5" />
            Cloudflare Sync
          </div>
          <span className="font-mono text-[9px] text-[#8c8477]">
            {user ? user.handle : 'chưa đăng nhập'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
          {([
            ['D1 Database', bindings.d1],
            ['KV Sessions', bindings.kv],
            ['R2 Memos', bindings.r2],
            ['Workers AI', bindings.ai],
          ] as const).map(([label, ok]) => (
            <div
              key={label}
              className={`px-2 py-1 rounded border flex items-center justify-between ${
                ok
                  ? 'border-[#6c9a8b]/40 bg-[#6c9a8b]/10 text-[#81b29a]'
                  : 'border-[#2c2822] bg-[#141311] text-[#6f685d]'
              }`}
            >
              <span>{label}</span>
              <span>{ok ? 'ON' : 'OFF'}</span>
            </div>
          ))}
        </div>

        <button
          onClick={() => (user ? void syncNow() : setAuthModalOpen(true))}
          disabled={syncStatus === 'syncing'}
          className="w-full py-1.5 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/15 hover:bg-[#6c9a8b]/25 text-[#81b29a] font-mono text-xs disabled:opacity-50"
        >
          {user ? (syncStatus === 'syncing' ? 'ĐANG ĐỒNG BỘ...' : 'ĐỒNG BỘ NGAY (D1)') : 'ĐĂNG NHẬP / PASSCODE'}
        </button>

        {syncMessage && <p className="text-[10px] font-mono text-[#a0988a]">{syncMessage}</p>}
        {lastSyncedAt && (
          <p className="text-[9px] font-mono text-[#6f685d]">
            Lần cuối: {new Date(lastSyncedAt).toLocaleString('vi-VN')}
          </p>
        )}
      </section>
    </div>
  );
}
