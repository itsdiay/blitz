export interface ExtractedErrorDetails {
  message: string;
  stack?: string | undefined;
  name?: string | undefined;
  code?: string | number | undefined;
  details?: Record<string, unknown> | undefined;
  causeMessage?: string | undefined;
  causeCode?: string | number | undefined;
  causeConstraint?: string | undefined;
}

function readCauseFields(
  cause: unknown,
): Pick<ExtractedErrorDetails, "causeMessage" | "causeCode" | "causeConstraint"> {
  if (!cause || typeof cause !== "object") return {};
  const obj = cause as Record<string, unknown>;
  const causeMessage = typeof obj.message === "string" ? obj.message : undefined;
  const causeCode =
    typeof obj.code === "string" || typeof obj.code === "number" ? obj.code : undefined;
  const causeConstraint = typeof obj.constraint === "string" ? obj.constraint : undefined;
  return {
    ...(causeMessage !== undefined ? { causeMessage } : {}),
    ...(causeCode !== undefined ? { causeCode } : {}),
    ...(causeConstraint !== undefined ? { causeConstraint } : {}),
  };
}

export function extractErrorDetails(error: unknown): ExtractedErrorDetails {
  if (typeof error === "string") {
    return { message: error };
  }
  if (error instanceof Error) {
    const extras = error as Error & {
      code?: string | number;
      details?: Record<string, unknown>;
      cause?: unknown;
    };
    return {
      message: error.message,
      stack: error.stack,
      name: error.name,
      code: extras.code,
      details: extras.details,
      ...readCauseFields(extras.cause),
    };
  }
  if (error && typeof error === "object") {
    const obj = error as Record<string, unknown>;
    return {
      message: typeof obj.message === "string" ? obj.message : JSON.stringify(error),
      name: typeof obj.name === "string" ? obj.name : undefined,
      code: typeof obj.code === "string" || typeof obj.code === "number" ? obj.code : undefined,
      ...readCauseFields(obj.cause),
    };
  }
  return { message: String(error) };
}
