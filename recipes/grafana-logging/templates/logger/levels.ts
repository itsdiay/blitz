import type { LogLevel } from "./logger.types.js";

export const LEVEL_TO_NUMBER: Record<LogLevel, number> = {
  debug: 20,
  ok: 25,
  info: 30,
  warn: 40,
  highlight: 45,
  error: 50,
  critical: 55,
};

export const LEVEL_TO_OTLP_SEVERITY: Record<LogLevel, { number: number; text: string }> = {
  debug: { number: 5, text: "DEBUG" },
  ok: { number: 9, text: "INFO" },
  info: { number: 9, text: "INFO" },
  warn: { number: 13, text: "WARN" },
  highlight: { number: 13, text: "WARN" },
  error: { number: 17, text: "ERROR" },
  critical: { number: 21, text: "FATAL" },
};
