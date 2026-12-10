import assert from "node:assert/strict";
import test from "node:test";
import {
  assertLocalDatabaseUrl,
  assertMigrationAllowed,
  isLocalDatabaseUrl,
  isProductionDatabaseUrl,
} from "./db-url.mjs";

const LOCAL = "postgresql://ubuntu@127.0.0.1:5432/app_dev";
const PROD = "postgresql://user:secret@db.example-prod.example.com:5432/app";

test("localhost URLs are local and not production", () => {
  assert.equal(isLocalDatabaseUrl(LOCAL), true);
  assert.equal(isLocalDatabaseUrl("postgresql://ubuntu@localhost:5432/app_dev"), true);
  assert.equal(isProductionDatabaseUrl(LOCAL, ["example-prod"]), false);
  assert.equal(assertLocalDatabaseUrl(LOCAL), LOCAL);
});

test("remote hosts are refused for seed even without an explicit productionHosts list", () => {
  assert.equal(isLocalDatabaseUrl(PROD), false);
  assert.equal(isProductionDatabaseUrl(PROD, []), true);
  assert.throws(() => assertLocalDatabaseUrl(PROD), /not localhost/);
});

test("named production hosts match substrings; any remote host is still treated as hosted", () => {
  assert.equal(isProductionDatabaseUrl(PROD, ["example-prod.example.com"]), true);
  assert.equal(isProductionDatabaseUrl(PROD, [".rds.amazonaws.com"]), true);
});

test("migrate allows localhost and RENDER, refuses remote otherwise", () => {
  assert.equal(assertMigrationAllowed(LOCAL), LOCAL);
  const prev = process.env.RENDER;
  delete process.env.RENDER;
  try {
    assert.throws(() => assertMigrationAllowed(PROD, { hostedMigrateAllowEnv: ["RENDER"] }), /not localhost/);
    process.env.RENDER = "true";
    assert.equal(assertMigrationAllowed(PROD, { hostedMigrateAllowEnv: ["RENDER"] }), PROD);
  } finally {
    if (prev === undefined) delete process.env.RENDER;
    else process.env.RENDER = prev;
  }
});
