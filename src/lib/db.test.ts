import { describe, expect, it } from "vitest";
import { streakState, today } from "./db";

const day = (offset: number, base = new Date("2026-12-20T15:00:00")) => {
  const d = new Date(base);
  d.setDate(d.getDate() + offset);
  return today(d);
};
const now = new Date("2026-12-20T15:00:00");
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i));

describe("streaks and freezes", () => {
  it("counts consecutive days ending today", () => expect(streakState(range(-4, 0), now).streak).toBe(5));
  it("does not break when today has no practice yet", () => expect(streakState(range(-4, -1), now).streak).toBe(4));
  it("breaks on a missed day without a freeze", () => expect(streakState([...range(-6, -3), ...range(-1, 0)], now).streak).toBe(2));
  it("earns a freeze after seven days and uses it on a missed day", () => {
    const s = streakState([...range(-10, -4), ...range(-2, 0)], now);
    expect(s.frozen).toEqual([day(-3)]);
    expect(s.streak).toBe(10);
    expect(s.freezes).toBe(0);
  });
  it("holds at most two freezes", () => expect(streakState(range(-29, 0), now).freezes).toBe(2));
  it("is empty with no practice", () => expect(streakState([], now)).toEqual({ streak: 0, freezes: 0, frozen: [] }));
});
