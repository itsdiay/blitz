import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assertReadOnlySql } from "./lib/sql-readonly.mjs";
import { installAgentEfficiency } from "./install.mjs";
import { markdownFor, parseArgs as parseShotArgs, slug } from "../../shot/scripts/shot.mjs";
import { buildUserInsertSql } from "../../seed-login/scripts/seed.mjs";
import { planLogin } from "../../seed-login/scripts/login.mjs";
import { loadConfig } from "./lib/config.mjs";
import { usersFromConfig } from "../../seed-login/scripts/users.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.resolve(here, "../references/fixtures/sample-app");

function copyFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-efficiency-"));
  fs.cpSync(fixture, dir, { recursive: true });
  spawnSync("git", ["init"], { cwd: dir, encoding: "utf8" });
  spawnSync("git", ["config", "user.email", "dev@local.test"], { cwd: dir });
  spawnSync("git", ["config", "user.name", "Dev"], { cwd: dir });
  spawnSync("git", ["add", "."], { cwd: dir });
  spawnSync("git", ["commit", "-m", "init"], { cwd: dir });
  spawnSync("git", ["remote", "add", "origin", "https://github.com/example/sample-app.git"], { cwd: dir });
  spawnSync("git", ["branch", "-M", "main"], { cwd: dir });
  return dir;
}

function node(root, script, args = [], extraEnv = {}) {
  return spawnSync("node", [script, ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, AGENT_EFFICIENCY_ROOT: root, ...extraEnv },
  });
}

test("install detects the sample app and writes aliases plus guards", async () => {
  const root = copyFixture();
  const { installCloudAgentEnv } = await import("../../cloud-agent-env/scripts/install.mjs");
  const result = installAgentEfficiency({
    root,
    yes: true,
    skills: ["verify", "seed-login", "shot", "db-safety", "secrets-exec", "cloud-agent-env"],
    config: {
      database: { productionHosts: ["db.example-prod.example.com"] },
      secrets: { kind: "dotenv", appDir: ".", envPrefix: "SAMPLE_APP" },
    },
  });
  result.report.cloudAgent = installCloudAgentEnv({ root, force: true, config: result.config });

  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(pkg.scripts.verify, "node .agents/skills/verify/scripts/verify.mjs");
  assert.equal(pkg.scripts.shot, "node .agents/skills/shot/scripts/shot.mjs");
  assert.equal(pkg.scripts["seed:local"], "node .agents/skills/seed-login/scripts/seed.mjs");
  assert.equal(pkg.scripts.login, "node .agents/skills/seed-login/scripts/login.mjs");
  assert.equal(pkg.scripts["db:readonly"], "node .agents/skills/db-safety/scripts/readonly.mjs");
  assert.equal(pkg.scripts["secrets:exec"], "bash .agents/skills/secrets-exec/scripts/secrets-exec.sh");

  assert.equal(fs.existsSync(path.join(root, ".agents/agent-efficiency.json")), true);
  assert.equal(fs.existsSync(path.join(root, ".cursor/environment.json")), true);
  assert.equal(fs.existsSync(path.join(root, "scripts/cloud-agent-install.sh")), true);
  assert.equal(fs.existsSync(path.join(root, ".agents/rules/cloud-agent.md")), true);
  assert.equal(fs.readlinkSync(path.join(root, ".cursor/rules/cloud-agent.mdc")), "../../.agents/rules/cloud-agent.md");
  const agents = fs.readFileSync(path.join(root, "AGENTS.md"), "utf8");
  assert.match(agents, /Cloud agent contract/);
  assert.doesNotMatch(agents, /reha|clinician|patient/i);

  const env = JSON.parse(fs.readFileSync(path.join(root, ".cursor/environment.json"), "utf8"));
  assert.match(env.install, /bash scripts\/cloud-agent-install\.sh/);
  assert.match(env.start, /bash scripts\/cloud-agent-start\.sh/);

  const verify = node(root, path.join(root, ".agents/skills/verify/scripts/verify.mjs"));
  assert.equal(verify.status, 0, verify.stderr || verify.stdout);
  assert.match(verify.stdout, /verify: ok/);

  const insert = node(
    root,
    path.join(root, ".agents/skills/db-safety/scripts/readonly.mjs"),
    ["--sql", "insert into users(id) values ('x')"],
    { AGENT_EFFICIENCY_READONLY_INJECTED: "1" },
  );
  assert.notEqual(insert.status, 0);
  assert.match(insert.stderr, /writes are not allowed/);

  const seed = node(root, path.join(root, ".agents/skills/seed-login/scripts/seed.mjs"), ["--dry-run"]);
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);
  assert.match(seed.stdout, /admin/);

  const login = node(root, path.join(root, ".agents/skills/seed-login/scripts/login.mjs"), ["--as", "admin", "--dry-run"]);
  assert.equal(login.status, 0, login.stderr || login.stdout);
  assert.match(login.stdout, /admin@local.test/);

  const refuse = node(
    root,
    path.join(root, ".agents/skills/seed-login/scripts/seed.mjs"),
    ["--dry-run"],
    { DATABASE_URL: "postgresql://user:secret@db.example-prod.example.com:5432/app" },
  );
  assert.notEqual(refuse.status, 0);
  assert.match(refuse.stderr, /not localhost/);

  fs.writeFileSync(path.join(root, ".env.local"), "SAMPLE_FLAG=1\n");
  const exec = spawnSync(
    "bash",
    [path.join(root, ".agents/skills/secrets-exec/scripts/secrets-exec.sh"), ".", "--", "node", "-e", "process.stdout.write(process.env.SAMPLE_FLAG || '')"],
    { cwd: root, encoding: "utf8", env: { ...process.env, AGENT_EFFICIENCY_ROOT: root } },
  );
  assert.equal(exec.status, 0, exec.stderr);
  assert.equal(exec.stdout.trim(), "1");
});

