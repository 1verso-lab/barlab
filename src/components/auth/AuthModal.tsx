import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { askAiAssist, createInvite, deleteInvite, listInvites, logoutCloud } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';
import { CustomSelect } from '../ui/CustomSelect';
import type { InviteEntry } from '../../types';

const DEFAULT_AI_MODEL_OPTIONS = [
  { value: 'auto', label: 'Auto (Ưu tiên viết lời mạnh nhất)', meta: 'FREE' },
  { value: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B', meta: 'Tiếng Việt mượt' },
  { value: 'z-ai/glm-5.3:free', label: 'GLM 5.3', meta: 'Câu chữ sắc' },
  { value: 'google/gemma-4-26b-a4b-it:free', label: 'Gemma 4 26B A4B', meta: 'Nhanh' },
  { value: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'Nemotron 3 Ultra 550B', meta: 'Mạnh' },
  { value: 'openrouter/free', label: 'OpenRouter Free Router', meta: 'Tự chọn' },
];

const AI_TONE_OPTIONS = [
  { value: 'đời thường, sắc gọn', label: 'Đời thường, sắc gọn' },
  { value: 'tự sự, điện ảnh, sâu lắng', label: 'Tự sự, điện ảnh, sâu lắng' },
  { value: 'thơ mộng, jazz đêm muộn', label: 'Thơ mộng, jazz đêm muộn' },
  { value: 'flex tinh tế, chơi chữ gắt', label: 'Flex tinh tế, chơi chữ gắt' },
  { value: 'bình thản, tối giản, giàu hình ảnh', label: 'Tối giản, giàu hình ảnh' },
];

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    user,
    setUser,
    bindings,
    syncNow,
    pullFromCloud,
    syncStatus,
    syncMessage,
    lastSyncedAt,
    openRouterKey,
    aiModel,
    aiTone,
    setAiSettings,
  } = useBarLabStore();

  const [tab, setTab] = useState<'account' | 'invites' | 'ai'>('account');
  const [invites, setInvites] = useState<InviteEntry[]>([]);
  const [label, setLabel] = useState('');
  const [maxUses, setMaxUses] = useState(5);
  const [busy, setBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ ok: boolean; text: string; provider?: string } | null>(null);
  const [modelOptions, setModelOptions] = useState(DEFAULT_AI_MODEL_OPTIONS);

  // Tự tải danh sách model :free đang hoạt động trực tiếp từ OpenRouter khi mở tab AI
  useEffect(() => {
    if (!authModalOpen || tab !== 'ai') return;
    let active = true;
    fetch('https://openrouter.ai/api/v1/models')
      .then((r) => r.json())
      .then((data: { data?: Array<{ id: string; name?: string }> }) => {
        if (!active || !Array.isArray(data?.data)) return;
        const liveFree = data.data
          .filter((m) => m.id.endsWith(':free') || m.id === 'openrouter/free')
          .filter((m) => !m.id.startsWith('~'));
        if (liveFree.length === 0) return;

        const existingIds = new Set(DEFAULT_AI_MODEL_OPTIONS.map((o) => o.value));
        const liveIds = new Set(liveFree.map((m) => m.id));
        const keptDefaults = DEFAULT_AI_MODEL_OPTIONS.filter(
          (o) => o.value === 'auto' || liveIds.has(o.value),
        );
        const extras = liveFree
          .filter((m) => !existingIds.has(m.id))
          .map((m) => ({
            value: m.id,
            label: (m.name || m.id).replace(/\s*\(free\)\s*/i, ''),
            meta: 'FREE',
          }));
        const merged = [...keptDefaults, ...extras];
        setModelOptions(merged);
        // Nếu model đang lưu không còn trong danh sách live, tự trả về 'auto'
        if (aiModel !== 'auto' && !liveIds.has(aiModel)) {
          setAiSettings({ aiModel: 'auto' });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authModalOpen, tab]);

  const isOwner = user?.role === 'owner';

  const refreshInvites = async () => {
    const res = await listInvites();
    if (res.ok) setInvites(res.invites);
  };

  useEffect(() => {
    if (!authModalOpen || !user) return;
    setError(null);
    setNotice(null);
    setMaxUses(isOwner ? 5 : 1);
    if (tab === 'invites') {
      void refreshInvites();
    }
  }, [authModalOpen, user, tab, isOwner]);

  if (!authModalOpen || !user) return null;

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await createInvite({ label, maxUses, daysValid: 14 });
    setBusy(false);
    if (!res.ok || !res.invite) {
      setError(res.error || 'Không tạo được mã mời.');
      return;
    }
    setLabel('');
    setInvites((prev) => [res.invite!, ...prev]);
    setNotice(`Đã tạo mã ${res.invite.code} (hạn 14 ngày).`);
  };

  const handleCopyLink = async (code: string) => {
    const url = `${window.location.origin}/?invite=${code}`;
    await navigator.clipboard?.writeText(url);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode((p) => (p === code ? null : p)), 2000);
  };

  const handleRevoke = async (code: string) => {
    const ok = await deleteInvite(code);
    if (ok) {
      setInvites((prev) => prev.filter((i) => i.code !== code));
    }
  };

  const handleLogout = async () => {
    await logoutCloud();
    setUser(null);
    setAuthModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setAuthModalOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#464037] bg-[#1c1a17] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2c2822]">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#e09f3e]">
            <Cloud className="w-4 h-4" />
            Tài khoản &amp; Mã mời
          </div>
          <button
            onClick={() => setAuthModalOpen(false)}
            className="text-[#8c8477] hover:text-[#efe9dc]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs: Tài khoản | Mã mời | Cài đặt AI */}
        <div className="grid grid-cols-3 border-b border-[#2c2822] bg-[#161412]">
          <button
            onClick={() => setTab('account')}
            className={`py-2.5 text-[11px] font-medium border-b-2 transition-colors ${
              tab === 'account'
                ? 'border-[#e2a241] text-[#f3ede0] bg-[#211e1a]'
                : 'border-transparent text-[#8c8477] hover:text-[#f3ede0]'
            }`}
          >
            Tài khoản
          </button>
          <button
            onClick={() => setTab('invites')}
            className={`py-2.5 text-[11px] font-medium border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'invites'
                ? 'border-[#e2a241] text-[#f3ede0] bg-[#211e1a]'
                : 'border-transparent text-[#8c8477] hover:text-[#f3ede0]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Mã mời
          </button>
          <button
            onClick={() => setTab('ai')}
            className={`py-2.5 text-[11px] font-medium border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'ai'
                ? 'border-[#e2a241] text-[#f0be71] bg-[#211e1a]'
                : 'border-transparent text-[#8c8477] hover:text-[#f3ede0]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Cài đặt AI
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75dvh] overflow-y-auto">
          {tab === 'ai' ? (
            <div className="space-y-4">
              <div className="p-3 rounded-xl border border-[#353029] bg-[#141310] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-mono text-[10px] uppercase tracking-wider text-[#e2a241]">
                    OpenRouter API Key (Free Tier)
                  </label>
                  <a
                    href="https://openrouter.ai/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[10px] text-[#8fc2b1] hover:underline"
                  >
                    Lấy key →
                  </a>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={openRouterKey}
                    onChange={(e) => setAiSettings({ openRouterKey: e.target.value })}
                    placeholder="sk-or-v1-..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#1c1a17] border border-[#353029] font-mono text-xs text-[#f3ede0] placeholder:text-[#665e53]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="p-2 rounded-lg border border-[#353029] bg-[#1c1a17] text-[#aba293] hover:text-[#f3ede0]"
                    title={showKey ? 'Ẩn key' : 'Hiện key'}
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  {openRouterKey && (
                    <button
                      type="button"
                      onClick={() => setAiSettings({ openRouterKey: '' })}
                      className="p-2 rounded-lg border border-[#353029] bg-[#1c1a17] text-[#9a9183] hover:text-[#f2a089]"
                      title="Xóa key"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#8c8477] leading-relaxed">
                  Key lưu cục bộ trên trình duyệt của bạn, tự động dùng toàn bộ model <span className="text-[#f3ede0]">:free</span> mạnh nhất về ngôn ngữ &amp; câu chữ. Nếu trống sẽ fallback sang Workers AI.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#9a9183]">
                  Model ưu tiên (Free Tier)
                </label>
                <CustomSelect
                  size="md"
                  value={aiModel}
                  onChange={(v) => setAiSettings({ aiModel: v })}
                  className="w-full"
                  ariaLabel="Chọn model AI free tier"
                  options={modelOptions}
                />
                <p className="text-[11px] text-[#756d61]">
                  Chế độ <b>Auto</b> tự xoay vòng các model <code>:free</code> đang hoạt động: Gemma 4 31B → GLM 5.3 → Gemma 4 26B → Nemotron 3 Ultra → <code>openrouter/free</code>.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#9a9183]">
                  Văn phong trau chuốt mặc định
                </label>
                <CustomSelect
                  size="md"
                  value={aiTone}
                  onChange={(v) => setAiSettings({ aiTone: v })}
                  className="w-full"
                  ariaLabel="Chọn văn phong AI"
                  options={AI_TONE_OPTIONS}
                />
              </div>

              <button
                type="button"
                disabled={testingAi}
                onClick={async () => {
                  setTestingAi(true);
                  setAiTestResult(null);
                  const res = await askAiAssist('', 'test', aiTone, {
                    openRouterKey,
                    model: aiModel,
                  });
                  setTestingAi(false);
                  if (res.ok && res.text) {
                    setAiTestResult({ ok: true, text: res.text, provider: res.provider });
                  } else {
                    setAiTestResult({ ok: false, text: res.message || 'Không kết nối được.' });
                  }
                }}
                className="btn-primary w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-2"
              >
                {testingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Kiểm tra kết nối AI
              </button>

              {aiTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    aiTestResult.ok
                      ? 'border-[#6f9e8e]/50 bg-[#6f9e8e]/10 text-[#b4dfd0]'
                      : 'border-[#d46642]/50 bg-[#d46642]/10 text-[#f2a089]'
                  }`}
                >
                  {aiTestResult.provider && (
                    <div className="font-mono text-[10px] text-[#e2a241]">
                      Model: {aiTestResult.provider}
                    </div>
                  )}
                  <p className="leading-relaxed">{aiTestResult.text}</p>
                </div>
              )}
            </div>
          ) : tab === 'account' ? (
            <>
              <div className="p-3 rounded-lg border border-[#332f29] bg-[#141311] flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[#efe9dc]">
                      {user.displayName || user.handle}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase border ${
                        isOwner
                          ? 'border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e]'
                          : 'border-[#3a342c] text-[#a0988a]'
                      }`}
                    >
                      {isOwner ? 'OWNER' : 'MEMBER'}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[#8c8477] mt-0.5">@{user.handle}</div>
                </div>
                <button
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#332f29] hover:border-[#d1603d]/60 text-xs font-mono text-[#a0988a] hover:text-[#f2a089]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px]">
                {([
                  ['D1', bindings.d1],
                  ['KV', bindings.kv],
                  ['R2', bindings.r2],
                  ['AI', bindings.ai],
                ] as const).map(([k, ok]) => (
                  <div
                    key={k}
                    className={`py-1 rounded border text-center ${
                      ok
                        ? 'border-[#6c9a8b]/50 bg-[#6c9a8b]/15 text-[#8fc2b1]'
                        : 'border-[#2c2822] bg-[#141311] text-[#6f685d]'
                    }`}
                  >
                    {k}: {ok ? 'ON' : 'OFF'}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void syncNow()}
                  disabled={syncStatus === 'syncing'}
                  className="py-2 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/20 hover:bg-[#6c9a8b]/30 text-[#8fc2b1] font-mono text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Đồng bộ D1
                </button>
                <button
                  onClick={() => void pullFromCloud()}
                  disabled={syncStatus === 'syncing'}
                  className="py-2 rounded border border-[#3a342c] bg-[#211e1a] hover:border-[#e09f3e]/60 text-[#efe9dc] font-mono text-xs disabled:opacity-50"
                >
                  Tải từ Cloud
                </button>
              </div>

              {syncMessage && <p className="text-xs font-mono text-[#a0988a]">{syncMessage}</p>}
              {lastSyncedAt && (
                <p className="text-[10px] font-mono text-[#6f685d]">
                  Lần cuối: {new Date(lastSyncedAt).toLocaleString('vi-VN')}
                </p>
              )}
            </>
          ) : (
            <>
              <form onSubmit={(e) => void handleCreateInvite(e)} className="space-y-2.5 p-3 rounded-lg border border-[#332f29] bg-[#141311]">
                <div className="font-mono text-[10px] text-[#e09f3e] uppercase tracking-wider">
                  Tạo mã mời mới
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ghi chú (vd: gửi cho Minh)"
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded bg-[#1c1a17] border border-[#332f29] text-xs text-[#efe9dc] placeholder:text-[#5e584e]"
                  />
                  <CustomSelect
                    size="xs"
                    value={String(maxUses)}
                    onChange={(v) => setMaxUses(Number(v))}
                    className="w-24"
                    ariaLabel="Số lượt sử dụng mã mời"
                    options={[
                      { value: '1', label: '1 lượt' },
                      ...(isOwner
                        ? [
                            { value: '5', label: '5 lượt' },
                            { value: '10', label: '10 lượt' },
                          ]
                        : []),
                    ]}
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#e09f3e] font-mono text-[11px] disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tạo mã
                  </button>
                </div>
              </form>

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

              <div className="space-y-2">
                {invites.map((inv) => {
                  const expired = inv.expiresAt < Date.now();
                  const full = inv.usesCount >= inv.maxUses;
                  return (
                    <div
                      key={inv.code}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#2c2822] bg-[#141311]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <span className="text-[#e09f3e] font-semibold tracking-wider">{inv.code}</span>
                          <span className="text-[10px] text-[#8c8477]">
                            {inv.usesCount}/{inv.maxUses} lượt
                          </span>
                          {(expired || full) && (
                            <span className="text-[9px] text-[#f2a089]">
                              {expired ? 'HẾT HẠN' : 'HẾT LƯỢT'}
                            </span>
                          )}
                        </div>
                        {inv.label && <div className="text-[11px] text-[#a0988a] truncate">{inv.label}</div>}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => void handleCopyLink(inv.code)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#332f29] hover:border-[#e09f3e]/60 text-[10px] font-mono text-[#d3cbbd]"
                          title="Copy link mời"
                        >
                          {copiedCode === inv.code ? (
                            <>
                              <Check className="w-3 h-3 text-[#8fc2b1]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Link
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => void handleRevoke(inv.code)}
                          className="p-1 rounded hover:bg-[#d1603d]/20 text-[#6f685d] hover:text-[#f2a089]"
                          title="Thu hồi mã mời"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {invites.length === 0 && (
                  <p className="text-xs text-[#6f685d] text-center py-6">
                    Chưa có mã mời nào. Bấm &quot;Tạo mã&quot; để mời bạn bè dùng không gian riêng.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
