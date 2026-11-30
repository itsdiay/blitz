import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { formatServerTiming, measurePerf, serverTimingMiddleware } from "./serverTiming.js";

test("formatServerTiming writes dur and desc", () => {
  assert.equal(
    formatServerTiming([
      { name: "total", dur: 12.34 },
      { name: "db", dur: 8.1, desc: "loadPage" },
    ]),
    'total;dur=12.3, db;dur=8.1;desc="loadPage"',
  );
});

test("middleware exposes total and named marks on Server-Timing", async () => {
  const app = express();
  app.use(serverTimingMiddleware);
  app.get("/work", async (_req, res) => {
    await measurePerf("db", async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
    }, "query");
    res.json({ ok: true });
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/work`);
    assert.equal(response.status, 200);
    const header = response.headers.get("Server-Timing") || "";
    assert.match(header, /total;dur=\d/);
    assert.match(header, /db;dur=\d/);
    assert.match(header, /desc="query"/);
    assert.equal(response.headers.get("Timing-Allow-Origin"), "*");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
