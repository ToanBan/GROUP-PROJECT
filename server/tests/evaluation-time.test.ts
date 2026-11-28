import { describe, expect, it } from "vitest";
import { closingTimeAfterDays, peerRatingsVisible } from "../services/evaluation.service";

const vn = (iso: string) => new Date(`${iso}+07:00`);

describe("closingTimeAfterDays", () => {
  it("closes at 23:59 Vietnam time on the last day", () => {
    const opened = vn("2026-11-27T21:08:00");
    expect(closingTimeAfterDays(1, opened).toISOString()).toBe(vn("2026-11-27T23:59:59.999").toISOString());
    expect(closingTimeAfterDays(3, opened).toISOString()).toBe(vn("2026-11-29T23:59:59.999").toISOString());
  });

  it("uses the Vietnam calendar day even when UTC is still the previous day", () => {
    // 06:30 on 28/11 in Vietnam is 23:30 on 27/11 UTC.
    const opened = vn("2026-11-28T06:30:00");
    expect(closingTimeAfterDays(1, opened).toISOString()).toBe(vn("2026-11-28T23:59:59.999").toISOString());
  });
});

describe("peerRatingsVisible", () => {
  it("reveals peer ratings only once ballots are frozen", () => {
    expect(["pending", "open", undefined].map(peerRatingsVisible)).toEqual([false, false, false]);
    expect(["closed", "finalized"].map(peerRatingsVisible)).toEqual([true, true]);
  });
});
