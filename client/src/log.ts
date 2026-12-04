// The client logs every failed read (what was asked, which attempt, the real
// error) through one function. It is silent until the host sets a logger.
export type Level = "info" | "warn" | "error";
export type Logger = (level: Level, event: string, fields?: Record<string, unknown>) => void;

let current: Logger = () => {};

/** Sends the client's structured events to your logger (console, Sentry, …). */
export function setLogger(logger: Logger): void {
  current = logger;
}

export function log(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  current(level, event, fields);
}
