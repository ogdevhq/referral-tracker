import { test } from "node:test";
import assert from "node:assert/strict";
import { seed, users, transition, type Event } from "../src/domain.js";
import { duration, stageTimes, timeline, referralEvents } from "../src/audit.js";

const DAY = 86400000;
const now = new Date("2026-12-01T12:00:00Z");

test("durations read in the largest whole unit", () => {
  assert.equal(duration(9 * DAY + 5000), "9 days");
  assert.equal(duration(DAY), "1 day");
  assert.equal(duration(3 * 3600000), "3 hours");
  assert.equal(duration(60000), "1 minute");
  assert.equal(duration(10), "less than a minute");
});

test("events sort by time, keeping recording order for ties", () => {
  const s = seed(now);
  const ids = referralEvents(s.events, "RF-1044").map((e) => e.id);
  assert.deepEqual(ids, ["E-2", "E-4", "E-6", "E-7"]);
});

test("a stalled referral ends with an open gap; quiet periods are called out", () => {
  const s = seed(now);
  const stalled = s.referrals.find((r) => r.id === "RF-1042")!;
  const entries = timeline(stalled, s.events, 7, now);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.at(-1), {
    kind: "gap",
    days: 9,
    open: true,
    from: s.events[0].at,
    to: now.toISOString(),
  });
  // RF-1044 went 10 days between request and receipt: a closed gap, no open one.
  const scheduled = s.referrals.find((r) => r.id === "RF-1044")!;
  const kinds = timeline(scheduled, s.events, 7, now).map((x) =>
    x.kind === "gap" ? `gap:${x.days}:${x.open}` : x.event.id,
  );
  assert.deepEqual(kinds, ["E-2", "gap:10:false", "E-4", "E-6", "E-7"]);
  // A raised threshold hides the gap.
  assert.ok(timeline(scheduled, s.events, 11, now).every((x) => x.kind === "event"));
});

test("completed referrals never show an open follow-up gap", () => {
  const s = seed(now);
  transition(s, users[0], "RF-1044", { type: "complete" }, now);
  const r = s.referrals.find((x) => x.id === "RF-1044")!;
  const later = new Date(now.getTime() + 30 * DAY);
  assert.ok(timeline(r, s.events, 7, later).every((x) => x.kind !== "gap" || !x.open));
});

test("status changes are flagged; assignments are not", () => {
  const s = seed(now);
  const r = s.referrals.find((x) => x.id === "RF-1044")!;
  const flags = timeline(r, s.events, 30, now).flatMap((x) =>
    x.kind === "event" ? [[x.event.action, x.changed]] : [],
  );
  assert.deepEqual(flags, [
    ["request", false],
    ["receive", true],
    ["assign", false],
    ["schedule", true],
  ]);
});

test("stage times add up per status and mark the current stage", () => {
  const s = seed(now);
  const r = s.referrals.find((x) => x.id === "RF-1044")!;
  const stages = stageTimes(r, s.events, now);
  assert.deepEqual(
    stages.map((x) => [x.status, x.ms / DAY, x.current]),
    [
      ["awaiting_documents", 10, false],
      ["ready_to_schedule", 3, false],
      ["scheduled", 1, true],
    ],
  );
  // Requesting another document re-enters a stage; its time accumulates.
  const t = new Date(now.getTime() + DAY);
  transition(s, users[0], "RF-1043", { type: "request", name: "Summary" }, t);
  const r43 = s.referrals.find((x) => x.id === "RF-1043")!;
  const later = new Date(t.getTime() + 2 * DAY);
  const byStatus = Object.fromEntries(
    stageTimes(r43, s.events, later).map((x) => [x.status, x.ms / DAY]),
  );
  assert.deepEqual(byStatus, { awaiting_documents: 5, ready_to_schedule: 3 });
});

test("history without structured fields yields no stage times instead of guesses", () => {
  const s = seed(now);
  const legacy: Event[] = [
    { id: "old", referralId: "RF-1042", actor: "Jordan Lee", message: "Requested referral letter", at: s.events[0].at },
  ];
  const r = s.referrals.find((x) => x.id === "RF-1042")!;
  assert.deepEqual(stageTimes(r, legacy, now), []);
  assert.equal(timeline(r, legacy, 7, now).length, 2, "timeline still renders legacy events");
});
