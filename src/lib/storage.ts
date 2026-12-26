import { del, get, set } from 'idb-keyval';
import type { Punchline, Song } from '../types';

export async function saveBlob(key: string, blob: Blob): Promise<void> {
  await set(key, blob);
}

export async function loadBlob(key: string): Promise<Blob | undefined> {
  return get<Blob>(key);
}

export async function deleteBlob(key: string): Promise<void> {
  await del(key);
}

export async function saveJson<T>(key: string, value: T): Promise<void> {
  await set(key, value);
}

export async function loadJson<T>(key: string): Promise<T | undefined> {
  return get<T>(key);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAllToJson(songs: Song[], punchlines: Punchline[]): string {
  return JSON.stringify(
    {
      app: 'barlab',
      version: 1,
      exportedAt: new Date().toISOString(),
      songs,
      punchlines,
    },
    null,
    2,
  );
}

export function parseImportJson(raw: string): { songs: Song[]; punchlines: Punchline[] } {
  const parsed = JSON.parse(raw) as { songs?: Song[]; punchlines?: Punchline[] };
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('File JSON không hợp lệ.');
  }
  const songs = Array.isArray(parsed.songs) ? parsed.songs : [];
  const punchlines = Array.isArray(parsed.punchlines) ? parsed.punchlines : [];
  return { songs, punchlines };
}

export function exportSongToTxt(song: Song): string {
  const lines: string[] = [
    song.title.toUpperCase(),
    `BPM: ${song.bpm}${song.mood ? ` | Mood: ${song.mood}` : ''}`,
    '='.repeat(36),
    '',
  ];
  for (const block of song.blocks) {
    lines.push(`[${block.label}]`);
    for (const line of block.lines) {
      const text = line.takes[line.activeTakeIndex]?.text ?? '';
      lines.push(text);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function exportSongToMarkdown(song: Song): string {
  const lines: string[] = [
    `# ${song.title}`,
    '',
    `> **BPM:** \`${song.bpm}\`${song.mood ? ` · **Mood:** ${song.mood}` : ''}`,
    '',
  ];
  for (const block of song.blocks) {
    lines.push(`## ${block.label}`);
    lines.push('');
    for (const line of block.lines) {
      const text = line.takes[line.activeTakeIndex]?.text ?? '';
      lines.push(text ? `${text}  ` : '');
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}
