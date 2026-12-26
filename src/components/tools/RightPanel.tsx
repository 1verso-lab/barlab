import { Download, Highlighter, Lightbulb, Mic, StickyNote } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';
import type { RightPanelTab } from '../../types';
import { ScratchpadPanel } from './ScratchpadPanel';
import { RhymeFinder } from './RhymeFinder';
import { BrainstormPanel } from './BrainstormPanel';
import { VoiceMemoPanel } from './VoiceMemoPanel';
import { SyncExportPanel } from './SyncExportPanel';

const TABS: Array<{ id: RightPanelTab; label: string; icon: typeof Highlighter }> = [
  { id: 'scratchpad', label: 'Nháp', icon: StickyNote },
  { id: 'rhyme', label: 'Vần', icon: Highlighter },
  { id: 'brainstorm', label: 'Ý tưởng', icon: Lightbulb },
  { id: 'memos', label: 'Thu nháp', icon: Mic },
  { id: 'export', label: 'Xuất', icon: Download },
];

export function RightPanel({
  forceTab,
  isPlaying,
  onStartBeat,
}: {
  forceTab?: RightPanelTab;
  isPlaying?: boolean;
  onStartBeat?: () => void;
}) {
  const { activeRightTab, setActiveRightTab } = useBarLabStore();
  const tab = forceTab ?? activeRightTab;

  return (
    <aside className="flex flex-col h-full bg-[#191714] border-l border-[#332f29]">
      {!forceTab && (
        <div className="grid grid-cols-5 border-b border-[#332f29] shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveRightTab(t.id)}
                className={`py-2.5 text-[11px] font-medium border-b-2 transition-colors flex flex-col items-center justify-center gap-1 ${
                  active
                    ? 'border-[#e2a241] text-[#f0be71] bg-[#211e1a]'
                    : 'border-transparent text-[#9a9183] hover:text-[#f3ede0]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex-1 min-h-0">
        {tab === 'scratchpad' && <ScratchpadPanel />}
        {tab === 'rhyme' && <RhymeFinder />}
        {tab === 'brainstorm' && <BrainstormPanel isPlaying={isPlaying} onStartBeat={onStartBeat} />}
        {tab === 'memos' && <VoiceMemoPanel />}
        {tab === 'export' && <SyncExportPanel />}
      </div>
    </aside>
  );
}
