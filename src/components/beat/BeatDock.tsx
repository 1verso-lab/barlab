import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  FolderOpen,
  Link2,
  Mic,
  Pause,
  Play,
  Repeat,
  Square,
  X,
} from 'lucide-react';
import { extractYouTubeId, formatTime, MetronomeEngine } from '../../lib/audioEngine';
import { loadBlob, saveBlob } from '../../lib/storage';
import { useBarLabStore } from '../../store/useBarLabStore';

interface BeatDockProps {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  onTapTempo: () => void;
  togglePlaySignal: number;
}

export function BeatDock({ isPlaying, setIsPlaying, onTapTempo, togglePlaySignal }: BeatDockProps) {
  const { songs, activeSongId, updateSongMeta, setActiveRightTab } = useBarLabStore();
  const song = songs.find((s) => s.id === activeSongId) ?? songs[0];

  const metronomeRef = useRef<MetronomeEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [ytInputOpen, setYtInputOpen] = useState(false);
  const [ytDraft, setYtDraft] = useState('');
  const [ytExpanded, setYtExpanded] = useState(true);
  const [beatNumber, setBeatNumber] = useState(0);

  const beat = song?.beat ?? { kind: 'metronome' as const };
  const youtubeId = beat.kind === 'youtube' && beat.youtubeUrl ? extractYouTubeId(beat.youtubeUrl) : null;

  // Khởi tạo metronome engine
  useEffect(() => {
    const engine = new MetronomeEngine();
    engine.setOnBeat((beatIdx) => {
      setBeatNumber((beatIdx % 4) + 1);
    });
    metronomeRef.current = engine;
    return () => {
      engine.stop();
    };
  }, []);

  // Cập nhật BPM cho metronome
  useEffect(() => {
    if (song?.bpm) {
      metronomeRef.current?.setBpm(song.bpm);
    }
  }, [song?.bpm]);

  // Nạp file audio local từ IndexedDB khi đổi bài
  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    if (beat.kind === 'local' && beat.localBlobKey) {
      loadBlob(beat.localBlobKey)
        .then((blob) => {
          if (!active || !blob) return;
          createdUrl = URL.createObjectURL(blob);
          setLocalUrl(createdUrl);
        })
        .catch(() => undefined);
    } else {
      setLocalUrl(null);
      setCurrentTime(0);
      setDuration(0);
    }
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [beat.kind, beat.localBlobKey]);

  // Xử lý tín hiệu Play/Pause từ phím Space
  const firstSignal = useRef(true);
  useEffect(() => {
    if (firstSignal.current) {
      firstSignal.current = false;
      return;
    }
    handleTogglePlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [togglePlaySignal]);

  const handleTogglePlay = () => {
    if (!song) return;
    if (beat.kind === 'local' && audioRef.current && localUrl) {
      if (isPlaying) {
        audioRef.current.pause();
        metronomeRef.current?.stop();
        setIsPlaying(false);
      } else {
        void audioRef.current.play();
        if (metronomeOn) metronomeRef.current?.start(song.bpm);
        setIsPlaying(true);
      }
      return;
    }

    // Chế độ Metronome
    if (isPlaying) {
      metronomeRef.current?.stop();
      setIsPlaying(false);
      setMetronomeOn(false);
      setBeatNumber(0);
    } else {
      metronomeRef.current?.start(song.bpm);
      setIsPlaying(true);
      setMetronomeOn(true);
    }
  };

  const handleToggleMetronome = () => {
    if (!song) return;
    if (metronomeOn) {
      metronomeRef.current?.stop();
      setMetronomeOn(false);
      setBeatNumber(0);
      if (beat.kind !== 'local') setIsPlaying(false);
    } else {
      metronomeRef.current?.start(song.bpm);
      setMetronomeOn(true);
      if (beat.kind !== 'local') setIsPlaying(true);
    }
  };

  const handleLocalFile = async (file: File) => {
    if (!song) return;
    const key = `beat_${song.id}_${Date.now()}`;
    await saveBlob(key, file);
    updateSongMeta(song.id, {
      beat: {
        kind: 'local',
        label: file.name,
        localBlobKey: key,
        loopStartSec: null,
        loopEndSec: null,
      },
    });
  };

  const handleSaveYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    if (!song) return;
    const id = extractYouTubeId(ytDraft);
    if (!id) return;
    updateSongMeta(song.id, {
      beat: {
        kind: 'youtube',
        label: `YouTube · ${id}`,
        youtubeUrl: ytDraft.trim(),
      },
    });
    setYtInputOpen(false);
    setYtExpanded(true);
    setYtDraft('');
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    setCurrentTime(audio.currentTime);
    if (
      beat.loopStartSec != null &&
      beat.loopEndSec != null &&
      beat.loopEndSec > beat.loopStartSec &&
      audio.currentTime >= beat.loopEndSec
    ) {
      audio.currentTime = beat.loopStartSec;
    }
  };

  const setLoopPoint = (point: 'A' | 'B') => {
    if (!song || !audioRef.current) return;
    const t = Math.round(audioRef.current.currentTime * 10) / 10;
    if (point === 'A') {
      updateSongMeta(song.id, { beat: { ...beat, loopStartSec: t } });
    } else {
      updateSongMeta(song.id, { beat: { ...beat, loopEndSec: t } });
    }
  };

  const clearLoop = () => {
    if (!song) return;
    updateSongMeta(song.id, { beat: { ...beat, loopStartSec: null, loopEndSec: null } });
  };

  const clearBeat = () => {
    if (!song) return;
    audioRef.current?.pause();
    metronomeRef.current?.stop();
    setIsPlaying(false);
    setMetronomeOn(false);
    updateSongMeta(song.id, { beat: { kind: 'metronome', label: `Metronome ${song.bpm} BPM` } });
  };

  return (
    <div className="shrink-0 relative z-20">
      {/* Mini YouTube Player nổi gọn khi có link YouTube */}
      {youtubeId && ytExpanded && (
        <div className="absolute bottom-full right-3 mb-2 w-72 sm:w-80 rounded-lg border border-[#332f29] bg-[#181613] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#2b2722] text-[10px] font-mono text-[#a0988a]">
            <span className="truncate">YOUTUBE BEAT · {youtubeId}</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setYtExpanded(false)}
                className="p-0.5 hover:text-[#efe9dc]"
                title="Thu gọn"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button onClick={clearBeat} className="p-0.5 hover:text-[#d1603d]" title="Gỡ beat">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="aspect-video bg-black">
            <iframe
              className="w-full h-full"
              src={`https://www.youtube.com/embed/${youtubeId}?rel=0`}
              title="YouTube Beat Player"
              allow="autoplay; encrypted-media"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Popover dán link YouTube */}
      {ytInputOpen && (
        <form
          onSubmit={handleSaveYouTube}
          className="absolute bottom-full left-3 mb-2 w-72 sm:w-96 p-2.5 rounded-lg border border-[#464037] bg-[#1c1a17] shadow-2xl flex items-center gap-2"
        >
          <Link2 className="w-4 h-4 text-[#e09f3e] shrink-0" />
          <input
            type="text"
            autoFocus
            value={ytDraft}
            onChange={(e) => setYtDraft(e.target.value)}
            placeholder="Dán link YouTube beat..."
            className="flex-1 min-w-0 bg-[#141311] border border-[#332f29] rounded px-2 py-1 text-xs text-[#efe9dc] placeholder:text-[#6f685d]"
          />
          <button
            type="submit"
            className="px-2.5 py-1 rounded bg-[#e09f3e]/20 border border-[#e09f3e]/60 text-[#e09f3e] font-mono text-[10px]"
          >
            OK
          </button>
          <button
            type="button"
            onClick={() => setYtInputOpen(false)}
            className="p-1 text-[#8c8477] hover:text-[#efe9dc]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Audio element ẩn cho file local */}
      {localUrl && (
        <audio
          ref={audioRef}
          src={localUrl}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onEnded={() => {
            if (beat.loopStartSec != null && audioRef.current) {
              audioRef.current.currentTime = beat.loopStartSec;
              void audioRef.current.play();
            } else {
              setIsPlaying(false);
            }
          }}
        />
      )}

      {/* Thanh Dock Đáy kiểu cassette deck */}
      <footer className="h-14 border-t border-[#332f29] bg-[#181613] px-3 flex items-center justify-between gap-2">
        {/* Cụm Play & nguồn beat */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={handleTogglePlay}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              isPlaying
                ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#e09f3e]'
                : 'border-[#464037] bg-[#23201c] hover:border-[#e09f3e]/60 text-[#efe9dc]'
            }`}
            title="Phát / Dừng (Space)"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <div className="min-w-0 hidden sm:block">
            <div className="text-xs text-[#efe9dc] truncate max-w-[170px] flex items-center gap-1.5">
              <Disc3 className={`w-3.5 h-3.5 text-[#e09f3e] shrink-0 ${isPlaying ? 'animate-reel' : ''}`} />
              <span className="truncate">
                {beat.kind === 'local'
                  ? beat.label || 'File local'
                  : beat.kind === 'youtube'
                    ? beat.label || 'YouTube Beat'
                    : `Metronome · ${song?.bpm ?? 92} BPM`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              {[1, 2, 3, 4].map((dot) => (
                <span
                  key={dot}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    metronomeOn && beatNumber === dot
                      ? dot === 1
                        ? 'bg-[#e09f3e]'
                        : 'bg-[#81b29a]'
                      : 'bg-[#332f29]'
                  }`}
                />
              ))}
              {beat.kind === 'local' && (
                <span className="font-mono text-[9px] text-[#8c8477] ml-1">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Giữa: Seek bar & Loop A-B (cho file local) */}
        <div className="flex-1 max-w-md flex items-center gap-2 min-w-0">
          {beat.kind === 'local' && localUrl ? (
            <>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.1}
                value={currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCurrentTime(val);
                  if (audioRef.current) audioRef.current.currentTime = val;
                }}
                className="flex-1 accent-[#e09f3e] h-1 bg-[#332f29] rounded-lg cursor-pointer min-w-[60px]"
              />
              <div className="hidden md:flex items-center gap-1 font-mono text-[10px]">
                <button
                  onClick={() => setLoopPoint('A')}
                  className={`px-1.5 py-0.5 rounded border ${
                    beat.loopStartSec != null
                      ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                      : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                  }`}
                  title="Đặt điểm lặp A"
                >
                  A{beat.loopStartSec != null ? `:${Math.floor(beat.loopStartSec)}s` : ''}
                </button>
                <button
                  onClick={() => setLoopPoint('B')}
                  className={`px-1.5 py-0.5 rounded border ${
                    beat.loopEndSec != null
                      ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                      : 'border-[#332f29] text-[#8c8477] hover:text-[#efe9dc]'
                  }`}
                  title="Đặt điểm lặp B"
                >
                  B{beat.loopEndSec != null ? `:${Math.floor(beat.loopEndSec)}s` : ''}
                </button>
                {(beat.loopStartSec != null || beat.loopEndSec != null) && (
                  <button
                    onClick={clearLoop}
                    className="p-0.5 text-[#8c8477] hover:text-[#d1603d]"
                    title="Xóa loop"
                  >
                    <Square className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            </>
          ) : youtubeId && !ytExpanded ? (
            <button
              onClick={() => setYtExpanded(true)}
              className="mx-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#332f29] bg-[#211e1a] text-[11px] font-mono text-[#e09f3e]"
            >
              <ChevronUp className="w-3 h-3" />
              Mở YouTube Beat
            </button>
          ) : (
            <div className="hidden md:flex items-center justify-center gap-2 text-[10px] font-mono text-[#6f685d] w-full">
              <span>SPACE: PLAY/PAUSE</span>
              <span>·</span>
              <span>T: TAP TEMPO</span>
              <span>·</span>
              <span>⌘K: PUNCHLINE</span>
            </div>
          )}
        </div>

        {/* Phải: Nạp file / YouTube / Metronome / Tap / Rec */}
        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleLocalFile(f);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 h-8 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#464037] text-[#a0988a] hover:text-[#efe9dc] font-mono text-[10px]"
            title="Chọn file beat .mp3 / .wav (lưu local)"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">MP3</span>
          </button>

          <button
            onClick={() => setYtInputOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 h-8 rounded border border-[#332f29] bg-[#1f1c18] hover:border-[#464037] text-[#a0988a] hover:text-[#efe9dc] font-mono text-[10px]"
            title="Nhúng link YouTube beat"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">YT</span>
          </button>

          <button
            onClick={handleToggleMetronome}
            className={`inline-flex items-center gap-1 px-2 h-8 rounded border font-mono text-[10px] transition-colors ${
              metronomeOn
                ? 'border-[#6c9a8b]/60 bg-[#6c9a8b]/15 text-[#81b29a]'
                : 'border-[#332f29] bg-[#1f1c18] text-[#a0988a] hover:text-[#efe9dc]'
            }`}
            title="Bật/tắt metronome"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">CLICK</span>
          </button>

          <button
            onClick={onTapTempo}
            className="lg:hidden px-2 h-8 rounded border border-[#332f29] bg-[#1f1c18] text-[#e09f3e] font-mono text-[10px]"
            title="Tap tempo"
          >
            {song?.bpm ?? 92}
          </button>

          <button
            onClick={() => setActiveRightTab('memos')}
            className="inline-flex items-center gap-1 px-2 h-8 rounded border border-[#d1603d]/50 bg-[#d1603d]/15 hover:bg-[#d1603d]/25 text-[#f2a089] font-mono text-[10px]"
            title="Mở bảng ghi âm nháp"
          >
            <Mic className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">REC</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
