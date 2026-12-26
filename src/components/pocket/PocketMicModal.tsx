import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Loader2, Mic, Radio, Smartphone, Square, X } from 'lucide-react';
import { formatTime } from '../../lib/audioEngine';

interface PocketMicModalProps {
  open: boolean;
  onClose: () => void;
  sessionToken: string | null;
  songTitle: string;
  bpm: number;
  currentTime: number;
  phoneConnected: boolean;
  isArmedRecording: boolean;
  creating: boolean;
  syncedCount: number;
  error: string | null;
  onCreateSession: () => void;
  onToggleArmRecord: () => void;
}

export function PocketMicModal({
  open,
  onClose,
  sessionToken,
  songTitle,
  bpm,
  currentTime,
  phoneConnected,
  isArmedRecording,
  creating,
  syncedCount,
  error,
  onCreateSession,
  onToggleArmRecord,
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
            <span>MIC ĐIỆN THOẠI · LOA PC</span>
          </div>
          <button onClick={onClose} className="p-1 rounded text-[#8c8477] hover:text-[#efe9dc]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {!sessionToken ? (
            <div className="text-center py-4 space-y-3">
              <p className="text-xs text-[#a0988a] leading-relaxed">
                Quét mã QR bằng điện thoại để thu freestyle qua loa PC. Khi bắt đầu, PC sẽ phát 1 tiếng{' '}
                <strong className="text-[#f0be71]">&quot;tích&quot; đồng bộ</strong> rồi chạy beat — thu xong tự
                cắt trễ Wi-Fi và hiện thẳng lên Waveform.
              </p>
              <button
                onClick={onCreateSession}
                disabled={creating}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
                Tạo mã QR ghép đôi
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
                  <div className="font-mono text-[10px] text-[#a0988a]">
                    {bpm} BPM · Mốc {formatTime(currentTime)}
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] ${
                      phoneConnected
                        ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#8fc2b1]'
                        : 'border-[#332f29] bg-[#141311] text-[#8c8477]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${phoneConnected ? 'bg-[#81b29a]' : 'bg-[#6f685d]'}`} />
                    {phoneConnected ? 'Điện thoại đã kết nối' : 'Đang chờ quét QR...'}
                  </div>
                  <div className="pt-1 flex items-center gap-1.5 justify-center sm:justify-start">
                    <button
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#332f29] bg-[#141311] hover:border-[#e09f3e]/50 text-[#d3cbbd] font-mono text-[10px]"
                    >
                      {copied ? <Check className="w-3 h-3 text-[#81b29a]" /> : <Copy className="w-3 h-3" />}
                      {copied ? 'Đã copy' : 'Copy link'}
                    </button>
                    {syncedCount > 0 && (
                      <span className="font-mono text-[10px] text-[#8fc2b1]">✓ {syncedCount} take</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#2b2722] space-y-2">
                <button
                  onClick={onToggleArmRecord}
                  className={`w-full py-2.5 rounded-lg border font-mono text-xs flex items-center justify-center gap-2 transition-colors ${
                    isArmedRecording
                      ? 'border-[#d1603d] bg-[#d1603d]/25 text-[#f7c0b0]'
                      : 'border-[#e09f3e]/70 bg-[#e09f3e]/18 hover:bg-[#e09f3e]/28 text-[#f0be71]'
                  }`}
                >
                  {isArmedRecording ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Dừng Beat &amp; Đồng bộ bản thu về PC
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      Phát &quot;Tích&quot; + Chạy Beat &amp; Thu từ ĐT
                    </>
                  )}
                </button>
                <p className="text-[11px] text-[#8c8477] text-center">
                  Mở sẵn link trên điện thoại (bấm &quot;Bật Micro&quot; 1 lần), sau đó bấm nút trên — bạn có thể thu gọn cửa sổ này và nhìn lời để rap.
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
