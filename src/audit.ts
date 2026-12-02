import { labels, type Event, type Referral, type Status } from "./domain";

const DAY = 86400000;

export type TimelineEntry =
  | { kind: "event"; event: Event; changed: boolean }
  | { kind: "gap"; days: number; open: boolean; from: string; to: string };

/** "9 days", "3 hours", "just now". */
export function duration(ms: number): string {
  const units: [number, string][] = [
    [DAY, "day"],
    [3600000, "hour"],
    [60000, "minute"],
  ];
  for (const [size, name] of units)
    if (ms >= size) {
      const n = Math.floor(ms / size);
      return `${n} ${name}${n === 1 ? "" : "s"}`;
    }
  return "less than a minute";
}

export function referralEvents(events: Event[], referralId: string) {
  return events
    .filter((e) => e.referralId === referralId)
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Date.parse(a.e.at) - Date.parse(b.e.at) || a.i - b.i)
    .map(({ e }) => e);
}

/**
 * Oldest-first audit entries for one referral, with quiet periods longer than
 * the attention threshold called out between events. An open referral that
 * has been quiet since its last event ends with an open gap.
 */
export function timeline(
  referral: Referral,
  events: Event[],
  stalledDays: number,
  now = new Date(),
): TimelineEntry[] {
  const own = referralEvents(events, referral.id);
  const entries: TimelineEntry[] = [];
  const gap = (from: string, to: string, open: boolean) => {
    const days = Math.floor((Date.parse(to) - Date.parse(from)) / DAY);
    if (days >= stalledDays) entries.push({ kind: "gap", days, open, from, to });
  };
  own.forEach((event, i) => {
    if (i > 0) gap(own[i - 1].at, event.at, false);
    entries.push({
      kind: "event",
      event,
      changed: !!event.from && !!event.to && event.from !== event.to,
    });
  });
  const last = own.at(-1);
  if (last && referral.status !== "completed")
    gap(last.at, now.toISOString(), true);
  return entries;
}

export type StageTime = { status: Status; label: string; ms: number; current: boolean };

/**
 * Time spent in each status, from the structured audit trail. Returns an empty
 * list when the history predates structured events, rather than guessing.
 */
export function stageTimes(
  referral: Referral,
  events: Event[],
  now = new Date(),
): StageTime[] {
  const own = referralEvents(events, referral.id);
  if (!own.length || own.some((e) => !e.from || !e.to)) return [];
  const totals = new Map<Status, number>();
  let status = own[0].from!;
  let since = Date.parse(own[0].at);
  for (const e of own) {
    if (e.to === status) continue;
    const at = Date.parse(e.at);
    totals.set(status, (totals.get(status) ?? 0) + Math.max(0, at - since));
    status = e.to!;
    since = at;
  }
  if (status !== "completed")
    totals.set(status, (totals.get(status) ?? 0) + Math.max(0, now.getTime() - since));
  return (Object.keys(labels) as Status[])
    .filter((s) => s !== "completed" && totals.has(s))
    .map((s) => ({
      status: s,
      label: labels[s],
      ms: totals.get(s)!,
      current: s === status && referral.status === status,
    }));
}
