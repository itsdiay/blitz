import { perfBuffer } from "./buffer";
import type { ServerTimingMetric } from "./types";

export function parseServerTiming(header: string | null): ServerTimingMetric[] {
  if (!header) return [];
  return header.split(",").map((part) => {
    const tokens = part.split(";").map((token) => token.trim()).filter(Boolean);
    const name = tokens.shift() || "unknown";
    let durationMs = 0;
    let description: string | undefined;
    for (const token of tokens) {
      const [key, raw] = token.split("=").map((item) => item.trim());
      if (key === "dur") durationMs = Number(raw) || 0;
      if (key === "desc") description = raw?.replace(/^"|"$/g, "");
    }
    return { name, durationMs, description };
  });
}

function methodOf(init?: RequestInfo | URL, options?: RequestInit): string {
  if (options?.method) return options.method.toUpperCase();
  if (typeof Request !== "undefined" && init instanceof Request) return init.method.toUpperCase();
  return "GET";
}

function urlOf(init: RequestInfo | URL): string {
  if (typeof init === "string") return init;
  if (init instanceof URL) return init.href;
  if (typeof Request !== "undefined" && init instanceof Request) return init.url;
  return String(init);
}

function isApiUrl(url: string): boolean {
  return url.includes("/api/") || url.startsWith("/api") || url.includes("/graphql");
}

function pathnameOf(url: string): string {
  try {
    return new URL(url, "http://localhost").pathname;
  } catch {
    return url;
  }
}

function serverTimingFromResource(url: string, startedAt: number): ServerTimingMetric[] {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") return [];
  const want = pathnameOf(url);
  const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (!entry?.serverTiming?.length) continue;
    if (Math.abs(entry.startTime - startedAt) > 4000) continue;
    if (pathnameOf(entry.name) !== want && !entry.name.includes(want)) continue;
    return entry.serverTiming.map((row) => ({
      name: row.name,
      durationMs: row.duration,
      description: row.description || undefined,
    }));
  }
  return [];
}

export function installFetchObserver(): () => void {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return () => undefined;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input);
    const method = methodOf(input, init);
    const startedAt = performance.now();
    const response = await original(input, init);
    if (isApiUrl(url)) {
      const fromHeader = parseServerTiming(response.headers.get("Server-Timing"));
      const serverTiming = fromHeader.length ? fromHeader : serverTimingFromResource(url, startedAt);
      const total = serverTiming.find((row) => row.name === "total")?.durationMs ?? null;
      perfBuffer.recordFetch({
        startedAt,
        durationMs: performance.now() - startedAt,
        method,
        url,
        status: response.status,
        serverTiming,
        totalHeaderMs: total,
      });
    }
    return response;
  };
  return () => {
    window.fetch = original;
  };
}
