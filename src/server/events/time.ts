/**
 * Time-zone conversion helpers. Events store start/end/cutoff as UTC
 * instants plus an IANA zone; hosts input wall-clock times interpreted in
 * the event zone. Conversion uses the standard two-pass Intl technique —
 * no external dependency.
 */

function zonedParts(date: Date, timeZone: string): Record<string, number> {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, number> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = Number.parseInt(part.value, 10);
    }
  }
  return parts;
}

/** Offset of `timeZone` at instant `date`, in milliseconds (zone minus UTC). */
export function zoneOffsetAt(date: Date, timeZone: string): number {
  const parts = zonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    (parts.hour ?? 0) === 24 ? 0 : (parts.hour ?? 0),
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  return asUtc - date.getTime();
}

/**
 * Interpret a wall-clock datetime string (YYYY-MM-DDTHH:mm, optionally with
 * seconds) in `timeZone` and return the corresponding UTC instant. Two
 * passes handle DST transitions accurately for all realistic inputs.
 */
export function wallClockToUtc(wallClock: string, timeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(
    wallClock,
  );
  if (!match) {
    throw new Error(`Invalid wall-clock datetime: ${wallClock}`);
  }
  const [, year, month, day, hour, minute, second] = match;
  const naiveUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second ?? '0'),
  );
  // First pass: assume the offset at the naive instant.
  let utc = new Date(naiveUtc - zoneOffsetAt(new Date(naiveUtc), timeZone));
  // Second pass: correct using the offset at the refined instant.
  utc = new Date(naiveUtc - zoneOffsetAt(utc, timeZone));
  return utc;
}

/** Format an instant as wall-clock date/time in `timeZone` for display. */
export function formatInZone(
  date: Date,
  timeZone: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...options,
  }).format(date);
}

/** Convert an ISO instant string or wall-clock input to a UTC Date. */
export function parseEventDateTime(input: string, timeZone: string): Date {
  // Inputs with an explicit offset/Z are already instants.
  if (/([+-]\d{2}:\d{2}|Z)$/.test(input)) {
    return new Date(input);
  }
  return wallClockToUtc(input, timeZone);
}
