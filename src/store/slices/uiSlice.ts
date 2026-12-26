import type { BarLabSliceCreator, UiSlice } from '../types';

export const createUiSlice: BarLabSliceCreator<UiSlice> = (set) => ({
  rhymeHighlight: true,
  zenMode: false,
  leftOpen: true,
  rightOpen: true,
  activeRightTab: 'rhyme',
  activeMobileTab: 'editor',
  editorView: 'verse',
  quickCaptureOpen: false,
  authModalOpen: false,
  workspaceMode: 'studio',
  beatPickerOpen: false,

  setRhymeHighlight: (val) => set({ rhymeHighlight: val }),
  toggleRhymeHighlight: () => set((s) => ({ rhymeHighlight: !s.rhymeHighlight })),
  setZenMode: (val) => set({ zenMode: val }),
  setLeftOpen: (val) => set({ leftOpen: val }),
  setRightOpen: (val) => set({ rightOpen: val }),
  setActiveRightTab: (tab) => set({ activeRightTab: tab, rightOpen: true }),
  setActiveMobileTab: (tab) => set({ activeMobileTab: tab }),
  setEditorView: (view) => set({ editorView: view }),
  setQuickCaptureOpen: (val) => set({ quickCaptureOpen: val }),
  setAuthModalOpen: (val) => set({ authModalOpen: val }),
  setWorkspaceMode: (mode) => set({ workspaceMode: mode }),
  setBeatPickerOpen: (open) => set({ beatPickerOpen: open }),
});
