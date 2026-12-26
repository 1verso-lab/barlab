import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Loader2, Radio, Smartphone, Unplug, X } from 'lucide-react';

interface PocketMicModalProps {
  open: boolean;
  onClose: () => void;
  sessionToken: string | null;
  songTitle: string;
  bpm: number;
  phoneConnected: boolean;
  rtcState: RTCPeerConnectionState;
  micLevel: number;
  latencyMs: number;
  setLatencyMs: (ms: number) => void;
  creating: boolean;
  error: string | null;
  onCreateSession: () => void;
  onDisconnect: () => void;
}

export function PocketMicModal({
  open,
  onClose,
  sessionToken,
  songTitle,
  bpm,
  phoneConnected,
  rtcState,
  micLevel,
  latencyMs,
  setLatencyMs,
  creating,
  error,
  onCreateSession,
  onDisconnect,
}: PocketMicModalProps) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pocketUrl =
    sessionToken && typeof window !== 'undefined'
      ? `${window.location.origin}/?pocket=${sessionToken}`
      : '';

  useEffect(() => {
    if (!pocketUrl) {
      setQrUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(pocketUrl, {
      width: 210,
      margin: 1,
      color: { dark: '#f3ede0', light: '#1c1a17' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pocketUrl]);

  if (!open) return null;

  const handleCopy = () => {
    if (!pocketUrl) return;
    void navigator.clipboard.writeText(pocketUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#464037] bg-[#191714] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#2e2923] bg-[#201d19] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-xs text-[#e09f3e]">
            <Smartphone className="w-4 h-4" />
            <span>MIC ĐIỆN THOẠI LIVE (WEBRTC P2P)</span>
          </div>
          <button onClick={onClose} className="p-1 rounded text-[#8c8477] hover:text-[#efe9dc]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {!sessionToken ? (
            <div className="text-center py-4 space-y-3">
              <p className="text-xs text-[#a0988a] leading-relaxed">
                Biến điện thoại thành <strong className="text-[#f0be71]">micro mở 100% toàn thời gian</strong> truyền
                trực tiếp qua Wi-Fi sang PC. Kết nối xong chỉ cần đóng bảng này và bấm nút{' '}
                <strong className="text-[#f2a089]">REC</strong> ngay trên thanh beat — PC tự cắt đúng đoạn thu tức thì,
                không chờ upload!
              </p>
              <button
                onClick={onCreateSession}
                disabled={creating}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
                Tạo mã QR kết nối Mic Live
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="w-[150px] h-[150px] rounded-xl border border-[#3a342c] bg-[#1c1a17] flex items-center justify-center shrink-0 overflow-hidden">
                  {qrUrl ? (
                    <img src={qrUrl} alt="QR Pocket Mic" className="w-full h-full object-contain" />
                  ) : (
                    <Loader2 className="w-5 h-5 animate-spin text-[#8c8477]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                  <div className="text-sm font-medium text-[#f3ede0] truncate">{songTitle}</div>
                  <div className="font-mono text-[10px] text-[#a0988a]">{bpm} BPM</div>
                  <div
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] ${
                      phoneConnected
                        ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1]'
                        : rtcState === 'connecting'
                          ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#f0be71]'
                          : 'border-[#332f29] bg-[#141311] text-[#8c8477]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        phoneConnected ? 'bg-[#81b29a] animate-pulse' : rtcState === 'connecting' ? 'bg-[#e09f3e]' : 'bg-[#6f685d]'
                      }`}
                    />
                    {phoneConnected
                      ? 'Mic ĐT đang mở 100%'
                      : rtcState === 'connecting'
                        ? 'Đang bắt tay P2P...'
                        : rtcState === 'failed'
                          ? 'Kết nối P2P lỗi — thử tạo QR mới'
                          : 'Đang chờ quét QR...'}
                  </div>
                  <div className="pt-1 flex items-center gap-1.5 justify-center sm:justify-start">
                    <button
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#332f29] bg-[#141311] hover:border-[#e09f3e]/50 text-[#d3cbbd] font-mono text-[10px]"
                    >
                      {copied ? <Check className="w-3 h-3 text-[#81b29a]" /> : <Copy className="w-3 h-3" />}
                      {copied ? 'Đã copy' : 'Copy link'}
                    </button>
                    {phoneConnected && (
                      <button
                        onClick={onDisconnect}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#332f29] text-[#a0988a] hover:text-[#f2a089] font-mono text-[10px]"
                        title="Ngắt kết nối Mic ĐT"
                      >
                        <Unplug className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Live VU Meter & Latency Slider */}
              <div className="pt-3 border-t border-[#2b2722] space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#a0988a]">
                    <span>Tín hiệu Micro Điện Thoại</span>
                    <span>{phoneConnected ? `${Math.round(micLevel * 100)}%` : '--'}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#141311] border border-[#2c2822] overflow-hidden">
                    <div
                      className="h-full transition-all duration-75 rounded-full"
                      style={{
                        width: `${phoneConnected ? Math.max(2, Math.round(micLevel * 100)) : 0}%`,
                        backgroundColor: micLevel > 0.85 ? '#d1603d' : micLevel > 0.4 ? '#e09f3e' : '#81b29a',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#a0988a]">
                    <span>Bù trễ Wi-Fi nội bộ</span>
                    <span className="text-[#e09f3e]">{latencyMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={250}
                    step={5}
                    value={latencyMs}
                    onChange={(e) => setLatencyMs(Number(e.target.value))}
                    className="w-full accent-[#e09f3e]"
                  />
                </div>

                <p className="text-[11px] text-[#8c8477] text-center">
                  Trên ĐT bật <strong className="text-[#d3cbbd]">&quot;Tối màn hình (Giữ mic 100%)&quot;</strong>, sau đó
                  đóng bảng này và bấm <strong className="text-[#f2a089]">REC</strong> trên BeatDock bất cứ lúc nào!
                </p>
              </div>
            </>
          )}

          {error && (
            <div className="p-2.5 rounded-lg border border-[#d1603d]/50 bg-[#d1603d]/10 text-xs text-[#f2a089]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
