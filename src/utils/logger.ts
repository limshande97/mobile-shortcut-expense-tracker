type LogMetadata = Record<string, unknown>;

function write(level: "INFO" | "WARN" | "ERROR", event: string, metadata?: LogMetadata): void {
  if (process.env.NODE_ENV === "test") return;
  const suffix = metadata ? ` ${JSON.stringify(metadata)}` : "";
  const message = `[${new Date().toISOString()}] ${level} ${event}${suffix}`;
  if (level === "ERROR") {
    console.error(message);
  } else if (level === "WARN") {
    console.warn(message);
  } else {
    console.log(message);
  }
}

export const logger = {
  info: (event: string, metadata?: LogMetadata): void => write("INFO", event, metadata),
  warn: (event: string, metadata?: LogMetadata): void => write("WARN", event, metadata),
  error: (event: string, metadata?: LogMetadata): void => write("ERROR", event, metadata),
};
