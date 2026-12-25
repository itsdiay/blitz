/**
 * Pure helpers for scripts/motion-check.mjs. No browser here, so they can be unit tested.
 *
 * A frame is what one watched thing looked like at one moment:
 *   null when it could not be seen, otherwise { x, y, w, h, o, k }
 *   (position, size, opacity, and a key for everything else that can move: transform, path, color, text).
 */

const PLACE = 16; // px moved before a move counts as a change of place
const FLASH = 100; // ms on screen that counts as a flash
const SETTLE = 200; // ms without a change that ends a move

const differs = (a, b) =>
  Math.abs(a.x - b.x) > 0.5 ||
  Math.abs(a.y - b.y) > 0.5 ||
  Math.abs(a.w - b.w) > 0.5 ||
  Math.abs(a.h - b.h) > 0.5 ||
  Math.abs(a.o - b.o) > 0.01 ||
  a.k !== b.k;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** When a thing first shows, how long it moves after that, how often it teleports, and if it never stops. */
export function summarizeTrack(allFrames, step) {
  // Something that is there for under FLASH ms and then gone again has not arrived yet.
  const frames = [...allFrames];
  let flashes = 0;
  for (let i = 0; i < frames.length; i++) {
    if (!frames[i]) continue;
    let end = i;
    while (end < frames.length && frames[end]) end++;
    if (end < frames.length && (end - i) * step < FLASH) {
      frames.fill(null, i, end);
      flashes++;
    }
    i = end;
  }
  const first = frames.findIndex(Boolean);
  if (first === -1) return { shows: null, flashes };
  const changes = [];
  for (let i = first + 1; i < frames.length; i++) {
    if (frames[i] && frames[i - 1] && differs(frames[i], frames[i - 1])) changes.push(i);
  }
  // Group changes into moves: a pause of SETTLE or more starts a new one.
  const moves = [];
  for (const i of changes) {
    const last = moves.at(-1);
    if (last && (i - last.to) * step < SETTLE) last.to = i;
    else moves.push({ from: i, to: i });
  }
  // A jump is one frame that covers nearly all of a change of place.
  let jumps = 0;
  for (let i = first + 1; i < frames.length; i++) {
    if (!frames[i] || !frames[i - 1]) continue;
    const d = distance(frames[i], frames[i - 1]);
    if (d < PLACE) continue;
    const before = frames[i - 2] ? distance(frames[i - 1], frames[i - 2]) : 0;
    const after = frames[i + 1] ? distance(frames[i + 1], frames[i]) : 0;
    if (before < d * 0.1 && after < d * 0.1) jumps++;
  }
  const entrance = moves[0] && (moves[0].from - first) * step < SETTLE ? moves[0] : null;
  const lastMove = moves.at(-1);
  const travels = moves.filter((m) => distance(frames[m.to], frames[m.from - 1]) >= PLACE).length;
  return {
    shows: first * step,
    moves: entrance ? (entrance.to - first) * step : 0,
    travels,
    jumps,
    flashes,
    loops: Boolean(
      lastMove && lastMove.to >= frames.length - 2 && (lastMove.to - lastMove.from) * step >= 1000,
    ),
  };
}

/**
 * One result for a list of things that change places, such as the rows of a ranking.
 * The data differs between design and app, so only how they travel is kept, not when.
 */
export function mergeTracks(tracks) {
  const seen = tracks.filter((track) => track.shows != null);
  if (seen.length === 0) return { shows: null };
  const sum = (key) => seen.reduce((total, track) => total + track[key], 0);
  return {
    list: true,
    shows: Math.min(...seen.map((track) => track.shows)),
    travels: sum("travels"),
    jumps: sum("jumps"),
  };
}

const ms = (n) => `${Math.round(n)} ms`;
const near = (a, b, min, part) => Math.abs(a - b) <= Math.max(min, Math.max(a, b) * part);

/**
 * Compares the app with the design. Returns plain sentences, one per problem.
 * Times count from the first thing that shows, so a slower or faster answer does not matter.
 */
export function compareMotion(design, app) {
  const problems = [];
  const names = Object.keys(design);
  const shown = names.filter((n) => design[n].shows != null);
  for (const n of shown) if (app[n]?.shows == null) problems.push(`"${n}" never shows.`);
  for (const n of names) {
    if (design[n].shows == null && app[n]?.shows != null) {
      problems.push(`"${n}" shows, but the design never shows it here.`);
    }
  }
  const both = shown
    .filter((n) => app[n]?.shows != null)
    .sort((a, b) => design[a].shows - design[b].shows);
  if (both.length === 0) return problems;

  let isInOrder = true;
  both.forEach((a, i) => {
    const early = both
      .slice(i + 1)
      .filter((b) => design[b].shows - design[a].shows >= 100 && app[a].shows > app[b].shows);
    if (early.length === 0) return;
    isInOrder = false;
    problems.push(`"${a}" must show before ${early.map((b) => `"${b}"`).join(", ")}, not after.`);
  });
  const start = both[0];
  for (const n of both) {
    const d = design[n];
    const a = app[n];
    const wanted = d.shows - design[start].shows;
    const got = a.shows - app[start].shows;
    if (isInOrder && !near(wanted, got, 250, 0.2)) {
      problems.push(`"${n}" shows ${ms(got)} after "${start}". The design: ${ms(wanted)}.`);
    }
    if ((a.flashes ?? 0) > (d.flashes ?? 0)) {
      problems.push(`"${n}" flashes up too early, then disappears again.`);
    }
    if (a.jumps > d.jumps) {
      problems.push(`"${n}" jumps ${a.jumps} times instead of gliding. The design: ${d.jumps}.`);
    }
    if (d.list) {
      if (d.travels > 0 && a.travels === 0) problems.push(`"${n}" never change places.`);
      continue;
    }
    if (d.loops !== a.loops) {
      problems.push(
        d.loops
          ? `"${n}" stops moving. In the design it never stops.`
          : `"${n}" never stops moving. In the design it does.`,
      );
    } else if (!d.loops && d.moves > 100 && a.moves === 0) {
      problems.push(`"${n}" appears at once. The design moves it in over ${ms(d.moves)}.`);
    } else if (!d.loops && !near(d.moves, a.moves, 200, 0.35)) {
      problems.push(`"${n}" moves in over ${ms(a.moves)}. The design: ${ms(d.moves)}.`);
    }
  }
  return problems;
}

/** Ledger rows of README.md by update id, with their status mark. */
export function readLedger(markdown) {
  const rows = new Map();
  for (const line of (markdown || "").split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (/^\d{4}-\d{2}-\d{2}-\d{2}$/.test(cells[1] || "")) rows.set(cells[1], cells[4] || "");
  }
  return rows;
}

const isBuilt = (status) => /[✅◐]/u.test(status || "");

/**
 * Which updates a pull request must prove: those with a motion.json that it marks as built,
 * whose app-side file it changes, or whose recording it changes after they were built.
 */
export function updatesToCheck({ changedFiles, before, after, recorded }) {
  const old = readLedger(before);
  const now = readLedger(after);
  return recorded.filter((folder) => {
    const id = folder.slice(0, 13);
    if (!isBuilt(now.get(id))) return false;
    if (old.get(id) !== now.get(id)) return true;
    return changedFiles.some(
      (file) => file.endsWith(`motion/${folder}.json`) || file.endsWith(`${folder}/motion.json`),
    );
  });
}
