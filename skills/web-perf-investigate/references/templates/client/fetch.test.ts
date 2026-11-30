import { describe, expect, it } from "vitest";
import { parseServerTiming } from "./fetch";

describe("parseServerTiming", () => {
  it("reads total and named marks", () => {
    const rows = parseServerTiming('total;dur=412.2, db;dur=301.4;desc="loadPage"');
    expect(rows).toEqual([
      { name: "total", durationMs: 412.2, description: undefined },
      { name: "db", durationMs: 301.4, description: "loadPage" },
    ]);
  });

  it("returns an empty list for a missing header", () => {
    expect(parseServerTiming(null)).toEqual([]);
  });
});
