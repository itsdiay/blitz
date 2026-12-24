import {
  type GrafanaTransportOptions,
  type LogLevel,
  Logger,
  type LoggerContext,
  type LoggerContextProvider,
  type LoggerType,
  extractErrorDetails,
} from "@<scope>/logger";
import { currentLogContext } from "./log-context.js";

const LOG_LEVELS: readonly LogLevel[] = [
  "debug",
  "ok",
  "info",
  "warn",
  "error",
  "highlight",
  "critical",
];

export const API_SERVICE_NAME = "<product>-api";
export const WORKER_SERVICE_NAME = "<product>-worker";
export const PRODUCT_NAME = "<product>";

function envValue(name: string, env: NodeJS.ProcessEnv = process.env): string {
  return String(env[name] || "").trim();
}

export function parseLogLevel(value: string): LogLevel | undefined {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "fatal") return "critical";
  return LOG_LEVELS.includes(normalized as LogLevel) ? (normalized as LogLevel) : undefined;
}

export function deploymentEnvironment(env: NodeJS.ProcessEnv = process.env): string {
  return envValue("INFISICAL_ENVIRONMENT", env) || envValue("NODE_ENV", env) || "dev";
}

export function grafanaOptionsFromEnv(
  service: string,
  env: NodeJS.ProcessEnv = process.env,
): GrafanaTransportOptions | undefined {
  const token = envValue("GRAFANA_OTLP_TOKEN", env);
  const otlpUrl = envValue("GRAFANA_OTLP_URL", env);
  const instanceId = envValue("GRAFANA_OTLP_INSTANCE_ID", env);
  if (token && !otlpUrl) {
    throw new Error("GRAFANA_OTLP_URL is required when GRAFANA_OTLP_TOKEN is set");
  }
  if (token && !instanceId) {
    throw new Error("GRAFANA_OTLP_INSTANCE_ID is required when GRAFANA_OTLP_TOKEN is set");
  }
  if (!token) return undefined;

  const minLevel =
    parseLogLevel(envValue("GRAFANA_LOG_MIN_LEVEL", env)) ??
    parseLogLevel(envValue("LOG_LEVEL", env));

  return {
    otlpUrl,
    instanceId,
    token,
    service,
    env: deploymentEnvironment(env),
    product: PRODUCT_NAME,
    ...(minLevel ? { minLevel } : {}),
  };
}

export function errorMeta(
  error: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  const includeStacks = env.NODE_ENV !== "production" || env.LOG_STACKS === "true";
  const details = extractErrorDetails(error);
  return {
    errorName: details.name ?? (error instanceof Error ? error.name : "NonError"),
    errorMessage: details.message,
    ...(details.code !== undefined ? { code: details.code } : {}),
    ...(details.causeMessage !== undefined ? { causeMessage: details.causeMessage } : {}),
    ...(details.causeCode !== undefined ? { causeCode: details.causeCode } : {}),
    ...(details.causeConstraint !== undefined ? { causeConstraint: details.causeConstraint } : {}),
    ...(includeStacks && details.stack ? { stack: details.stack } : {}),
  };
}

export type CreateServerLoggerOptions = {
  service?: string;
  namespace?: string;
  grafana?: GrafanaTransportOptions | false;
  level?: LogLevel;
  context?: LoggerContext;
  contextProvider?: LoggerContextProvider | false;
};

export function createServerLogger(options: CreateServerLoggerOptions = {}): LoggerType {
  const service = options.service ?? API_SERVICE_NAME;
  const grafana =
    options.grafana === false ? undefined : (options.grafana ?? grafanaOptionsFromEnv(service));
  const level =
    options.level ??
    parseLogLevel(envValue("LOG_LEVEL")) ??
    parseLogLevel(envValue("GRAFANA_LOG_MIN_LEVEL")) ??
    "info";
  const contextProvider =
    options.contextProvider === false ? undefined : (options.contextProvider ?? currentLogContext);

  return new Logger({
    service,
    namespace: options.namespace,
    level,
    context: options.context,
    ...(contextProvider ? { contextProvider } : {}),
    ...(grafana ? { grafana } : {}),
  });
}

export const logger = createServerLogger({ service: API_SERVICE_NAME, namespace: "Api" });
export const workerLogger = createServerLogger({ service: WORKER_SERVICE_NAME, namespace: "Worker" });
