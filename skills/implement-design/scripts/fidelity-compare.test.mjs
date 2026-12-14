/**
 * Smoke test for scripts/fidelity-compare.py — side-by-side stitch + colour sample.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, "fidelity-compare.py");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    }
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** Tiny RGB PNG (filter 0 + raw rows). */
function writeRgbPng(path, width, height, pixelAt) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelAt(x, y);
      const i = row + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

function pngSize(buf) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function run(args) {
  return spawnSync("python3", [SCRIPT, ...args], {
    encoding: "utf8",
    cwd: here,
  });
}

function gradient(x, _y, w) {
  const t = w <= 1 ? 0 : x / (w - 1);
  return [
    Math.round(40 + (200 - 40) * t),
    Math.round(80 + (40 - 80) * t),
    Math.round(200 + (20 - 200) * t),
  ];
}

test("fidelity-compare matches identical gradient samples and writes a side-by-side", () => {
  const dir = mkdtempSync(join(tmpdir(), "fidelity-compare-"));
  const design = join(dir, "design.png");
  const build = join(dir, "build.png");
  const out = join(dir, "pair.png");

  writeRgbPng(design, 40, 20, (x, y) => gradient(x, y, 40));
  writeRgbPng(build, 40, 30, (x, y) => {
    if (y < 10) return [30, 30, 30];
    return gradient(x, y - 10, 40);
  });

  const result = run([
    "--design",
    design,
    "--build",
    build,
    "--out",
    out,
    "--app-chrome-top",
    "10",
    "--span",
    "5,4,36",
    "--json",
    "--tolerance",
    "5",
  ]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.status, "matches");
  assert.equal(payload.samples.length, 3);
  for (const sample of payload.samples) {
    assert.equal(sample.status, "matches");
  }
  assert.ok(existsSync(out));
  const stitched = readFileSync(out);
  assert.ok(stitched.length > 100);
  const size = pngSize(stitched);
  assert.equal(size.w, 40 + 8 + 40);
  assert.equal(size.h, 28 + 20);
});

test("fidelity-compare fails when a solid fill differs from a gradient", () => {
  const dir = mkdtempSync(join(tmpdir(), "fidelity-compare-"));
  const design = join(dir, "design.png");
  const build = join(dir, "build.png");

  writeRgbPng(design, 30, 10, (x) => gradient(x, 0, 30));
  writeRgbPng(build, 30, 10, () => [80, 200, 140]);

  const result = run([
    "--design",
    design,
    "--build",
    build,
    "--app-chrome-top",
    "0",
    "--span",
    "5,3,27",
    "--json",
    "--tolerance",
    "12",
  ]);
  assert.equal(result.status, 1, result.stdout);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, false);
  assert.match(payload.status, /^differs:/);
  assert.ok(payload.samples.some((sample) => sample.status.startsWith("differs:")));
});

test("fidelity-compare stitch-only reports not checked", () => {
  const dir = mkdtempSync(join(tmpdir(), "fidelity-compare-"));
  const design = join(dir, "design.png");
  const build = join(dir, "build.png");
  const out = join(dir, "pair.png");
  writeRgbPng(design, 8, 8, () => [10, 20, 30]);
  writeRgbPng(build, 8, 8, () => [40, 50, 60]);

  const result = run(["--design", design, "--build", build, "--out", out, "--json"]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.status, "not checked");
  assert.equal(payload.samples.length, 0);
  assert.ok(existsSync(out));
});