test("sql readonly helper allows select and refuses writes", () => {
  assert.equal(assertReadOnlySql("select 1").length, 1);
  assert.throws(() => assertReadOnlySql("insert into users(id) values ('x')"), /writes are not allowed/);
  assert.throws(() => assertReadOnlySql("select 1; delete from users"), /writes are not allowed/);
});

test("shot markdown puts a visible label above the image and host links under it", () => {
  const args = parseShotArgs(["--pr", "12", "--name", "settings", "--url", "/settings", "--caption", "Settings save: green toast"]);
  assert.equal(args.pr, "12");
  assert.equal(slug("Settings Save"), "settings-save");
  const caption = "Settings save: green toast. Check localhost and the route.";
  const md = markdownFor({
    github: { owner: "example", repo: "sample-app" },
    pr: "12",
    fileName: "settings",
    caption,
    bc: "bc-test",
  });
  const lines = md.split("\n");
  assert.equal(lines[0], caption);
  assert.equal(lines[1], "");
  assert.match(lines[2], /^!\[/);
  assert.match(lines[3], /\[Cursor\].*\[GitHub\]/);
  assert.match(md, /blob\/pr-screenshots\/pr-12\/settings\.png\?raw=true/);
  assert.equal(lines.length, 4);
});

test("seed SQL upserts configured roles", () => {
  const config = {
    roles: [
      { key: "admin", email: "admin@local.test", role: "admin", firstName: "Ada", lastName: "Admin" },
      { key: "member", email: "member@local.test", role: "member", firstName: "Morgan", lastName: "Member" },
    ],
    seed: { usersTable: "users", emailColumn: "email", roleColumn: "role", firstNameColumn: "first_name", lastNameColumn: "last_name" },
    login: { kind: "http-password", passwordPath: "/api/auth/login", authDir: "/tmp/app-auth" },
    apiOrigin: "http://localhost:3000",
    webOrigin: "http://localhost:5173",
  };
  const sql = buildUserInsertSql(usersFromConfig(config), config.seed);
  assert.match(sql, /admin@local\.test/);
  assert.match(sql, /ON CONFLICT/);
  const plan = planLogin(config, "member");
  assert.equal(plan.email, "member@local.test");
  assert.equal(plan.requests[0].url, "http://localhost:3000/api/auth/login");
});

test("loadConfig requires the json file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "no-config-"));
  assert.throws(() => loadConfig(dir), /agent-efficiency\.json/);
});
