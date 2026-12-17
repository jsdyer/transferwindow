import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseDate, vancouverTime } from "../web/schedule.mjs";

test("Vancouver uses historical winter time before the last March transition", () => {
  assert.deepEqual(vancouverTime(new Date("2026-03-08T09:59Z")), {date: "2026-03-08", time: "01:59"});
  assert.deepEqual(vancouverTime(new Date("2026-03-08T10:00Z")), {date: "2026-03-08", time: "03:00"});
});

test("no autumn rollback or previous-day slip after November 2026", () => {
  for (const [instant, date, time] of [
    ["2026-11-01T09:00Z", "2026-11-01", "02:00"],
    ["2026-12-17T06:59Z", "2026-12-16", "23:59"],
    ["2026-12-17T07:00Z", "2026-12-17", "00:00"],
    ["2026-12-17T21:14Z", "2026-12-17", "14:14"],
    ["2027-01-01T07:01Z", "2027-01-01", "00:01"],
  ]) {
    const actual = vancouverTime(new Date(instant));
    assert.deepEqual(actual, { date, time });
    assert.equal(chooseDate({ start:"2026-11-01", end:"2027-01-03" }, actual.date), date);
  }
});
