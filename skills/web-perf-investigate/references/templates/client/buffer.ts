import type {
  PerfBuffer,
  PerfEventTiming,
  PerfFetchRecord,
  PerfInpAttribution,
  PerfInteraction,
  PerfLoafRecord,
  PerfLongTaskRecord,
  PerfPhase,
  PerfReactCommit,
  PerfSnapshot,
} from "./types";

const MAX = 200;

type OpenInteraction = {
  name: string;
  startedAt: number;
  fetchFrom: number;
  loafFrom: number;
  longFrom: number;
  commitFrom: number;
  eventFrom: number;
};

const state: {
  startedAt: number;
  fetches: PerfFetchRecord[];
  loafs: PerfLoafRecord[];
  longTasks: PerfLongTaskRecord[];
  reactCommits: PerfReactCommit[];
  events: PerfEventTiming[];
  interactions: PerfInteraction[];
  inp: PerfInpAttribution | null;
  open: OpenInteraction | null;
} = emptyState();

function emptyState() {
  return {
    startedAt: now(),
    fetches: [] as PerfFetchRecord[],
    loafs: [] as PerfLoafRecord[],
    longTasks: [] as PerfLongTaskRecord[],
    reactCommits: [] as PerfReactCommit[],
    events: [] as PerfEventTiming[],
    interactions: [] as PerfInteraction[],
    inp: null as PerfInpAttribution | null,
    open: null as OpenInteraction | null,
  };
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function push<T>(list: T[], row: T): void {
  list.push(row);
  if (list.length > MAX) list.splice(0, list.length - MAX);
}

function sliceFrom<T>(list: T[], index: number): T[] {
  return list.slice(Math.max(0, index));
}

function pickEvent(events: PerfEventTiming[], startedAt: number, endedAt: number): PerfEventTiming | null {
  const windowed = events.filter((row) => row.startedAt >= startedAt - 16 && row.startedAt <= endedAt);
  if (!windowed.length) return null;
  return windowed.reduce((best, row) => (row.durationMs > best.durationMs ? row : best));
}

function dominantPhase(row: {
  event: PerfEventTiming | null;
  fetches: PerfFetchRecord[];
  longTasks: PerfLongTaskRecord[];
  reactCommits: PerfReactCommit[];
}): PerfPhase {
  const processing = row.event?.processingMs ?? 0;
  const input = row.event?.inputDelayMs ?? 0;
  const presentation = row.event?.presentationMs ?? 0;
  const network = row.fetches.reduce((sum, item) => sum + item.durationMs, 0);
  const mainThread = processing + row.longTasks.reduce((sum, item) => sum + item.durationMs, 0)
    + row.reactCommits.reduce((sum, item) => sum + item.actualDurationMs, 0);
  if (network > 80 && network > mainThread && network > input && network > presentation) return "network";
  if (input >= processing && input >= presentation && input >= 40) return "input";
  if (presentation >= processing && presentation >= 40) return "presentation";
  if (mainThread >= 16 || processing >= 16) return "processing";
  return "unknown";
}

function snapshot(): PerfSnapshot {
  return {
    startedAt: state.startedAt,
    inp: state.inp,
    interactions: [...state.interactions],
    fetches: [...state.fetches],
    loafs: [...state.loafs],
    longTasks: [...state.longTasks],
    reactCommits: [...state.reactCommits],
    events: [...state.events],
  };
}

function reset(): void {
  Object.assign(state, emptyState());
}

function beginInteraction(name: string): void {
  state.open = {
    name,
    startedAt: now(),
    fetchFrom: state.fetches.length,
    loafFrom: state.loafs.length,
    longFrom: state.longTasks.length,
    commitFrom: state.reactCommits.length,
    eventFrom: state.events.length,
  };
}

async function endInteraction(): Promise<PerfInteraction | null> {
  const open = state.open;
  if (!open) return null;
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  await new Promise((resolve) => setTimeout(resolve, 80));
  const endedAt = now();
  const inWindow = <T extends { startedAt: number }>(rows: T[]) =>
    rows.filter((row) => row.startedAt >= open.startedAt - 8 && row.startedAt <= endedAt);
  const event = pickEvent(inWindow(sliceFrom(state.events, open.eventFrom)), open.startedAt, endedAt);
  const record: PerfInteraction = {
    name: open.name,
    startedAt: open.startedAt,
    endedAt,
    clickToPaintMs: endedAt - open.startedAt,
    event,
    longTasks: inWindow(sliceFrom(state.longTasks, open.longFrom)),
    loafs: inWindow(sliceFrom(state.loafs, open.loafFrom)),
    fetches: inWindow(sliceFrom(state.fetches, open.fetchFrom)),
    reactCommits: sliceFrom(state.reactCommits, open.commitFrom).filter((row) => row.startTime >= open.startedAt - 8),
    dominant: "unknown",
  };
  record.dominant = dominantPhase(record);
  state.open = null;
  push(state.interactions, record);
  return record;
}

export const perfBuffer: PerfBuffer = {
  snapshot,
  reset,
  beginInteraction,
  endInteraction,
  recordFetch: (row) => push(state.fetches, row),
  recordLoaf: (row) => push(state.loafs, row),
  recordLongTask: (row) => push(state.longTasks, row),
  recordCommit: (row) => push(state.reactCommits, row),
  recordEvent: (row) => push(state.events, row),
  recordInp: (row) => {
    state.inp = row;
  },
};

export function installPerfBuffer(): PerfBuffer {
  if (typeof window !== "undefined") {
    window.__PERF__ = perfBuffer;
  }
  return perfBuffer;
}

declare global {
  interface Window {
    __PERF__?: PerfBuffer;
  }
}
