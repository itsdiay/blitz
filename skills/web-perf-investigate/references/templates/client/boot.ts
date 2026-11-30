import { installPerfBuffer } from "./buffer";
import { installFetchObserver } from "./fetch";
import { observeEventTiming, observeInp } from "./inp";
import { observeLongAnimationFrames, observeLongTasks } from "./loaf";

let booted = false;

export function bootPerf(): void {
  if (!import.meta.env.DEV || booted || typeof window === "undefined") return;
  booted = true;
  installPerfBuffer();
  installFetchObserver();
  observeEventTiming();
  observeInp();
  observeLongAnimationFrames();
  observeLongTasks();
}

bootPerf();
