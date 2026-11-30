import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";

type Measure = {
  name: string;
  dur: number;
  desc?: string;
};

type Store = {
  measures: Measure[];
};

const als = new AsyncLocalStorage<Store>();

function isPromise<T>(value: T | Promise<T>): value is Promise<T> {
  return Boolean(value) && typeof (value as Promise<T>).then === "function";
}

export function measurePerf<T>(name: string, run: () => T, desc?: string): T {
  const store = als.getStore();
  const start = performance.now();
  const finish = (value: T): T => {
    store?.measures.push({ name, dur: performance.now() - start, desc });
    return value;
  };
  try {
    const result = run();
    if (isPromise(result)) {
      return result.then(finish, (error: unknown) => {
        finish(undefined as T);
        throw error;
      }) as T;
    }
    return finish(result);
  } catch (error) {
    finish(undefined as T);
    throw error;
  }
}

export function formatServerTiming(measures: Measure[]): string {
  return measures.map((row) => {
    const dur = `dur=${Number(row.dur).toFixed(1)}`;
    const desc = row.desc ? `;desc="${row.desc.replace(/["\\]/g, "")}"` : "";
    return `${sanitizeName(row.name)};${dur}${desc}`;
  }).join(", ");
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "metric";
}

export function serverTimingMiddleware(_req: Request, res: Response, next: NextFunction): void {
  const store: Store = { measures: [] };
  const start = performance.now();
  const originalEnd = res.end.bind(res);
  res.end = ((...args: Parameters<Response["end"]>) => {
    if (!res.headersSent) {
      const measures = [{ name: "total", dur: performance.now() - start }, ...store.measures];
      res.setHeader("Server-Timing", formatServerTiming(measures));
      res.setHeader("Timing-Allow-Origin", "*");
    }
    return originalEnd(...args);
  }) as Response["end"];
  als.run(store, () => next());
}
