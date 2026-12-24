import { LEVEL_TO_NUMBER, LEVEL_TO_OTLP_SEVERITY } from "./levels.js";
import type { LogLevel } from "./logger.types.js";
import { sanitizeLoggerContext } from "./reservedContext.js";

export interface GrafanaTransportOptions {
  otlpUrl: string;
  instanceId: string;
  token: string;
  service: string;
  env: string;
  product?: string | undefined;
  minLevel?: LogLevel | undefined;
  batchSize?: number | undefined;
  flushIntervalMs?: number | undefined;
}

const DEFAULT_MIN_LEVEL: LogLevel = "info";
const DEFAULT_BATCH_SIZE = 100;
const DEFAULT_FLUSH_INTERVAL_MS = 1000;
const DEFAULT_PRODUCT = "<product>";

type OtlpAnyValue =
  | { stringValue: string }
  | { intValue: string }
  | { doubleValue: number }
  | { boolValue: boolean };

type OtlpKeyValue = { key: string; value: OtlpAnyValue };

type PendingLog = {
  timeUnixNano: string;
  severityNumber: number;
  severityText: string;
  body: { stringValue: string };
  attributes: OtlpKeyValue[];
};

export function normalizeGrafanaOtlpUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("GRAFANA_OTLP_URL is required when Grafana logs are enabled");
  }
  return trimmed.replace(/\/v1\/logs$/i, "");
}

function toOtlpValue(value: unknown): OtlpAnyValue {
  if (typeof value === "boolean") return { boolValue: value };
  if (typeof value === "bigint") return { intValue: value.toString() };
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (value == null) return { stringValue: "" };
  try {
    return { stringValue: JSON.stringify(value) };
  } catch {
    return { stringValue: String(value) };
  }
}

export class GrafanaLogTransport {
  private readonly url: string;
  private readonly authorization: string;
  private readonly service: string;
  private readonly env: string;
  private readonly product: string;
  private readonly minLevelValue: number;
  private readonly batchSize: number;
  private readonly flushIntervalMs: number;
  private batch: PendingLog[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: GrafanaTransportOptions) {
    this.url = `${normalizeGrafanaOtlpUrl(options.otlpUrl)}/v1/logs`;
    this.authorization = `Basic ${Buffer.from(`${options.instanceId}:${options.token}`).toString("base64")}`;
    this.service = options.service;
    this.env = options.env;
    this.product = options.product ?? DEFAULT_PRODUCT;
    this.minLevelValue = LEVEL_TO_NUMBER[options.minLevel ?? DEFAULT_MIN_LEVEL];
    this.batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
    this.flushIntervalMs = options.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS;
  }

  send(level: LogLevel, message: string, context: Record<string, unknown>): void {
    if (LEVEL_TO_NUMBER[level] < this.minLevelValue) return;
    const severity = LEVEL_TO_OTLP_SEVERITY[level];
    this.batch.push({
      timeUnixNano: `${BigInt(Date.now()) * 1_000_000n}`,
      severityNumber: severity.number,
      severityText: severity.text,
      body: { stringValue: message },
      attributes: [
        { key: "level", value: { stringValue: level } },
        ...Object.entries(sanitizeLoggerContext(context)).map(([key, value]) => ({
          key,
          value: toOtlpValue(value),
        })),
      ],
    });
    if (this.batch.length >= this.batchSize) {
      void this.flush();
      return;
    }
    this.scheduleFlush();
  }

  async flush(): Promise<void> {
    this.clearTimer();
    if (this.batch.length === 0) return;
    const logsToSend = this.batch;
    this.batch = [];
    const body = {
      resourceLogs: [
        {
          resource: {
            attributes: [
              { key: "service.name", value: { stringValue: this.service } },
              { key: "deployment.environment", value: { stringValue: this.env } },
              { key: "product", value: { stringValue: this.product } },
            ],
          },
          scopeLogs: [
            {
              scope: { name: "@<scope>/logger" },
              logRecords: logsToSend,
            },
          ],
        },
      ],
    };
    try {
      const response = await fetch(this.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: this.authorization,
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        console.error(
          `[GrafanaLogTransport] Failed to send logs: ${response.status} ${response.statusText}`,
        );
      }
    } catch (error) {
      console.error("[GrafanaLogTransport] Error sending logs:", error);
    }
  }

  async close(): Promise<void> {
    await this.flush();
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      void this.flush();
    }, this.flushIntervalMs);
    this.flushTimer.unref?.();
  }

  private clearTimer(): void {
    if (!this.flushTimer) return;
    clearTimeout(this.flushTimer);
    this.flushTimer = undefined;
  }
}

const transports = new Map<string, GrafanaLogTransport>();

export function getOrCreateGrafanaTransport(options: GrafanaTransportOptions): GrafanaLogTransport {
  const key = [
    options.otlpUrl,
    options.instanceId,
    options.token,
    options.service,
    options.env,
    options.product ?? DEFAULT_PRODUCT,
    options.minLevel ?? DEFAULT_MIN_LEVEL,
    options.batchSize ?? DEFAULT_BATCH_SIZE,
  ].join("|");
  let transport = transports.get(key);
  if (!transport) {
    transport = new GrafanaLogTransport(options);
    transports.set(key, transport);
  }
  return transport;
}

export async function flushAllGrafanaTransports(): Promise<void> {
  await Promise.all([...transports.values()].map((t) => t.close()));
}
