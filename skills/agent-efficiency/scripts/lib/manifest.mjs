export const SKILL_IDS = [
  "agent-efficiency",
  "cloud-agent-env",
  "verify",
  "seed-login",
  "shot",
  "db-safety",
  "secrets-exec",
];

export const PACKAGE_SCRIPTS = {
  verify: "node .cursor/skills/verify/scripts/verify.mjs",
  "verify:changed": "node .cursor/skills/verify/scripts/verify.mjs --changed",
  shot: "node .cursor/skills/shot/scripts/shot.mjs",
  "seed:local": "node .cursor/skills/seed-login/scripts/seed.mjs",
  login: "node .cursor/skills/seed-login/scripts/login.mjs",
  "db:readonly": "node .cursor/skills/db-safety/scripts/readonly.mjs",
  "secrets:exec": "bash .cursor/skills/secrets-exec/scripts/secrets-exec.sh",
};

export const COPY_PLAN = [
  {
    skill: "agent-efficiency",
    files: [
      "scripts/lib/root.mjs",
      "scripts/lib/config.mjs",
      "scripts/lib/db-url.mjs",
      "scripts/lib/sql-readonly.mjs",
      "scripts/lib/github.mjs",
      "scripts/lib/package-json.mjs",
      "scripts/lib/print-config.mjs",
    ],
  },
  {
    skill: "verify",
    files: ["scripts/verify.mjs", "scripts/check-pr-body.mjs"],
    skillMd: "references/target-SKILL.md",
  },
  {
    skill: "seed-login",
    files: ["scripts/seed.mjs", "scripts/login.mjs", "scripts/users.mjs", "scripts/fixtures.mjs"],
    skillMd: "references/target-SKILL.md",
  },
  {
    skill: "shot",
    files: ["scripts/shot.mjs"],
    skillMd: "references/target-SKILL.md",
  },
  {
    skill: "db-safety",
    files: ["scripts/readonly.mjs"],
    skillMd: "references/target-SKILL.md",
  },
  {
    skill: "secrets-exec",
    files: ["scripts/secrets-exec.sh"],
    skillMd: "references/target-SKILL.md",
  },
];
