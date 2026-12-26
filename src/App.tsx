import { useCallback, useEffect, useRef, useState } from 'react';
import { BookMarked, Highlighter, Lightbulb, PenLine } from 'lucide-react';
import { TopBar } from './components/layout/TopBar';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { LyricEditor } from './components/editor/LyricEditor';
import { RightPanel } from './components/tools/RightPanel';
import { BeatDock } from './components/beat/BeatDock';
import { QuickCaptureModal } from './components/vault/QuickCaptureModal';
import { BeatPrepModal } from './components/vault/BeatPrepModal';
import { BeatPickerModal } from './components/vault/BeatPickerModal';
import { BeatLibraryView } from './components/vault/BeatLibraryView';
import { CollabWorkspace } from './components/collab/CollabWorkspace';
import { AuthGateScreen } from './components/auth/AuthGateScreen';
import { AuthModal } from './components/auth/AuthModal';
import { PocketMicView } from './components/pocket/PocketMicView';
import { ZenStageMode } from './components/stage/ZenStageMode';
import { IpadPencilPalette } from './components/ipad/IpadPencilPalette';
import { useIpadMultiTouch } from './components/ipad/useIpadMultiTouch';
import { useIpadEnvironment } from './lib/ipadDetect';
import { useBarLabStore } from './store/useBarLabStore';
import type { MobileTab } from './types';

const MOBILE_TABS: Array<{ id: MobileTab; label: string; icon: typeof PenLine }> = [
  { id: 'editor', label: 'Viết Lời', icon: PenLine },
  { id: 'rhyme', label: 'Tìm Vần', icon: Highlighter },
  { id: 'brainstorm', label: 'Ý Tưởng', icon: Lightbulb },
  { id: 'vault', label: 'Kho & Bài', icon: BookMarked },
];

export default function App() {
  const pocketToken =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pocket') : null;
  if (pocketToken) {
    return <PocketMicView token={pocketToken} />;
  }

  return <BarLabMainApp />;
}

