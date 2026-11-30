export type PerfPhase = "input" | "processing" | "presentation" | "network" | "unknown";

export type ServerTimingMetric = {
  name: string;
  durationMs: number;
  description?: string;
};

export type PerfFetchRecord = {
  startedAt: number;
  durationMs: number;
  method: string;
  url: string;
  status: number;
  serverTiming: ServerTimingMetric[];
  totalHeaderMs: number | null;
};

export type PerfLoafRecord = {
  startedAt: number;
  durationMs: number;
  blockingMs: number;
  styleAndLayoutMs: number | null;
  renderMs: number | null;
  scripts: Array<{
    source: string;
    invoker: string;
    durationMs: number;
  }>;
};

export type PerfLongTaskRecord = {
  startedAt: number;
  durationMs: number;
};

export type PerfReactCommit = {
  id: string;
  phase: "mount" | "update" | "nested-update";
  actualDurationMs: number;
  baseDurationMs: number;
  startTime: number;
  commitTime: number;
};

export type PerfEventTiming = {
  name: string;
  startedAt: number;
  durationMs: number;
  processingStartMs: number;
  processingEndMs: number;
  inputDelayMs: number;
  processingMs: number;
  presentationMs: number;
  interactionId: number;
  target: string;
};

export type PerfInpAttribution = {
  valueMs: number;
  rating: string;
  interactionType?: string;
  interactionTarget?: string;
  inputDelayMs: number | null;
  processingDurationMs: number | null;
  presentationDelayMs: number | null;
  loadState?: string;
};

export type PerfInteraction = {
  name: string;
  startedAt: number;
  endedAt: number;
  clickToPaintMs: number;
  event: PerfEventTiming | null;
  longTasks: PerfLongTaskRecord[];
  loafs: PerfLoafRecord[];
  fetches: PerfFetchRecord[];
  reactCommits: PerfReactCommit[];
  dominant: PerfPhase;
};

export type PerfSnapshot = {
  startedAt: number;
  inp: PerfInpAttribution | null;
  interactions: PerfInteraction[];
  fetches: PerfFetchRecord[];
  loafs: PerfLoafRecord[];
  longTasks: PerfLongTaskRecord[];
  reactCommits: PerfReactCommit[];
  events: PerfEventTiming[];
};

export type PerfBuffer = {
  snapshot: () => PerfSnapshot;
  reset: () => void;
  beginInteraction: (name: string) => void;
  endInteraction: () => Promise<PerfInteraction | null>;
  recordFetch: (row: PerfFetchRecord) => void;
  recordLoaf: (row: PerfLoafRecord) => void;
  recordLongTask: (row: PerfLongTaskRecord) => void;
  recordCommit: (row: PerfReactCommit) => void;
  recordEvent: (row: PerfEventTiming) => void;
  recordInp: (row: PerfInpAttribution) => void;
};
