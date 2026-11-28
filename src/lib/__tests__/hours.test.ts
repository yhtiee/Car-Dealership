import { describe, expect, it } from "vitest";
import { formatHour, localNow, openStatus } from "../hours";

const HOURS = [
	null,
	[9, 19],
	[9, 19],
	[9, 19],
	[9, 19],
	[9, 19],
	[9, 18],
] as const;

describe("hours", () => {
	it("is open during hours", () => {
		expect(openStatus({ day: 2, hour: 10.5 }, HOURS)).toMatchObject({
			open: true,
			detail: "Closes 7 PM",
		});
	});
	it("Saturday evening points to Monday (closed Sunday)", () => {
		expect(openStatus({ day: 6, hour: 19 }, HOURS)).toMatchObject({
			open: false,
			detail: "Opens Monday 9 AM",
		});
	});
	it("before opening says today", () => {
		expect(openStatus({ day: 3, hour: 7 }, HOURS).detail).toBe(
			"Opens today 9 AM",
		);
	});
	it("uses the dealership time zone, not the visitor's", () => {
		// 2026-11-28T03:00Z is Friday 7 PM in Los Angeles
		expect(
			localNow(new Date("2026-11-28T03:00:00Z"), "America/Los_Angeles"),
		).toEqual({ day: 5, hour: 19 });
	});
	it("formats hours", () => {
		expect(formatHour(0)).toBe("12 AM");
		expect(formatHour(18)).toBe("6 PM");
	});
});
