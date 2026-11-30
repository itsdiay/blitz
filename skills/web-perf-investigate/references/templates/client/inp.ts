import { onINP } from "web-vitals/attribution";
import { perfBuffer } from "./buffer";
import type { PerfEventTiming } from "./types";

function targetName(node: EventTarget | null | undefined): string {
  if (!node || !(node instanceof Element)) return "";
  const testId = node.getAttribute("data-testid");
  if (testId) return `[data-testid="${testId}"]`;
  const label = node.getAttribute("aria-label") || node.getAttribute("aria-labelledby");
  if (label) return `${node.tagName.toLowerCase()}[aria-label="${label}"]`;
  const text = node.textContent?.trim().replace(/\s+/g, " ").slice(0, 48);
  return text ? `${node.tagName.toLowerCase()}:${text}` : node.tagName.toLowerCase();
}

export function parseEventEntry(entry: PerformanceEventTiming): PerfEventTiming {
  const processingStart = entry.processingStart || entry.startTime;
  const processingEnd = entry.processingEnd || processingStart;
  const duration = entry.duration || 0;
  const inputDelayMs = Math.max(0, processingStart - entry.startTime);
  const processingMs = Math.max(0, processingEnd - processingStart);
  const presentationMs = Math.max(0, duration - inputDelayMs - processingMs);
  return {
    name: entry.name,
    startedAt: entry.startTime,
    durationMs: duration,
    processingStartMs: processingStart,
    processingEndMs: processingEnd,
    inputDelayMs,
    processingMs,
    presentationMs,
    interactionId: entry.interactionId || 0,
    target: targetName(entry.target),
  };
}

export function observeEventTiming(): () => void {
  if (typeof PerformanceObserver === "undefined") return () => undefined;
  let observer: PerformanceObserver;
  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.entryType !== "event" && entry.entryType !== "first-input") continue;
        perfBuffer.recordEvent(parseEventEntry(entry as PerformanceEventTiming));
      }
    });
    observer.observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  } catch {
    return () => undefined;
  }
  return () => observer.disconnect();
}

export function observeInp(): () => void {
  let cancelled = false;
  onINP((metric) => {
    if (cancelled) return;
    const attribution = metric.attribution;
    perfBuffer.recordInp({
      valueMs: metric.value,
      rating: metric.rating,
      interactionType: attribution?.interactionType,
      interactionTarget: attribution?.interactionTarget,
      inputDelayMs: attribution?.inputDelay ?? null,
      processingDurationMs: attribution?.processingDuration ?? null,
      presentationDelayMs: attribution?.presentationDelay ?? null,
      loadState: attribution?.loadState,
    });
  }, { reportAllChanges: true, durationThreshold: 16 });
  return () => {
    cancelled = true;
  };
}
