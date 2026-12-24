import { useState } from 'react';
import { Cloud, ExternalLink, KeyRound, LogOut, Mail, RefreshCw, X } from 'lucide-react';
import { loginWithPasscode, logoutCloud, requestMagicLink } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';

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
  } = useBarLabStore();

  const [mode, setMode] = useState<'passcode' | 'magic'>('passcode');
  const [handle, setHandle] = useState('');
  const [passcode, setPasscode] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const cloudReady = bindings.d1 && bindings.kv;

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    const res = await loginWithPasscode(handle, passcode);
    setLoading(false);
    if (!res.ok || !res.user) {
      setError(res.error || 'Đăng nhập thất bại.');
      return;
    }
    setUser(res.user);
    setPasscode('');
    setNotice(res.isNew ? 'Đã tạo tài khoản mới và đăng nhập!' : 'Đăng nhập thành công!');
  };

  const handleMagicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setPreviewUrl(null);
    setLoading(true);
    const res = await requestMagicLink(email);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Không tạo được Magic Link.');
      return;
    }
    setNotice(res.message || 'Đã tạo Magic Link.');
    if (res.previewUrl) setPreviewUrl(res.previewUrl);
  };

  const handleLogout = async () => {
    await logoutCloud();
    setUser(null);
    setNotice('Đã đăng xuất. Dữ liệu cục bộ vẫn được giữ nguyên.');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setAuthModalOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-lg border border-[#464037] bg-[#1c1a17] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2c2822]">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#e09f3e]">
            <Cloud className="w-4 h-4" />
            Cloudflare Sync · D1 / KV / R2
          </div>
          <button
            onClick={() => setAuthModalOpen(false)}
            className="text-[#8c8477] hover:text-[#efe9dc]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Binding status pills */}
          <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px]">
            {([
              ['D1', bindings.d1],
              ['KV', bindings.kv],
              ['R2', bindings.r2],
              ['AI', bindings.ai],
            ] as const).map(([label, ok]) => (
              <div
                key={label}
                className={`py-1 rounded border text-center ${
                  ok
                    ? 'border-[#6c9a8b]/50 bg-[#6c9a8b]/15 text-[#81b29a]'
                    : 'border-[#2c2822] bg-[#141311] text-[#6f685d]'
                }`}
              >
                {label}: {ok ? 'ON' : 'OFF'}
              </div>
            ))}
          </div>

          {!cloudReady && !user && (
            <div className="p-2.5 rounded border border-[#e09f3e]/40 bg-[#e09f3e]/10 text-[11px] text-[#e9c88b] leading-relaxed">
              D1 / KV chưa được gắn trong môi trường hiện tại. Bạn vẫn dùng được đầy đủ tính năng ở chế độ <b>Offline Local</b>. Khi deploy lên Cloudflare Pages và nối D1/KV/R2, form này sẽ hoạt động ngay.
            </div>
          )}

          {user ? (
            <div className="space-y-3">
              <div className="p-3 rounded border border-[#332f29] bg-[#141311] flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] text-[#8c8477] uppercase">Đang đăng nhập</div>
                  <div className="text-sm font-medium text-[#efe9dc]">{user.handle}</div>
                </div>
                <button
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#332f29] hover:border-[#d1603d]/60 text-xs font-mono text-[#a0988a] hover:text-[#f2a089]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Thoát
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void syncNow()}
                  disabled={syncStatus === 'syncing'}
                  className="py-2 rounded border border-[#6c9a8b]/60 bg-[#6c9a8b]/20 hover:bg-[#6c9a8b]/30 text-[#81b29a] font-mono text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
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
                  Đồng bộ gần nhất: {new Date(lastSyncedAt).toLocaleString('vi-VN')}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1 p-1 rounded bg-[#141311] border border-[#2c2822]">
                <button
                  onClick={() => {
                    setMode('passcode');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-1.5 rounded font-mono text-[11px] flex items-center justify-center gap-1.5 ${
                    mode === 'passcode'
                      ? 'bg-[#25221d] text-[#e09f3e] border border-[#3f3930]'
                      : 'text-[#8c8477]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Passcode
                </button>
                <button
                  onClick={() => {
                    setMode('magic');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-1.5 rounded font-mono text-[11px] flex items-center justify-center gap-1.5 ${
                    mode === 'magic'
                      ? 'bg-[#25221d] text-[#e09f3e] border border-[#3f3930]'
                      : 'text-[#8c8477]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Magic Link
                </button>
              </div>

              {mode === 'passcode' ? (
                <form onSubmit={(e) => void handlePasscodeSubmit(e)} className="space-y-2.5">
                  <div>
                    <label className="block font-mono text-[10px] text-[#8c8477] mb-1">
                      TÊN TÀI KHOẢN / EMAIL
                    </label>
                    <input
                      type="text"
                      required
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="vd: mc_dem hoặc ten@email.com"
                      className="w-full px-3 py-2 rounded bg-[#141311] border border-[#332f29] text-sm text-[#efe9dc] placeholder:text-[#6f685d]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#8c8477] mb-1">
                      PASSCODE (tự tạo nếu chưa có tài khoản)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="4–64 ký tự"
                      className="w-full px-3 py-2 rounded bg-[#141311] border border-[#332f29] text-sm text-[#efe9dc] placeholder:text-[#6f685d]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#e09f3e] font-mono text-xs disabled:opacity-50"
                  >
                    {loading ? 'ĐANG XÁC THỰC...' : 'ĐĂNG NHẬP / TẠO TÀI KHOẢN'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleMagicSubmit(e)} className="space-y-2.5">
                  <div>
                    <label className="block font-mono text-[10px] text-[#8c8477] mb-1">
                      EMAIL NHẬN LINK ĐĂNG NHẬP
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ten@email.com"
                      className="w-full px-3 py-2 rounded bg-[#141311] border border-[#332f29] text-sm text-[#efe9dc] placeholder:text-[#6f685d]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 rounded border border-[#e09f3e]/60 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#e09f3e] font-mono text-xs disabled:opacity-50"
                  >
                    {loading ? 'ĐANG TẠO LINK...' : 'GỬI MAGIC LINK'}
                  </button>
                </form>
              )}

              {error && (
                <div className="p-2 rounded border border-[#d1603d]/50 bg-[#d1603d]/10 text-xs text-[#f2a089]">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-2 rounded border border-[#6c9a8b]/50 bg-[#6c9a8b]/10 text-xs text-[#a5d2c0] space-y-1.5">
                  <p>{notice}</p>
                  {previewUrl && (
                    <a
                      href={previewUrl}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#e09f3e] hover:underline break-all"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      Bấm để đăng nhập ngay
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
