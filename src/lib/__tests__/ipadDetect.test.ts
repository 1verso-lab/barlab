import { describe, expect, it } from 'vitest';
import { detectIsIpad } from '../ipadDetect';

describe('detectIsIpad', () => {
  it('returns true for iPadOS 13+ desktop-class Safari/PWA', () => {
    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
  });

  it('returns true for legacy iPad user agent', () => {
    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15',
        platform: 'iPad',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
  });

  it('returns false for macOS desktop, Windows touch laptop, iPhone, and Android tablet', () => {
    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 0,
      }),
    ).toBe(false);

    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        platform: 'Win32',
        maxTouchPoints: 10,
      }),
    ).toBe(false);

    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
        platform: 'iPhone',
        maxTouchPoints: 5,
      }),
    ).toBe(false);

    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 10,
      }),
    ).toBe(false);
  });

  it('respects explicit URL query overrides ?ipad=1 and ?ipad=0', () => {
    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        platform: 'Win32',
        maxTouchPoints: 0,
        search: '?ipad=1',
      }),
    ).toBe(true);

    expect(
      detectIsIpad({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        maxTouchPoints: 5,
        search: '?ipad=0',
      }),
    ).toBe(false);
  });
});
