import { describe, expect, it } from 'vitest';
import { analyzeSongRhymes } from '../rhymeHighlighter';

describe('rhymeHighlighter', () => {
  it('reconstructs every line verbatim including punctuation and multiple spaces', () => {
    const lines = [
      'Đèn đường vàng,  hắt bóng... giữa đêm dài!',
      'Dòng người vội vã — chẳng nhìn lại (chân ai)?',
      '   ',
      '...',
    ];
    const res = analyzeSongRhymes(lines);
    lines.forEach((line, idx) => {
      expect(res.lineTokens[idx].map((t) => t.text).join('')).toBe(line);
    });
    // Punctuation must never be highlighted as part of the word token
    const punct = res.lineTokens[0].find((t) => t.text === '!');
    expect(punct?.groupId).toBeNull();
  });

  it('filters mid-line Vietnamese stopword self-repetitions', () => {
    const lines = [
      'Anh không biết sao mình không thể quên',
      'Trong căn phòng lạnh lẽo trong màn sương',
    ];
    const res = analyzeSongRhymes(lines);
    const highlighted = res.lineTokens.flat().filter((t) => t.groupId !== null);
    expect(highlighted).toEqual([]);
    expect(res.groupCount).toBe(0);
  });

  it('highlights end rhymes and promotes penultimate syllables for double rhymes', () => {
    const lines = [
      'Bước giữa phố vắng đêm dài',
      'Lòng vẫn chẳng thể quên hoài',
      'Nhìn về ánh sáng tương lai',
      'Nhịp trống vẫn chạy không sai',
    ];
    const res = analyzeSongRhymes(lines);
    const lineWords = (idx: number) =>
      res.lineTokens[idx].filter((t) => t.groupId !== null).map((t) => t.text.toLowerCase());

    // End rhymes: dài / hoài / lai / sai
    expect(lineWords(0)).toContain('dài');
    expect(lineWords(1)).toContain('hoài');
    expect(lineWords(2)).toContain('lai');
    expect(lineWords(3)).toContain('sai');

    // Double rhyme penultimate boost: đêm / quên share slantKey êN|bang
    expect(lineWords(0)).toContain('đêm');
    expect(lineWords(1)).toContain('quên');

    const endGroup0 = res.lineTokens[0].find((t) => t.text === 'dài')?.groupId;
    const endGroup1 = res.lineTokens[1].find((t) => t.text === 'hoài')?.groupId;
    expect(endGroup0).not.toBeNull();
    expect(endGroup0).toBe(endGroup1);
  });

  it('does not link rhymes separated by more than the proximity window', () => {
    const lines = [
      'Đèn vàng rọi xuống đêm dài',
      ...Array.from({ length: 11 }, (_, i) => `Câu đệm số ${i + 1} chẳng vần`),
      'Chân bước lặng lẽ đường mai',
    ];
    const res = analyzeSongRhymes(lines);
    const daiTok = res.lineTokens[0].find((t) => t.text === 'dài');
    const maiTok = res.lineTokens[12].find((t) => t.text === 'mai');
    expect(daiTok?.groupId).toBeNull();
    expect(maiTok?.groupId).toBeNull();
  });

  it('highlights internal rhymes occurring within adjacent lines', () => {
    const lines = [
      'Tiếng đàn buông xuống nghe thật buồn thênh',
      'Màn sương giăng kín lối mòn chênh vênh',
    ];
    const res = analyzeSongRhymes(lines);
    const buong = res.lineTokens[0].find((t) => t.text === 'buông');
    // Verify genuine mid-line / adjacent-line rhyme pair ("chênh" / "vênh" or "buông")
    expect(res.lineTokens[0].find((t) => t.text === 'thênh')?.groupId).not.toBeNull();
    expect(res.lineTokens[1].find((t) => t.text === 'vênh')?.groupId).not.toBeNull();
    expect(buong?.groupId).toBeNull();

    // Pure mid-line internal rhyme (neither word is last/penultimate)
    const internalLines = [
      'Mưa rơi lạnh giá buốt vai người đi xa phố nhỏ',
      'Ánh mắt ấy như ngọn lửa cháy trong gió sớm mùa thu',
    ];
    const internalRes = analyzeSongRhymes(internalLines);
    const giaTok = internalRes.lineTokens[0].find((t) => t.text === 'giá');
    expect(giaTok?.groupId).toBeNull(); // no matching internal partner

    const pairedInternal = [
      'Lòng đầy cay đắng giữa chốn này chẳng biết đâu',
      'Mây bay ngang núi thoáng mơ màng ký ức sâu',
    ];
    const pairRes = analyzeSongRhymes(pairedInternal);
    const bay = pairRes.lineTokens[1].find((t) => t.text === 'bay');
    const cay = pairRes.lineTokens[0].find((t) => t.text === 'cay');
    expect(bay?.groupId).not.toBeNull();
    expect(cay?.groupId).toBe(bay?.groupId);
  });
});
