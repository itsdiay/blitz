/**
 * Copy to `.railway/railway.ts` in a TypeScript app repo.
 * Fill every placeholder. Delete `domains` until you have a hostname.
 * Then: railway config plan
 * Apply only after the owner approves that plan.
 *
 * Do not commit Railway UUIDs, generated domains, or secret values.
 * Unknown secrets that must stay on Railway use preserve() from "railway/iac".
 */
import { defineRailway, github, postgres, project, redis, service } from "railway/iac";

const db = postgres("postgres");
const cache = redis("redis");

const web = service("web", {
  source: github("<owner>/<repo>", { branch: "main" }),
  build: "yarn workspace @<scope>/<app> build",
  start: "yarn workspace @<scope>/<app> start",
  env: {
    DATABASE_URL: db.env.DATABASE_URL,
    REDIS_URL: cache.env.REDIS_URL,
  },
  domains: ["<web-domain>"],
});

const worker = service("worker", {
  source: github("<owner>/<repo>", { branch: "main" }),
  build: "yarn workspace @<scope>/<worker> build",
  start: "yarn workspace @<scope>/<worker> start",
  env: {
    DATABASE_URL: db.env.DATABASE_URL,
    REDIS_URL: cache.env.REDIS_URL,
    WEB_HOST: web.env.RAILWAY_PRIVATE_DOMAIN,
  },
});

export default defineRailway(() => {
  return project("<project>", {
    resources: [db, cache, web, worker],
  });
});
