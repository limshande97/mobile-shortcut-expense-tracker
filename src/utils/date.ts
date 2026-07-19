import { ApiError } from "./api-error";

export function dateInTimezone(timezone: string, offsetDays = 0): string {
  try {
    const now = new Date(Date.now() + offsetDays * 86_400_000);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    throw new ApiError(400, "INVALID_TIMEZONE", `Unsupported timezone: ${timezone}`);
  }
}
