import { beforeEach, describe, expect, it, vi } from "vitest";
import { installPerfBuffer, perfBuffer } from "./buffer";

describe("perfBuffer", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    perfBuffer.reset();
  });

  it("attributes a click with long processing and no network as processing", async () => {
    installPerfBuffer();
    perfBuffer.beginInteraction("tab-switch");
    const t = performance.now();
    perfBuffer.recordEvent({
      name: "click",
      startedAt: t,
      durationMs: 180,
      processingStartMs: t + 2,
      processingEndMs: t + 150,
      inputDelayMs: 2,
      processingMs: 148,
      presentationMs: 30,
      interactionId: 1,
      target: "button",
    });
    perfBuffer.recordCommit({
      id: "app",
      phase: "update",
      actualDurationMs: 90,
      baseDurationMs: 40,
      startTime: t,
      commitTime: t + 90,
    });
    const row = await perfBuffer.endInteraction();
    expect(row?.dominant).toBe("processing");
    expect(row?.reactCommits).toHaveLength(1);
    expect(row?.fetches).toHaveLength(0);
  });

  it("attributes a click that waits on API as network", async () => {
    perfBuffer.beginInteraction("save");
    const t = performance.now();
    perfBuffer.recordFetch({
      startedAt: t,
      durationMs: 420,
      method: "PATCH",
      url: "/api/resource/x",
      status: 200,
      serverTiming: [{ name: "total", durationMs: 380 }, { name: "db", durationMs: 310 }],
      totalHeaderMs: 380,
    });
    perfBuffer.recordEvent({
      name: "click",
      startedAt: t,
      durationMs: 40,
      processingStartMs: t + 2,
      processingEndMs: t + 18,
      inputDelayMs: 2,
      processingMs: 16,
      presentationMs: 22,
      interactionId: 2,
      target: "button",
    });
    const row = await perfBuffer.endInteraction();
    expect(row?.dominant).toBe("network");
    expect(row?.fetches[0]?.serverTiming[1]?.name).toBe("db");
  });

  it("does not attribute LoAFs that started before the click", async () => {
    perfBuffer.beginInteraction("chip");
    const openAt = performance.now();
    perfBuffer.recordLoaf({
      startedAt: openAt - 200,
      durationMs: 140,
      blockingMs: 80,
      renderMs: 40,
      styleAndLayoutMs: 20,
      scripts: [],
    });
    perfBuffer.recordLoaf({
      startedAt: openAt,
      durationMs: 18,
      blockingMs: 4,
      renderMs: 8,
      styleAndLayoutMs: 6,
      scripts: [],
    });
    const row = await perfBuffer.endInteraction();
    expect(row?.loafs).toHaveLength(1);
    expect(row?.loafs[0]?.durationMs).toBe(18);
  });
});
