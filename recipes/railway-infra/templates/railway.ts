/**
 * Copy to `.railway/railway.ts` in the app repo.
 *
 * Infisical is the only store for app secrets. The five bootstrap names below
 * are entered in the Railway dashboard. preserve() keeps those dashboard
 * values on `railway config apply`. Do not put DATABASE_URL, REDIS_URL, JWT
 * or session secrets, S3 keys, or third-party API keys in this file or on
 * the service.
 *
 * A git push deploys the GitHub source. It does not apply this file.
 *   railway config plan
 *   # owner reviews the plan
 *   railway config apply
 *
 * Resource safety: if this project already has a Railway Redis or a volume,
 * declare it here. Omitting it makes the next apply delete it. Do not add
 * postgres(). App databases are external (Neon, Supabase, Cloud SQL). The
 * connection string lives in that app's Infisical project.
 *
 * Custom domains: `railway domain` first, then list the hostname here with
 * port 0 so Railway follows PORT. Declaring a domain that does not exist yet
 * does not register it.
 */
import { defineRailway, github, group, preserve, project, service } from "railway/iac";

const REPO = "<owner>/<repo>";

const INFISICAL_BOOTSTRAP = [
  "INFISICAL_SITE_URL",
  "INFISICAL_CLIENT_ID",
  "INFISICAL_CLIENT_SECRET",
  "INFISICAL_PROJECT_ID",
  "INFISICAL_ENVIRONMENT",
] as const;

function infisicalBootstrap(): Record<(typeof INFISICAL_BOOTSTRAP)[number], ReturnType<typeof preserve>> {
  return {
    INFISICAL_SITE_URL: preserve(),
    INFISICAL_CLIENT_ID: preserve(),
    INFISICAL_CLIENT_SECRET: preserve(),
    INFISICAL_PROJECT_ID: preserve(),
    INFISICAL_ENVIRONMENT: preserve(),
  };
}

const source = github(REPO, { branch: "main", rootDirectory: "/" });

const restart = {
  restartPolicyType: "ON_FAILURE",
  restartPolicyMaxRetries: 10,
} as const;

const watchPatterns = [
  "/apps/<app>/Dockerfile",
  "/apps/<app>/**",
  "/packages/**",
  "/package.json",
  "/yarn.lock",
  "/.yarnrc.yml",
  "/tsconfig.base.json",
];

const api = service("<api>", {
  source,
  build: {
    builder: "DOCKERFILE",
    dockerfilePath: "apps/<app>/Dockerfile",
    watchPatterns,
  },
  start: "./apps/<app>/start.sh",
  healthcheck: "/health",
  healthcheckTimeout: 300,
  deploy: restart,
  // Attach with `railway domain` before this list exists.
  domains: [{ domain: "<api-domain>", port: 0 }],
  env: {
    ...infisicalBootstrap(),
    PROCESS_ROLE: "api",
    // Railway private DNS can be IPv6-only on older environments.
    REDIS_FAMILY: "0",
    API_PUBLIC_URL: "https://<api-domain>",
    CORS_ALLOWED_ORIGINS: "https://<web-domain>",
  },
});

/**
 * Same image, different start. No public domain.
 * overlapSeconds keeps the previous replica up until this one is healthy.
 * drainingSeconds is how long that replica has after SIGTERM.
 */
const worker = service("<worker>", {
  source,
  build: {
    builder: "DOCKERFILE",
    dockerfilePath: "apps/<app>/Dockerfile",
    watchPatterns,
  },
  start: "./apps/<app>/start.sh",
  healthcheck: "/health",
  healthcheckTimeout: 300,
  deploy: {
    ...restart,
    overlapSeconds: 20,
    drainingSeconds: 60,
  },
  env: {
    ...infisicalBootstrap(),
    PROCESS_ROLE: "worker",
    REDIS_FAMILY: "0",
    API_PUBLIC_URL: "https://<api-domain>",
    // Private DNS. A public API URL loops back through the edge.
    API_UPSTREAM: "http://<api>.railway.internal:<port>",
  },
});

export default defineRailway(() => {
  return project("<project>", {
    resources: [group("<group>", [api, worker])],
  });
});
