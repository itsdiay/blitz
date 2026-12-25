import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareMotion, mergeTracks, summarizeTrack, updatesToCheck } from "./motion.mjs";

const STEP = 32;
const has = (actual, wanted) => {
  for (const [key, value] of Object.entries(wanted)) assert.equal(actual[key], value, key);
};
const at = (y, o = 1) => ({ x: 0, y, w: 100, h: 40, o, k: "" });
const still = (y, n) => Array.from({ length: n }, () => at(y));
const track = (shows, extra = {}) => ({
  shows,
  moves: 0,
  travels: 0,
  jumps: 0,
  flashes: 0,
  loops: false,
  ...extra,
});

describe("summarizeTrack", () => {
  it("tells a glide from a jump", () => {
    const glide = Array.from({ length: 10 }, (_, i) => at(i * 6));
    has(summarizeTrack([...still(0, 5), ...glide, ...still(54, 5)], STEP), {
      travels: 1,
      jumps: 0,
    });
    has(summarizeTrack([...still(0, 5), ...still(54, 5)], STEP), { jumps: 1 });
  });

  it("measures when something shows and how long it moves in", () => {
    const frames = [null, null, at(0, 0.2), at(0, 0.6), at(0, 1), at(0, 1), at(0, 1)];
    has(summarizeTrack(frames, STEP), { shows: 64, moves: 64, loops: false });
  });

  it("does not count a flash as showing", () => {
    const frames = [at(0), null, null, ...still(0, 10)];
    has(summarizeTrack(frames, STEP), { shows: 96, flashes: 1 });
  });

  it("sees movement that never stops", () => {
    const frames = Array.from({ length: 60 }, (_, i) => ({ ...at(0), k: String(i) }));
    assert.equal(summarizeTrack(frames, STEP).loops, true);
  });
});

describe("compareMotion", () => {
  const design = { rings: track(900), task: track(2200, { moves: 400 }), answer: track(4000) };

  it("accepts the same motion, also when the answer arrives later", () => {
    const later = {
      rings: track(1900),
      task: track(3250, { moves: 380 }),
      answer: track(5000),
    };
    assert.deepEqual(compareMotion(design, design), []);
    assert.deepEqual(compareMotion(design, later), []);
  });

  it("fails on a wrong order, once per thing that came too late", () => {
    const app = { rings: track(5000), task: track(1200, { moves: 400 }), answer: track(2200) };
    assert.deepEqual(compareMotion(design, app), [
      '"rings" must show before "task", "answer", not after.',
    ]);
  });

  it("fails on missing, instant, slow and stopped movement", () => {
    assert.match(compareMotion(design, { ...design, rings: { shows: null } })[0], /never shows/);
    assert.match(compareMotion(design, { ...design, task: track(2200) })[0], /appears at once/);
    assert.match(compareMotion(design, { ...design, answer: track(5200) })[0], /shows 4300 ms/);
    const loop = { rays: track(0, { loops: true }) };
    assert.match(compareMotion(loop, { rays: track(0) })[0], /stops moving/);
  });

  it("only looks at how a list travels, because its data differs", () => {
    const rows = mergeTracks([track(0, { travels: 3 }), track(500, { travels: 1 })]);
    assert.deepEqual(compareMotion({ rows }, { rows: { ...rows, travels: 40 } }), []);
    assert.match(compareMotion({ rows }, { rows: { ...rows, jumps: 14 } })[0], /jumps 14 times/);
    assert.match(compareMotion({ rows }, { rows: { ...rows, travels: 0 } })[0], /never change/);
  });
});

describe("updatesToCheck", () => {
  const row = (id, mark) => `| ${id} | What | Canvas | ${mark} | | | | |`;
  const recorded = ["2026-01-01-01-home", "2026-01-01-02-share"];
  const before = [row("2026-01-01-01", "⬜ To do"), row("2026-01-01-02", "✅ Done")].join("\n");
  const after = before.replace("⬜ To do", "✅ Done");

  it("picks updates this branch marks as built, and no others", () => {
    assert.deepEqual(updatesToCheck({ changedFiles: [], before, after, recorded }), [recorded[0]]);
    assert.deepEqual(updatesToCheck({ changedFiles: [], before, after: before, recorded }), []);
  });

  it("picks a built update when its check changes, but not one still to do", () => {
    const changedFiles = recorded.map((folder) => `apps/web/motion/${folder}.json`);
    assert.deepEqual(updatesToCheck({ changedFiles, before, after: before, recorded }), [
      recorded[1],
    ]);
  });
});