function BarLabMainApp() {
  const {
    songs,
    activeSongId,
    updateSongMeta,
    leftOpen,
    rightOpen,
    setLeftOpen,
    setRightOpen,
    rhymeHighlight,
    activeMobileTab,
    setActiveMobileTab,
    toggleRhymeHighlight,
    setZenMode,
    setQuickCaptureOpen,
    setAuthModalOpen,
    setEditingBeatId,
    setBeatPickerOpen,
    editorView,
    workspaceMode,
    user,
    authChecked,
    stampCurrentTimeToActiveLine,
    stampAndAdvanceLine,
    requestSeek,
    initCloud,
  } = useBarLabStore();

  const { isIpad, pencilActive } = useIpadEnvironment();
  const [ipadDockHidden, setIpadDockHidden] = useState(false);
  const [ipadFeedback, setIpadFeedback] = useState<string | null>(null);
  const ipadFeedbackTimerRef = useRef<number | null>(null);
  const showIpadFeedback = useCallback((msg: string) => {
    setIpadFeedback(msg);
    if (ipadFeedbackTimerRef.current !== null) window.clearTimeout(ipadFeedbackTimerRef.current);
    ipadFeedbackTimerRef.current = window.setTimeout(() => setIpadFeedback(null), 1300);
  }, []);

  const activeSong = songs.find((s) => s.id === activeSongId) ?? songs[0];
  const handleRestartLoop = useCallback(() => {
    const target = activeSong?.beat.loopStartSec ?? activeSong?.blocks[0]?.startSec ?? 0;
    requestSeek(target, true, false);
    showIpadFeedback('↺ Đầu loop');
  }, [activeSong, requestSeek, showIpadFeedback]);

  const toggleIpadLeft = useCallback(() => {
    const next = !leftOpen;
    setLeftOpen(next);
    if (next && window.innerWidth < 1280) setRightOpen(false);
  }, [leftOpen, setLeftOpen, setRightOpen]);

  const toggleIpadRight = useCallback(() => {
    const next = !rightOpen;
    setRightOpen(next);
    if (next && window.innerWidth < 1280) setLeftOpen(false);
  }, [rightOpen, setLeftOpen, setRightOpen]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [scratchLeftOpen, setScratchLeftOpen] = useState(false);
  const [scratchToolsOpen, setScratchToolsOpen] = useState(false);
  const [togglePlaySignal, setTogglePlaySignal] = useState(0);
  const [jumpBarSignal, setJumpBarSignal] = useState<{ deltaBars: number; nonce: number } | null>(null);
  const [jumpSectionSignal, setJumpSectionSignal] = useState<{ dir: -1 | 1; nonce: number } | null>(null);
  const [loopCurrentSectionSignal, setLoopCurrentSectionSignal] = useState(0);
  const [openFileSignal] = useState(0);
  const tapTimesRef = useRef<number[]>([]);

  const toggleScratchLeft = useCallback(() => {
    setScratchLeftOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth < 1280) setScratchToolsOpen(false);
      return next;
    });
  }, []);

  const toggleScratchRight = useCallback(() => {
    setScratchToolsOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth < 1280) setScratchLeftOpen(false);
      return next;
    });
  }, []);

  useEffect(() => {
    if (editorView !== 'scratchpad') {
      setScratchLeftOpen(false);
      setScratchToolsOpen(false);
    }
  }, [editorView]);

  useEffect(() => {
    void initCloud();
    // Nếu vừa redirect từ Magic Link thành công, mở thông báo / đồng bộ nhẹ
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'ok') {
      setAuthModalOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [initCloud, setAuthModalOpen]);

  const handleTapTempo = useCallback(() => {
    const song = songs.find((s) => s.id === activeSongId) ?? songs[0];
    if (!song) return;
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < recent.length; i++) {
        diffs.push(recent[i] - recent[i - 1]);
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const nextBpm = Math.max(50, Math.min(200, Math.round(60000 / avgMs)));
      updateSongMeta(song.id, { bpm: nextBpm });
    }
  }, [songs, activeSongId, updateSongMeta]);

  useIpadMultiTouch({
    enabled: isIpad && (workspaceMode === 'studio' || workspaceMode === 'collab') && Boolean(user),
    onTogglePlay: () => setTogglePlaySignal((n) => n + 1),
    onToggleRhyme: toggleRhymeHighlight,
    onFeedback: showIpadFeedback,
  });

  // Global hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickCaptureOpen(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        toggleRhymeHighlight();
        return;
      }
      if (e.key === 'Escape') {
        setZenMode(false);
        setQuickCaptureOpen(false);
        setAuthModalOpen(false);
        setEditingBeatId(null);
        setBeatPickerOpen(false);
        return;
      }
      if (!isEditing && e.code === 'Space') {
        e.preventDefault();
        setTogglePlaySignal((n) => n + 1);
        return;
      }
      if (!isEditing && e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handleTapTempo();
        return;
      }
      if (!isEditing && e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        stampCurrentTimeToActiveLine();
        return;
      }
      if (!isEditing && e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setLoopCurrentSectionSignal((n) => n + 1);
        return;
      }
      if (!isEditing && e.key === '[') {
        e.preventDefault();
        setJumpSectionSignal({ dir: -1, nonce: Date.now() });
        return;
      }
      if (!isEditing && e.key === ']') {
        e.preventDefault();
        setJumpSectionSignal({ dir: 1, nonce: Date.now() });
        return;
      }
      if (!isEditing && e.key === 'ArrowLeft') {
        e.preventDefault();
        setJumpBarSignal({ deltaBars: e.shiftKey ? -4 : -1, nonce: Date.now() });
        return;
      }
      if (!isEditing && e.key === 'ArrowRight') {
        e.preventDefault();
        setJumpBarSignal({ deltaBars: e.shiftKey ? 4 : 1, nonce: Date.now() });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTapTempo, setAuthModalOpen, setBeatPickerOpen, setEditingBeatId, setQuickCaptureOpen, setZenMode, stampCurrentTimeToActiveLine, toggleRhymeHighlight]);

  const isScratchpad = editorView === 'scratchpad';

  // Khoá toàn bộ phòng thu nếu chưa đăng nhập (phong cách Lumiere)
  if (!authChecked) {
    return (
      <div className="h-dvh w-full studio-grid-bg flex items-center justify-center">
        <div className="font-mono text-xs tracking-[0.22em] text-[#a0988a] animate-pulse">
          BARLAB · LOADING
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGateScreen />;
  }

  return (
    <div data-ipad={isIpad ? 'true' : undefined} className="h-dvh flex flex-col bg-[#141311] text-[#efe9dc] overflow-hidden">
      <TopBar isPlaying={isPlaying} />

      {workspaceMode === 'beats' ? (
        <div key="mode-beats" className="flex-1 min-h-0 flex flex-col animate-view-in">
          <BeatLibraryView />
        </div>
      ) : workspaceMode === 'collab' ? (
        <div key="mode-collab" className="flex-1 min-h-0 flex flex-col animate-view-in">
          <CollabWorkspace
            isPlaying={isPlaying}
            setIsPlaying={setIsPlaying}
            onTapTempo={handleTapTempo}
            togglePlaySignal={togglePlaySignal}
            jumpBarSignal={jumpBarSignal}
            jumpSectionSignal={jumpSectionSignal}
            loopCurrentSectionSignal={loopCurrentSectionSignal}
            openFileSignal={openFileSignal}
            ipadMode={isIpad}
            pencilActive={pencilActive}
            onTogglePlaySignal={() => setTogglePlaySignal((n) => n + 1)}
            onJumpBar={(deltaBars) => setJumpBarSignal({ deltaBars, nonce: Date.now() })}
            onJumpSection={(dir) => setJumpSectionSignal({ dir, nonce: Date.now() })}
            onLoopSectionSignal={() => setLoopCurrentSectionSignal((n) => n + 1)}
          />
        </div>
      ) : (
        <div key="mode-studio" className="flex-1 min-h-0 flex flex-col animate-view-in">
          {/* Desktop & iPad Studio (iPad giữ bố cục kể cả Split View hẹp) */}
          <div className={`${isIpad ? 'flex' : 'hidden md:flex'} flex-1 min-h-0 relative`}>
            {leftOpen && !isScratchpad && (
              isIpad ? (
                <>
                  <div className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45 xl:hidden" onClick={() => setLeftOpen(false)} />
                  <div className="fixed top-12 bottom-0 left-0 z-30 w-[min(86vw,290px)] shadow-2xl xl:static xl:z-auto xl:w-[268px] xl:shrink-0 xl:shadow-none h-auto xl:h-full">
                    <LeftSidebar />
                  </div>
                </>
              ) : (
                <div className="w-[268px] shrink-0 h-full">
                  <LeftSidebar />
                </div>
              )
            )}

            {isScratchpad && scratchLeftOpen && (
              <>
                <div
                  className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45"
                  onClick={() => setScratchLeftOpen(false)}
                />
                <div className="fixed top-12 bottom-0 left-0 z-30 w-[min(86vw,290px)] shadow-2xl">
                  <LeftSidebar />
                </div>
              </>
            )}

            <div className="flex-1 min-w-0 h-full">
              <LyricEditor
                onRequestOpenBeat={() => setBeatPickerOpen(true)}
                ipadMode={isIpad}
                leftDrawerOpen={isScratchpad ? scratchLeftOpen : leftOpen}
                onToggleLeftDrawer={isScratchpad ? toggleScratchLeft : isIpad ? toggleIpadLeft : () => setLeftOpen(!leftOpen)}
                toolsDrawerOpen={isScratchpad ? scratchToolsOpen : rightOpen}
                onToggleToolsDrawer={isScratchpad ? toggleScratchRight : isIpad ? toggleIpadRight : () => setRightOpen(!rightOpen)}
              />
            </div>

            {!isScratchpad && rightOpen && (
              isIpad ? (
                <>
                  <div className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45 xl:hidden" onClick={() => setRightOpen(false)} />
                  <div className="fixed top-12 bottom-0 right-0 z-30 w-[min(90vw,360px)] shadow-2xl xl:static xl:z-auto xl:w-[340px] xl:shrink-0 xl:shadow-none h-auto xl:h-full">
                    <RightPanel isPlaying={isPlaying} onStartBeat={() => setTogglePlaySignal((n) => n + 1)} />
                  </div>
                </>
              ) : (
                <div className="w-[340px] shrink-0 h-full">
                  <RightPanel isPlaying={isPlaying} onStartBeat={() => setTogglePlaySignal((n) => n + 1)} />
                </div>
              )
            )}

            {isScratchpad && scratchToolsOpen && (
              <>
                <div
                  className="fixed top-12 inset-x-0 bottom-0 z-20 bg-black/45"
                  onClick={() => setScratchToolsOpen(false)}
                />
                <div className="fixed top-12 bottom-0 right-0 z-30 w-[min(90vw,360px)] shadow-2xl">
                  <RightPanel isPlaying={isPlaying} onStartBeat={() => setTogglePlaySignal((n) => n + 1)} />
                </div>
              </>
            )}
          </div>

          {/* Mobile: 1 màn hình + bottom navigation (tắt trên iPad) */}
          {!isIpad && (
            <div className="flex-1 min-h-0 md:hidden">
              {activeMobileTab === 'editor' && (
                <LyricEditor onRequestOpenBeat={() => setBeatPickerOpen(true)} />
              )}
              {activeMobileTab === 'rhyme' && <RightPanel forceTab="rhyme" />}
              {activeMobileTab === 'brainstorm' && (
                <RightPanel
                  forceTab="brainstorm"
                  isPlaying={isPlaying}
                  onStartBeat={() => setTogglePlaySignal((n) => n + 1)}
                />
              )}
              {activeMobileTab === 'vault' && (
                <LeftSidebar onSelectSongMobile={() => setActiveMobileTab('editor')} />
              )}
            </div>
          )}

          {/* Thanh Beat Dock */}
          <BeatDock
            isPlaying={isPlaying}
            setIsPlaying={setIsPlaying}
            onTapTempo={handleTapTempo}
            togglePlaySignal={togglePlaySignal}
            jumpBarSignal={jumpBarSignal}
            jumpSectionSignal={jumpSectionSignal}
            loopCurrentSectionSignal={loopCurrentSectionSignal}
            openFileSignal={openFileSignal}
            ipadMode={isIpad}
            ipadDockHidden={isIpad ? ipadDockHidden : false}
            onToggleIpadDockHidden={() => setIpadDockHidden((v) => !v)}
          />

          {/* Mobile Bottom Nav (tắt trên iPad) */}
          {!isIpad && (
            <nav className="md:hidden grid grid-cols-4 border-t border-[#332f29] bg-[#141311] shrink-0 pb-[env(safe-area-inset-bottom)]">
              {MOBILE_TABS.map((t) => {
                const Icon = t.icon;
                const active = activeMobileTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveMobileTab(t.id)}
                    className={`py-2 flex flex-col items-center gap-0.5 text-[10px] font-mono ${
                      active ? 'text-[#e09f3e]' : 'text-[#8c8477]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      )}

      {isIpad && workspaceMode === 'studio' && (
        <IpadPencilPalette
          isPlaying={isPlaying}
          rhymeHighlight={rhymeHighlight}
          pencilActive={pencilActive}
          leftDrawerOpen={isScratchpad ? scratchLeftOpen : leftOpen}
          rightDrawerOpen={isScratchpad ? scratchToolsOpen : rightOpen}
          dockHidden={ipadDockHidden}
          onToggleDockHidden={() => setIpadDockHidden((v) => !v)}
          hasLoop={activeSong?.beat.loopStartSec != null}
          onRestartLoop={handleRestartLoop}
          feedback={ipadFeedback}
          onFeedback={showIpadFeedback}
          onTogglePlay={() => setTogglePlaySignal((n) => n + 1)}
          onJumpBar={(deltaBars) => setJumpBarSignal({ deltaBars, nonce: Date.now() })}
          onJumpSection={(dir) => setJumpSectionSignal({ dir, nonce: Date.now() })}
          onTapTempo={handleTapTempo}
          onStampAndAdvance={stampAndAdvanceLine}
          onLoopSection={() => setLoopCurrentSectionSignal((n) => n + 1)}
          onToggleRhyme={toggleRhymeHighlight}
          onToggleLeftDrawer={isScratchpad ? toggleScratchLeft : toggleIpadLeft}
          onToggleRightDrawer={isScratchpad ? toggleScratchRight : toggleIpadRight}
        />
      )}

      <QuickCaptureModal />
      <BeatPrepModal onCreatedSongMobile={() => setActiveMobileTab('editor')} />
      <BeatPickerModal />
      <AuthModal />
      <ZenStageMode />
    </div>
  );
}
