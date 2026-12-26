import { useEffect, useState } from 'react';

export interface IpadDetectEnv {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  search?: string;
}

/**
 * Nhận diện nghiêm ngặt chỉ iPad (kể cả iPadOS 13+ giả lập Desktop Safari).
 * Hỗ trợ ghi đè nhanh qua URL query `?ipad=1` hoặc `?ipad=0` để test.
 */
export function detectIsIpad(env?: IpadDetectEnv): boolean {
  const source: IpadDetectEnv | null =
    env ??
    (typeof window !== 'undefined' && typeof navigator !== 'undefined'
      ? {
          userAgent: navigator.userAgent || '',
          platform: navigator.platform || '',
          maxTouchPoints: navigator.maxTouchPoints || 0,
          search: window.location.search || '',
        }
      : null);

  if (!source) return false;

  if (source.search) {
    const params = new URLSearchParams(source.search);
    const override = params.get('ipad');
    if (override === '1') return true;
    if (override === '0') return false;
  }

  if (/iPad/i.test(source.userAgent)) return true;

  // iPadOS 13+ Desktop Mode: platform là MacIntel nhưng có màn hình cảm ứng đa điểm (> 1)
  const isMacLike =
    source.platform === 'MacIntel' || /Macintosh/i.test(source.userAgent);
  return isMacLike && source.maxTouchPoints > 1;
}

/**
 * Hook theo dõi môi trường iPad và trạng thái bút Apple Pencil đang tương tác.
 * Không gắn bất kỳ listener nào trên PC / Mac / iPhone / Android.
 */
export function useIpadEnvironment(): { isIpad: boolean; pencilActive: boolean } {
  const [isIpad] = useState<boolean>(() => detectIsIpad());
  const [pencilActive, setPencilActive] = useState(false);

  useEffect(() => {
    if (!isIpad || pencilActive) return;

    const handlePointer = (e: PointerEvent) => {
      if (e.pointerType === 'pen') {
        setPencilActive(true);
      }
    };

    window.addEventListener('pointerdown', handlePointer, { passive: true });
    window.addEventListener('pointermove', handlePointer, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointer);
      window.removeEventListener('pointermove', handlePointer);
    };
  }, [isIpad, pencilActive]);

  return { isIpad, pencilActive };
}
