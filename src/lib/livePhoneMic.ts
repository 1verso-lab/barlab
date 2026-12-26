import { useEffect, useState } from 'react';

export interface LivePhoneMicState {
  stream: MediaStream | null;
  connected: boolean;
  latencyMs: number;
  audioCtx: AudioContext | null;
}

let state: LivePhoneMicState = {
  stream: null,
  connected: false,
  latencyMs: 60,
  audioCtx: null,
};

const listeners = new Set<() => void>();

export function setLivePhoneMic(patch: Partial<LivePhoneMicState>): void {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

export function getLivePhoneMic(): LivePhoneMicState {
  return state;
}

export async function resumeLivePhoneMicAudio(): Promise<void> {
  if (state.audioCtx && state.audioCtx.state === 'suspended') {
    await state.audioCtx.resume().catch(() => undefined);
  }
}

export function useLivePhoneMic(): LivePhoneMicState {
  const [snap, setSnap] = useState<LivePhoneMicState>(state);
  useEffect(() => {
    const onChange = () => setSnap(state);
    listeners.add(onChange);
    setSnap(state);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return snap;
}
