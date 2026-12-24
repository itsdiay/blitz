import { extractErrorDetails } from "./errorDetails.js";
import {
  type GrafanaLogTransport,
  type GrafanaTransportOptions,
  getOrCreateGrafanaTransport,
} from "./grafana-transport.js";
import { LEVEL_TO_NUMBER } from "./levels.js";
import type {
  LogLevel,
  LoggerContext,
  LoggerContextProvider,
  LoggerEmitHook,
  LoggerOptions,
  LoggerType,
} from "./logger.types.js";
import { scrubContext, scrubText } from "./scrubber.js";

const LEVEL_TO_CONSOLE: Record<LogLevel, "debug" | "info" | "warn" | "error"> = {
  debug: "debug",
  ok: "info",
  info: "info",
  warn: "warn",
  highlight: "info",
  error: "error",
  critical: "error",
};

export interface LoggerConfig extends LoggerOptions {
  service?: string;
  grafana?: GrafanaTransportOptions | undefined;
}

export class Logger implements LoggerType {
  level: LogLevel = "info";
  context: LoggerContext = {};
  private _namespace: string | undefined;
  private service = "<service>";
  private grafanaTransport: GrafanaLogTransport | undefined;
  private grafanaOptions: GrafanaTransportOptions | undefined;
  private contextProvider: LoggerContextProvider | undefined;
  private onLog: LoggerEmitHook | undefined;

  constructor(config: LoggerConfig = {}) {
    if (config.level) this.level = config.level;
    if (config.namespace) this._namespace = config.namespace;
    if (config.context) this.context = { ...config.context };
    if (config.service) this.service = config.service;
    if (config.contextProvider) this.contextProvider = config.contextProvider;
    if (config.onLog) this.onLog = config.onLog;
    if (config.grafana) {
      this.grafanaOptions = config.grafana;
      this.grafanaTransport = getOrCreateGrafanaTransport(config.grafana);
    }
  }

  get namespace(): string | undefined {
    return this._namespace;
  }

  set namespace(value: string | undefined) {
    this._namespace = value;
  }

  config = ({ service }: { service: string }) => {
    this.service = service;
  };
  setContext = (context: LoggerContext) => {
    this.context = { ...context };
  };
  setLevel = (level: LogLevel) => {
    this.level = level;
  };
  appendContext = (context: LoggerContext) => {
    this.context = { ...this.context, ...context };
  };

  spawn = (options?: LoggerOptions): LoggerType =>
    new Logger({
      service: this.service,
      level: options?.level ?? this.level,
      namespace: options?.namespace ?? this._namespace,
      context: { ...this.context, ...options?.context },
      grafana: this.grafanaOptions,
      contextProvider: options?.contextProvider ?? this.contextProvider,
      onLog: options?.onLog ?? this.onLog,
    });

  flush = (): Promise<void> => this.grafanaTransport?.flush() ?? Promise.resolve();

  private emit = (level: LogLevel, message: string, messageContext?: LoggerContext) => {
    if (LEVEL_TO_NUMBER[this.level] > LEVEL_TO_NUMBER[level]) return;
    let ambient: LoggerContext | undefined;
    try {
      ambient = this.contextProvider?.();
    } catch {
      // Never break logging.
    }
    const merged: LoggerContext = {};
    for (const source of [ambient, this.context, messageContext]) {
      if (!source) continue;
      for (const [k, v] of Object.entries(source)) {
        if (v !== undefined) merged[k] = v;
      }
    }
    if (this._namespace && merged.namespace === undefined) merged.namespace = this._namespace;
    const context = scrubContext(merged) as LoggerContext;
    const text = scrubText(message);
    const line = this._namespace ? `[${this._namespace}] ${text}` : text;
    const method = LEVEL_TO_CONSOLE[level];
    if (Object.keys(context).length > 0) console[method](line, context);
    else console[method](line);
    this.grafanaTransport?.send(level, line, context);
    try {
      this.onLog?.(level, line, context);
    } catch {
      // Side channels must never break logging.
    }
  };

  private emitError = (
    level: "error" | "warn" | "critical",
    error: unknown,
    message?: string,
    messageContext?: LoggerContext,
  ) => {
    const details = extractErrorDetails(error);
    this.emit(level, message || details.message, {
      error: details.message,
      stack: details.stack,
      name: details.name,
      code: details.code,
      causeMessage: details.causeMessage,
      causeCode: details.causeCode,
      causeConstraint: details.causeConstraint,
      ...details.details,
      ...messageContext,
    });
  };

  debug = (message: string, context?: LoggerContext) => this.emit("debug", message, context);
  ok = (message: string, context?: LoggerContext) => this.emit("ok", message, context);
  info = (message: string, context?: LoggerContext) => this.emit("info", message, context);
  warn = (message: string, context?: LoggerContext) => this.emit("warn", message, context);
  highlight = (message: string, context?: LoggerContext) =>
    this.emit("highlight", message, context);
  error = (message: string, context?: LoggerContext) => this.emit("error", message, context);
  critical = (message: string, context?: LoggerContext) => this.emit("critical", message, context);
  logError = (error: unknown, message?: string, context?: LoggerContext) =>
    this.emitError("error", error, message, context);
  warnError = (error: unknown, message?: string, context?: LoggerContext) =>
    this.emitError("warn", error, message, context);
  logCritical = (error: unknown, message?: string, context?: LoggerContext) =>
    this.emitError("critical", error, message, context);

  increment = (_stat: string, _value?: number, _tags?: Record<string, string>) => {};
  gauge = (_stat: string, _value: number, _tags?: Record<string, string>) => {};
  histogram = (_stat: string, _value: number, _tags?: Record<string, string>) => {};
  timing = (_stat: string, _duration: number, _tags?: Record<string, string>) => {};
}

export const logger: LoggerType = new Logger();
