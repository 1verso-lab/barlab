import { describe, expect, it } from 'vitest';
import {
  countLineSyllables,
  countWordSyllables,
  estimateBars,
  stripAnnotations,
  tokenizeWords,
} from '../syllableCounter';

describe('syllableCounter', () => {
  it('strips parenthetical, bracket, and brace annotations', () => {
    expect(stripAnnotations('Đêm dài (ad-lib) [hook] {echo}')).toBe('Đêm dài');
  });

  it('tokenizes words without surrounding punctuation', () => {
    expect(tokenizeWords('Cà phê, "giấy nháp" đầy tương lai!')).toEqual([
      'Cà',
      'phê',
      'giấy',
      'nháp',
      'đầy',
      'tương',
      'lai',
    ]);
  });

  it('counts Vietnamese syllables as 1 per token', () => {
    expect(countWordSyllables('đường')).toBe(1);
    expect(countWordSyllables('người')).toBe(1);
    expect(countWordSyllables('2026')).toBe(1);
  });

  it('counts common English words using exceptions and heuristic fallback', () => {
    expect(countWordSyllables('fire')).toBe(2);
    expect(countWordSyllables('tonight')).toBe(2);
    expect(countWordSyllables('studio')).toBe(3);
    expect(countWordSyllables('flow')).toBe(1);
    expect(countWordSyllables('rhythm')).toBe(1);
  });

  it('counts mixed Vietnamese-English lines ignoring annotations', () => {
    expect(countLineSyllables('Đêm dài giữ flow (yeah) studio')).toBe(7);
  });

  it('estimates bars based on BPM bands', () => {
    expect(estimateBars(0, 92)).toBe(0);
    expect(estimateBars(10, 92)).toBe(1);
    expect(estimateBars(17, 75)).toBe(2);
    expect(estimateBars(22, 130)).toBe(2);
  });
});
