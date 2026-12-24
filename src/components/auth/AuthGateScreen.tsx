import { useEffect, useState } from 'react';
import { KeyRound, Loader2, Lock, UserPlus } from 'lucide-react';
import { loginWithPasscode } from '../../lib/sync';
import { useBarLabStore } from '../../store/useBarLabStore';

export function AuthGateScreen() {
  const { setUser, hasUsers, bindings, syncNow } = useBarLabStore();
  const [mode, setMode] = useState<'login' | 'register'>(hasUsers ? 'login' : 'register');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get('invite');
    if (inv) {
      setInviteCode(inv.trim().toUpperCase());
      setMode('register');
    } else if (!hasUsers) {
      setMode('register');
    }
  }, [hasUsers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await loginWithPasscode({
      action: mode,
      handle,
      passcode,
      displayName: mode === 'register' ? displayName : undefined,
      inviteCode: mode === 'register' && hasUsers ? inviteCode : undefined,
    });
    setLoading(false);
    if (!res.ok || !res.user) {
      setError(res.error || 'Không thể xác thực.');
      return;
    }
    setUser(res.user);
    // Clean ?invite= from URL cleanly
    if (window.location.search.includes('invite=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    void syncNow();
  };

  return (
    <div className="min-h-dvh w-full studio-grid-bg flex items-center justify-center p-4">
      <div className="w-full max-w-[410px] rounded-xl border border-[#3d372f] bg-[#1a1815]/95 shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Header theo tinh thần Lumiere + cassette retro */}
        <div className="px-6 pt-7 pb-5 text-center border-b border-[#2b2722]">
          <div className="mx-auto w-12 h-12 rounded-xl border border-[#e09f3e]/50 bg-[#23201c] flex items-center justify-center mb-3.5 shadow-[0_0_24px_rgba(224,159,62,0.12)]">
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none">
              <rect x="2" y="5" width="20" height="14" rx="2" stroke="#efe9dc" strokeWidth="1.6" />
              <circle cx="8.5" cy="12" r="2.2" stroke="#e09f3e" strokeWidth="1.6" />
              <circle cx="15.5" cy="12" r="2.2" stroke="#e09f3e" strokeWidth="1.6" />
              <line x1="6" y1="16.5" x2="18" y2="16.5" stroke="#a0988a" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="font-mono font-semibold text-lg tracking-[0.22em] text-[#efe9dc]">
            BARLAB
          </h1>
          <p className="text-xs text-[#a0988a] mt-1.5 leading-relaxed">
            Không gian riêng tư để chuẩn bị beat &amp; viết lời rap.
          </p>
        </div>

        <div className="p-6 space-y-4">
          {/* Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#141311] border border-[#2c2822]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-md font-mono text-[11px] flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'login'
                  ? 'bg-[#25221d] text-[#e09f3e] border border-[#3f3930]'
                  : 'text-[#8c8477] hover:text-[#efe9dc]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 rounded-md font-mono text-[11px] flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'register'
                  ? 'bg-[#25221d] text-[#e09f3e] border border-[#3f3930]'
                  : 'text-[#8c8477] hover:text-[#efe9dc]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Tạo tài khoản
            </button>
          </div>

          {!hasUsers && mode === 'register' && (
            <div className="p-2.5 rounded-lg border border-[#e09f3e]/40 bg-[#e09f3e]/10 text-[11px] text-[#e9c88b] leading-relaxed">
              Đây là tài khoản đầu tiên — sẽ trở thành <b>Chủ phòng thu (Owner)</b> và có quyền tạo mã mời cho người khác.
            </div>
          )}

          {!bindings.d1 && (
            <div className="p-2.5 rounded-lg border border-[#d1603d]/45 bg-[#d1603d]/10 text-[11px] text-[#f2a089]">
              Chưa kết nối được Cloudflare D1/KV. Kiểm tra mạng hoặc cấu hình deployment.
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#8c8477] mb-1">
                Tên tài khoản (handle)
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="vd: verso"
                className="w-full px-3 py-2 rounded-lg bg-[#141311] border border-[#332f29] focus:border-[#e09f3e]/60 text-sm text-[#efe9dc] placeholder:text-[#5e584e]"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#8c8477] mb-1">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="vd: Verso"
                  className="w-full px-3 py-2 rounded-lg bg-[#141311] border border-[#332f29] focus:border-[#e09f3e]/60 text-sm text-[#efe9dc] placeholder:text-[#5e584e]"
                />
              </div>
            )}

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#8c8477] mb-1">
                Mật khẩu / PIN
              </label>
              <input
                type="password"
                required
                minLength={4}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="4–64 ký tự"
                className="w-full px-3 py-2 rounded-lg bg-[#141311] border border-[#332f29] focus:border-[#e09f3e]/60 text-sm text-[#efe9dc] placeholder:text-[#5e584e]"
              />
            </div>

            {mode === 'register' && hasUsers && (
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#e09f3e] mb-1 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Mã mời (bắt buộc)
                </label>
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="BAR-XXXXXX"
                  className="w-full px-3 py-2 rounded-lg bg-[#141311] border border-[#e09f3e]/45 focus:border-[#e09f3e] text-sm font-mono tracking-wider text-[#e09f3e] placeholder:text-[#6f685d]"
                />
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-lg border border-[#d1603d]/50 bg-[#d1603d]/10 text-xs text-[#f2a089]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg border border-[#e09f3e]/70 bg-[#e09f3e]/20 hover:bg-[#e09f3e]/30 text-[#efe9dc] font-mono text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'login' ? 'Vào phòng thu' : 'Tạo tài khoản riêng'}
            </button>
          </form>

          <p className="text-center font-mono text-[10px] text-[#6f685d]">
            Dữ liệu tách biệt theo từng tài khoản · Đồng bộ Cloudflare D1 &amp; R2
          </p>
        </div>
      </div>
    </div>
  );
}
