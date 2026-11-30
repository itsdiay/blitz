import { Profiler, type ReactNode } from "react";
import { perfBuffer } from "./buffer";

function onRender(
  id: string,
  phase: "mount" | "update" | "nested-update",
  actualDuration: number,
  baseDuration: number,
  startTime: number,
  commitTime: number,
) {
  if (!import.meta.env.DEV) return;
  perfBuffer.recordCommit({
    id,
    phase,
    actualDurationMs: actualDuration,
    baseDurationMs: baseDuration,
    startTime,
    commitTime,
  });
}

export function PerfRoot({ children }: { children: ReactNode }) {
  if (!import.meta.env.DEV) return children;
  return (
    <Profiler id="app" onRender={onRender}>
      {children}
    </Profiler>
  );
}
