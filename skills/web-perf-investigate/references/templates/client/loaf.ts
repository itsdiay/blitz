import { perfBuffer } from "./buffer";

type LoafLike = PerformanceEntry & {
  blockingDuration?: number;
  renderStart?: number;
  styleAndLayoutStart?: number;
  startTime: number;
  duration: number;
  scripts?: Array<{
    sourceURL?: string;
    sourceFunctionName?: string;
    invoker?: string;
    duration?: number;
  }>;
};

function observeType(type: string, onEntry: (entry: PerformanceEntry) => void): () => void {
  if (typeof PerformanceObserver === "undefined") return () => undefined;
  try {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) onEntry(entry);
    });
    observer.observe({ type, buffered: true } as PerformanceObserverInit);
    return () => observer.disconnect();
  } catch {
    return () => undefined;
  }
}

export function observeLongAnimationFrames(): () => void {
  return observeType("long-animation-frame", (entry) => {
    const loaf = entry as LoafLike;
    const renderMs = loaf.renderStart != null ? Math.max(0, loaf.startTime + loaf.duration - loaf.renderStart) : null;
    const styleAndLayoutMs = loaf.styleAndLayoutStart != null && loaf.renderStart != null
      ? Math.max(0, loaf.styleAndLayoutStart - loaf.renderStart)
      : null;
    perfBuffer.recordLoaf({
      startedAt: loaf.startTime,
      durationMs: loaf.duration,
      blockingMs: loaf.blockingDuration || 0,
      styleAndLayoutMs,
      renderMs,
      scripts: (loaf.scripts || []).slice(0, 5).map((script) => ({
        source: [script.sourceURL, script.sourceFunctionName].filter(Boolean).join(":") || "(script)",
        invoker: script.invoker || "",
        durationMs: script.duration || 0,
      })),
    });
  });
}

export function observeLongTasks(): () => void {
  return observeType("longtask", (entry) => {
    perfBuffer.recordLongTask({
      startedAt: entry.startTime,
      durationMs: entry.duration,
    });
  });
}
