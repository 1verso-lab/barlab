import { Download, Highlighter, Lightbulb, Mic } from 'lucide-react';
import { useBarLabStore } from '../../store/useBarLabStore';
import type { RightPanelTab } from '../../types';
import { RhymeFinder } from './RhymeFinder';
import { BrainstormPanel } from './BrainstormPanel';
import { VoiceMemoPanel } from './VoiceMemoPanel';
import { SyncExportPanel } from './SyncExportPanel';

const TABS: Array<{ id: RightPanelTab; label: string; icon: typeof Highlighter }> = [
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
        <div className="grid grid-cols-4 border-b border-[#332f29] shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveRightTab(t.id)}
                className={`py-2.5 text-[10px] font-mono uppercase tracking-wide border-b-2 transition-colors flex flex-col items-center justify-center gap-0.5 ${
                  active
                    ? 'border-[#e09f3e] text-[#e09f3e] bg-[#211e1a]'
                    : 'border-transparent text-[#8c8477] hover:text-[#efe9dc]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex-1 min-h-0">
        {tab === 'rhyme' && <RhymeFinder />}
        {tab === 'brainstorm' && <BrainstormPanel isPlaying={isPlaying} onStartBeat={onStartBeat} />}
        {tab === 'memos' && <VoiceMemoPanel />}
        {tab === 'export' && <SyncExportPanel />}
      </div>
    </aside>
  );
}
