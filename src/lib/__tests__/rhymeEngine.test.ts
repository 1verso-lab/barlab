import { describe, expect, it } from 'vitest';
import {
  buildRhymeIndex,
  extractVietnameseRime,
  findRhymesIndexed,
  scorePhraseRhymeText,
} from '../rhymeEngine';

describe('rhymeEngine', () => {
  it('detects all 6 Vietnamese tones accurately', () => {
    expect(extractVietnameseRime('ma').exactTone).toBe('ngang');
    expect(extractVietnameseRime('mà').exactTone).toBe('huyen');
    expect(extractVietnameseRime('mả').exactTone).toBe('hoi');
    expect(extractVietnameseRime('mã').exactTone).toBe('nga');
    expect(extractVietnameseRime('má').exactTone).toBe('sac');
    expect(extractVietnameseRime('mạ').exactTone).toBe('nang');
  });

  it('strips medial glides so oai matches ai and oan matches an', () => {
    const hoai = extractVietnameseRime('hoài');
    const dai = extractVietnameseRime('dài');
    expect(hoai.baseRime).toBe('ai');
    expect(dai.baseRime).toBe('ai');
    expect(hoai.baseRime).toBe(dai.baseRime);

    expect(extractVietnameseRime('toàn').baseRime).toBe('an');
    expect(extractVietnameseRime('bàn').baseRime).toBe('an');
    expect(extractVietnameseRime('thuyền').baseRime).toBe(
      extractVietnameseRime('thiên').baseRime,
    );
  });

  it('handles special onset "gi" and maps English rap words', () => {
    expect(extractVietnameseRime('gì').baseRime).toBe('i');
    expect(extractVietnameseRime('gió').baseRime).toBe('o');
    const night = extractVietnameseRime('night');
    expect(night.isEnglish).toBe(true);
    expect(night.baseRime).toBe('ai');
  });

  it('scores double rhymes above single rhymes and rejects self/non-rhymes', () => {
    expect(scorePhraseRhymeText('đêm dài', 'đêm dài').tier).toBe('none');
    expect(scorePhraseRhymeText('đêm dài', 'bầu trời').tier).toBe('none');

    const doubleExact = scorePhraseRhymeText('đêm dài', 'quên hoài');
    const singleTone = scorePhraseRhymeText('đêm dài', 'một bài');
    const singleRime = scorePhraseRhymeText('đêm dài', 'ngày mai');

    expect(doubleExact.tier).toBe('double_exact');
    expect(singleTone.tier).toBe('single_tone');
    expect(singleRime.tier).toBe('single_rime');
    expect(doubleExact.score).toBeGreaterThan(singleTone.score);
    expect(singleTone.score).toBeGreaterThan(singleRime.score);
  });

  it('indexes dictionary and returns ranked matches for exact and multi modes', () => {
    const dict = [
      'quên hoài',
      'thiên tài',
      'tương lai',
      'một bài',
      'đường dài',
      'lời ca',
      'bài',
      'mai',
    ];
    const index = buildRhymeIndex(dict);
    expect(index.total).toBe(dict.length);

    const multi = findRhymesIndexed('đêm dài', index, 'multi');
    const multiWords = multi.matches.map((m) => m.word);
    expect(multiWords).toContain('quên hoài');
    expect(multiWords).toContain('thiên tài');
    expect(multiWords).not.toContain('lời ca');
    expect(multiWords).not.toContain('bài');

    const exact = findRhymesIndexed('dài', index, 'exact');
    expect(exact.matches[0]?.tier).toBe('single_tone');
    expect(exact.matches[0]?.word).toBe('một bài');
    expect(exact.matches.some((m) => m.word === 'bài')).toBe(true);
    expect(exact.matches.some((m) => m.word === 'lời ca')).toBe(false);
  });
});
