import { describe, expect, it } from "vitest";
import { fromStored, isDue, newCard, review, toStored } from "./srs";

describe("FSRS integration", () => {
  const t0 = new Date("2026-12-11T10:00:00Z");
  it("a new card is due now", () => expect(isDue(newCard(t0), t0)).toBe(true));
  it("a mistake brings the card back sooner than a correct answer", () => {
    const good = review(newCard(t0), true, t0);
    const again = review(newCard(t0), false, t0);
    expect(again.due.getTime()).toBeLessThan(good.due.getTime());
  });
  it("round-trips through storage", () => {
    const c = review(newCard(t0), true, t0);
    expect(fromStored(JSON.parse(JSON.stringify(toStored(c))))).toEqual(c);
  });
});
