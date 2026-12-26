import type { BeatSection, LyricBlock, LyricLine, Punchline, Song } from '../types';

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function makeLine(text = ''): LyricLine {
  return {
    id: uid('ln'),
    takes: [{ id: uid('tk'), text, createdAt: nowIso() }],
    activeTakeIndex: 0,
  };
}

export function buildBlocksFromSections(sections: BeatSection[], bpm: number): LyricBlock[] {
  const barSec = (60 / Math.max(40, bpm)) * 4;
  return sections.map((sec) => {
    const barsInSec = Math.max(1, Math.round((sec.endSec - sec.startSec) / barSec));
    const lineCount = Math.max(2, Math.min(16, barsInSec));
    const step = (sec.endSec - sec.startSec) / lineCount;
    const lines: LyricLine[] = Array.from({ length: lineCount }, (_, idx) => ({
      ...makeLine(''),
      cueSec: Math.round((sec.startSec + idx * step) * 100) / 100,
    }));
    return {
      id: uid('blk'),
      type: sec.type,
      label: sec.label,
      startSec: sec.startSec,
      endSec: sec.endSec,
      lines,
    };
  });
}

export function createSampleSong(): Song {
  const ts = nowIso();
  return {
    id: 'song_demo_dem_den_vang',
    title: 'Đêm Đèn Vàng',
    bpm: 92,
    mood: 'Boom bap · tự sự',
    updatedAt: ts,
    beat: { kind: 'metronome', label: 'Metronome 92 BPM' },
    blocks: [
      {
        id: 'blk_demo_v1',
        type: 'verse',
        label: 'Verse 1',
        lines: [
          {
            id: 'ln_demo_1',
            activeTakeIndex: 0,
            takes: [
              { id: 'tk_1a', text: 'Đèn đường vàng hắt bóng giữa màn đêm dài', createdAt: ts },
              { id: 'tk_1b', text: 'Quán quen tắt nhạc chỉ còn ánh đèn phai', createdAt: ts },
            ],
          },
          makeLine('Dòng người vội vã chẳng nhìn lại chân ai'),
          makeLine('Cà phê nguội đắng, giấy nháp đầy tương lai'),
          makeLine('Băng cassette cũ vẫn quay nhịp không sai'),
          makeLine('Ta giấu mệt mỏi sau ánh mắt lạc lối'),
          makeLine('Chạy theo hào quang giữa muôn vàn bóng tối'),
          makeLine('Có những câu hỏi tự nuốt vội trên môi'),
          makeLine('Nhạc vẫn cứ vang để lòng mình yên thôi'),
        ],
      },
      {
        id: 'blk_demo_h1',
        type: 'hook',
        label: 'Hook',
        lines: [
          makeLine('Chẳng cần ai nhớ tên giữa phố phường ồn ào'),
          makeLine('Giữ từng nhịp thở chậm dưới ánh đèn ngôi sao'),
          makeLine('Đi qua bao đêm sâu vết xước thành niềm tự hào'),
          makeLine('Vần rơi đúng phách bốn dù cuộc đời lao đao'),
        ],
      },
    ],
  };
}

export function createSamplePunchlines(): Punchline[] {
  const ts = nowIso();
  return [
    {
      id: 'pl_demo_1',
      text: 'Đầu óc như băng từ: tua lại ký ức vẫn hơi rè',
      note: 'Ẩn dụ retro cassette',
      tags: ['wordplay', 'đời'],
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'pl_demo_2',
      text: 'Họ chạy theo spotlight, tao viết trong góc tối có đèn bàn',
      note: 'Đối lập sáng–tối cho Verse 2',
      tags: ['flex', 'hook'],
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'pl_demo_3',
      text: 'Giữa thành phố triệu tiếng còi xe, im lặng lại kêu to nhất',
      note: 'Nghịch lý mở bài boom bap',
      tags: ['buồn', 'đời'],
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}
