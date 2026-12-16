#!/usr/bin/env node
/**
 * Install agent-efficiency tooling into a target app repo.
 *
 *   node recipes/grok-cloud-agent-toolkit/agent-efficiency/scripts/install.mjs --root /path/to/app --yes
 *   node recipes/grok-cloud-agent-toolkit/agent-efficiency/scripts/install.mjs --root /path --skills verify,shot --config overlay.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergeConfig, saveConfig } from "./lib/config.mjs";
import { copyFile, renderTemplate, upsertMarkdownSection, writeText } from "./lib/copy.mjs";
import { detectStack } from "./lib/detect.mjs";
import { COPY_PLAN, PACKAGE_SCRIPTS, SKILL_IDS } from "./lib/manifest.mjs";
import { addPackageScripts } from "./lib/package-json.mjs";
import { isDir, isFile, pluginSkillsRoot, readJson } from "./lib/root.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = pluginSkillsRoot(here);

export function parseArgs(argv) {
  const out = {
    root: process.cwd(),
    yes: false,
    force: false,
    skills: SKILL_IDS.filter((id) => id !== "agent-efficiency"),
    configFile: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root") out.root = path.resolve(argv[++i]);
    else if (arg === "--yes") out.yes = true;
    else if (arg === "--force") out.force = true;
    else if (arg === "--skills") {
      out.skills = String(argv[++i] || "")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    } else if (arg === "--config") out.configFile = argv[++i];
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  if (out.skills.includes("all")) {
    out.skills = SKILL_IDS.filter((id) => id !== "agent-efficiency");
  }
  return out;
}

function templateVars(config) {
  const roles = (config.roles || [])
    .map((row) => `| \`${row.key}\` | \`${row.email}\` | \`${row.role}\` |`)
    .join("\n");
  return {
    webOrigin: config.webOrigin,
    apiOrigin: config.apiOrigin,
    packageManager: config.packageManager,
    verifyCommand: config.packageManager === "yarn" ? "yarn verify" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} verify`,
    verifyChangedCommand: config.packageManager === "yarn" ? "yarn verify:changed" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} verify:changed`,
    shotCommand: config.packageManager === "yarn" ? "yarn shot" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} shot`,
    seedCommand: config.packageManager === "yarn" ? "yarn seed:local" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} seed:local`,
    loginCommand: config.packageManager === "yarn" ? "yarn login" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} login`,
    readonlyCommand: config.packageManager === "yarn" ? "yarn db:readonly" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} db:readonly`,
    secretsCommand: config.packageManager === "yarn" ? "yarn secrets:exec" : `${config.packageManager === "npm" ? "npm run" : `${config.packageManager} run`} secrets:exec`,
    rolesTable: roles,
    productionHosts: (config.database.productionHosts || []).join(", ") || "(any non-localhost host)",
    schemaPaths: (config.schemaPaths || []).join(", ") || "(none detected)",
    envPrefix: config.secrets.envPrefix || "APP",
    secretsKind: config.secrets.kind,
    webPort: String(new URL(config.webOrigin).port || 80),
  };
}

function copySkillFiles({ pluginRoot: skillsRoot, targetRoot, skill, files, skillMd, vars, force }) {
  const report = [];
  const fromSkill = path.join(skillsRoot, skill);
  const toSkill = path.join(targetRoot, ".agents/skills", skill);
  for (const rel of files) {
    const from = path.join(fromSkill, rel);
    const to = path.join(toSkill, rel);
    if (!isFile(from)) {
      report.push({ file: to, status: "missing-source" });
      continue;
    }
    report.push({ file: path.relative(targetRoot, to), status: copyFile(from, to, { force: true }) });
  }
  if (skillMd) {
    const from = path.join(fromSkill, skillMd);
    const to = path.join(toSkill, "SKILL.md");
    if (isFile(from)) {
      const rendered = renderTemplate(fs.readFileSync(from, "utf8"), vars);
      report.push({ file: path.relative(targetRoot, to), status: writeText(to, rendered, { force: true }) });
    }
  }
  return report;
}

function agentsContract(config, vars) {
  return [
    `- Local Checks stand-in: \`${vars.verifyCommand}\` (or \`verify:changed\`). If GitHub Actions is unavailable, report that output in the PR instead of polling \`gh pr checks\`.`,
    `- Local Postgres only for writes. Seed, migrate, and schema push refuse non-localhost \`DATABASE_URL\`${config.database.productionHosts?.length ? ` and hosts matching \`${config.database.productionHosts.join(", ")}\`` : ""}. Hosted reads: \`${vars.readonlyCommand}\`.`,
    `- Screenshots: \`${vars.shotCommand} --pr <n> --name <slug> --url /path\`. Real headed browser, address bar showing \`${config.webOrigin}\`. Push PNGs to orphan \`pr-screenshots\` at \`pr-<n>/\`. Embed GitHub \`blob/...?raw=true\` plus a fallback link line. No computerUse, no composited address bars, no product auth-bypass query params.`,
    `- Seeded users: \`${vars.loginCommand} --as admin|member|viewer\`. Never add preview modes to product code for screenshots.`,
    `- \`## Database changes\` in the PR body only when the diff touches schema/migration paths (${vars.schemaPaths}).`,
    `- Bootstrap: \`.cursor/environment.json\` runs \`bash scripts/cloud-agent-install.sh\` then \`bash scripts/cloud-agent-start.sh\` (bash, not \`sh\`). Snapshot notes: \`.agents/cloud-agent.md\`.`,
    `- Secrets: \`${vars.secretsCommand}\` (kind: ${vars.secretsKind}). Do not rebuild a secrets-manager login inline.`,
  ].join("\n");
}

function cloudAgentRule(config, vars) {
  return `---
description: Cloud agent bootstrap, screenshots, local DB, and verify
trigger: always_on
alwaysApply: true
---

# Cloud agents

<!-- generated by blitz /agent-efficiency -->

- Install/start: \`.cursor/environment.json\` → \`bash scripts/cloud-agent-install.sh\` then \`bash scripts/cloud-agent-start.sh\` (bash, not \`sh\`). Snapshot: \`.agents/cloud-agent.md\`.
- Run \`${vars.verifyCommand}\` (or \`verify:changed\`) before opening a PR. If GitHub Actions is billing-blocked, do not poll \`gh pr checks\`.
- Writes (seed, migrate, schema push) are localhost-only. Hosted reads: \`${vars.readonlyCommand}\`.
- PR screenshots: \`${vars.shotCommand}\`. Real headed browser, \`${config.webOrigin}\` in the address bar. No computerUse, no fake chrome, no product auth-bypass query params.
- \`## Database changes\` only when schema or migration files change.
- Seeded local users: \`${vars.loginCommand} --as admin\`.
`;
}

export function installAgentEfficiency(options) {
  const args = { force: false, yes: true, skills: SKILL_IDS.filter((id) => id !== "agent-efficiency"), ...options };
  const root = path.resolve(args.root);
  if (!isDir(root)) throw new Error(`Target root does not exist: ${root}`);
  if (!isFile(path.join(root, "package.json"))) {
    throw new Error("Target is not an app repo (no package.json). This tooling does not install into the Blitz plugin.");
  }

  const detected = detectStack(root);
  let config = detected.config;
  if (args.configFile) {
    const overlay = isFile(args.configFile)
      ? readJson(args.configFile)
      : JSON.parse(fs.readFileSync(args.configFile, "utf8"));
    config = mergeConfig(config, overlay);
  }
  if (args.config) config = mergeConfig(config, args.config);

  saveConfig(root, config);
  const vars = templateVars(config);
  const report = { config: path.join(root, ".agents/agent-efficiency.json"), files: [], scripts: null, found: detected.found };

  const libPlan = COPY_PLAN.find((row) => row.skill === "agent-efficiency");
  report.files.push(
    ...copySkillFiles({
      pluginRoot,
      targetRoot: root,
      skill: "agent-efficiency",
      files: libPlan.files,
      vars,
      force: true,
    }),
  );

  const wanted = new Set(args.skills);
  for (const plan of COPY_PLAN) {
    if (plan.skill === "agent-efficiency") continue;
    if (!wanted.has(plan.skill) && plan.skill !== "cloud-agent-env") continue;
    if (plan.skill === "cloud-agent-env") continue;
    report.files.push(
      ...copySkillFiles({
        pluginRoot,
        targetRoot: root,
        skill: plan.skill,
        files: plan.files,
        skillMd: plan.skillMd,
        vars,
        force: true,
      }),
    );
  }

  if (wanted.has("cloud-agent-env")) {
    const envInstall = path.join(pluginRoot, "cloud-agent-env/scripts/install.mjs");
    if (isFile(envInstall)) {
      report.cloudAgent = "delegated";
    }
  }

  if (isFile(path.join(root, "package.json"))) {
    const scripts = {};
    if (wanted.has("verify")) {
      scripts.verify = PACKAGE_SCRIPTS.verify;
      scripts["verify:changed"] = PACKAGE_SCRIPTS["verify:changed"];
    }
    if (wanted.has("shot")) scripts.shot = PACKAGE_SCRIPTS.shot;
    if (wanted.has("seed-login")) {
      scripts["seed:local"] = PACKAGE_SCRIPTS["seed:local"];
      scripts.login = PACKAGE_SCRIPTS.login;
    }
    if (wanted.has("db-safety")) scripts["db:readonly"] = PACKAGE_SCRIPTS["db:readonly"];
    if (wanted.has("secrets-exec")) scripts["secrets:exec"] = PACKAGE_SCRIPTS["secrets:exec"];
    report.scripts = addPackageScripts(root, scripts);
  }

  report.agents = upsertMarkdownSection(path.join(root, "AGENTS.md"), "Cloud agent contract", agentsContract(config, vars));
  report.rule = writeText(path.join(root, ".agents/rules/cloud-agent.md"), cloudAgentRule(config, vars), { force: args.force });

  const cursorRulesDir = path.join(root, ".cursor/rules");
  fs.mkdirSync(cursorRulesDir, { recursive: true });
  const cursorRuleSymlink = path.join(cursorRulesDir, "cloud-agent.mdc");
  const symlinkTarget = "../../.agents/rules/cloud-agent.md";
  if (fs.existsSync(cursorRuleSymlink) || fs.lstatSync(cursorRuleSymlink, { throwIfNoEntry: false })) {
    fs.unlinkSync(cursorRuleSymlink);
  }
  fs.symlinkSync(symlinkTarget, cursorRuleSymlink);
  report.ruleSymlink = ".cursor/rules/cloud-agent.mdc";

  return { config, detected, report };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node install.mjs --root <app> [--yes] [--force] [--skills verify,shot,...] [--config overlay.json]");
    process.exit(0);
  }
  if (!args.yes) {
    console.log("install: detected stack, writing config with defaults (--yes). Pass --config to override.");
  }
  const result = installAgentEfficiency(args);
  if (args.skills.includes("cloud-agent-env")) {
    const { installCloudAgentEnv } = await import(
      new URL("../../cloud-agent-env/scripts/install.mjs", import.meta.url)
    );
    result.report.cloudAgent = installCloudAgentEnv({
      root: args.root,
      force: args.force,
      config: result.config,
    });
  }
  console.log(JSON.stringify({ ok: true, found: result.detected.found, report: result.report }, null, 2));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`install: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
