import assert from "node:assert/strict";
import test from "node:test";
import { checkPrBody, schemaFilesChanged } from "./check-pr-body.mjs";

test("schema path globs match migrations and exact files", () => {
  const paths = ["apps/server/db/schema.ts", "apps/server/migrations/**"];
  assert.equal(schemaFilesChanged(["apps/web/App.tsx"], paths), false);
  assert.equal(schemaFilesChanged(["apps/server/db/schema.ts"], paths), true);
  assert.equal(schemaFilesChanged(["apps/server/migrations/0001_init.sql"], paths), true);
});

test("PR body gate requires Database changes only when schema changed", () => {
  const skip = checkPrBody("# Hello", { schemaChanged: false, requireDataMap: true });
  assert.equal(skip.ok, true);
  assert.equal(skip.required, false);

  const missing = checkPrBody("# Hello", { schemaChanged: true, requireDataMap: false });
  assert.equal(missing.ok, false);

  const ok = checkPrBody("## Summary\n\n## Database changes\n- tables: users\n", {
    schemaChanged: true,
    requireDataMap: false,
  });
  assert.equal(ok.ok, true);

  const dataMapOptional = checkPrBody("## Database changes\n- Migration: `001.sql`\n", {
    schemaChanged: true,
    requireDataMap: true,
  });
  assert.equal(dataMapOptional.ok, true);

  const dataMapOk = checkPrBody("## Database changes\n- data-map: updated billing\n", {
    schemaChanged: true,
    requireDataMap: true,
  });
  assert.equal(dataMapOk.ok, true);

  const dataMapBad = checkPrBody("## Database changes\n- data-map: not required (index-only)\n", {
    schemaChanged: true,
    requireDataMap: true,
  });
  assert.equal(dataMapBad.ok, false);
});
