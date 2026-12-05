export interface GardenSnapshot {
  text: string;
  seed: number;
}

export interface HistoryState {
  past: GardenSnapshot[];
  future: GardenSnapshot[];
}

const MAX_HISTORY = 40;

export function createHistoryState(): HistoryState {
  return { past: [], future: [] };
}

export function pushSnapshot(state: HistoryState, snapshot: GardenSnapshot): HistoryState {
  const top = state.past[state.past.length - 1];
  if (top && top.text === snapshot.text && top.seed === snapshot.seed) {
    return state;
  }
  const past = [...state.past, snapshot];
  if (past.length > MAX_HISTORY) past.shift();
  return { past, future: [] };
}

export function stepUndo(
  state: HistoryState,
  current: GardenSnapshot
): { nextState: HistoryState; target: GardenSnapshot | null } {
  if (state.past.length === 0) return { nextState: state, target: null };
  const target = state.past[state.past.length - 1];
  return {
    nextState: {
      past: state.past.slice(0, -1),
      future: [current, ...state.future].slice(0, MAX_HISTORY),
    },
    target,
  };
}

export function stepRedo(
  state: HistoryState,
  current: GardenSnapshot
): { nextState: HistoryState; target: GardenSnapshot | null } {
  if (state.future.length === 0) return { nextState: state, target: null };
  const target = state.future[0];
  return {
    nextState: {
      past: [...state.past, current].slice(-MAX_HISTORY),
      future: state.future.slice(1),
    },
    target,
  };
}
