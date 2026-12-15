import { describe, expect, it } from "vitest";
import {
	COALESCE_IDLE_MS,
	COALESCE_MAX_MS,
	HISTORY_LIMIT,
	type HistoryAction,
	type HistoryState,
	historyReducer,
	initHistory,
} from "#/lib/blog/use-form-history";

type S = HistoryState<string>;
const run = (s: S, ...actions: HistoryAction<string>[]) =>
	actions.reduce(historyReducer<string>, s);
const set = (
	update: string,
	now: number,
	opts: { coalesce?: string; silent?: boolean } = {},
): HistoryAction<string> => ({ type: "set", update, now, ...opts });

describe("form history", () => {
	it("undoes and redoes one change at a time", () => {
		let s = run(initHistory("a"), set("ab", 1), set("abc", 2));
		s = run(s, { type: "undo" });
		expect(s.present).toBe("ab");
		s = run(s, { type: "undo" });
		expect(s.present).toBe("a");
		s = run(s, { type: "undo" }); // nothing left: no-op
		expect(s.present).toBe("a");
		s = run(s, { type: "redo" }, { type: "redo" });
		expect(s.present).toBe("abc");
		expect(s.future).toEqual([]);
	});

	it("merges quick typing in the same field into one step", () => {
		let s = run(
			initHistory(""),
			set("h", 0, { coalesce: "body" }),
			set("he", 100, { coalesce: "body" }),
			set("hey", 200, { coalesce: "body" }),
		);
		expect(s.past).toEqual([""]);
		s = run(s, { type: "undo" });
		expect(s.present).toBe("");
	});

	it("starts a new step after a pause, another field, or a long burst", () => {
		const pause = run(
			initHistory(""),
			set("a", 0, { coalesce: "body" }),
			set("ab", COALESCE_IDLE_MS + 1, { coalesce: "body" }),
		);
		expect(pause.past).toEqual(["", "a"]);

		const other = run(
			initHistory(""),
			set("a", 0, { coalesce: "body" }),
			set("ab", 10, { coalesce: "title" }),
		);
		expect(other.past).toEqual(["", "a"]);

		let long = initHistory("");
		for (let t = 0; t <= COALESCE_MAX_MS; t += 500) {
			long = run(long, set(`${long.present}x`, t, { coalesce: "body" }));
		}
		expect(long.past.length).toBe(2);
	});

	it("never merges a toolbar action (no key) into typing", () => {
		const s = run(
			initHistory(""),
			set("a", 0, { coalesce: "body" }),
			set("**a**", 10),
		);
		expect(run(s, { type: "undo" }).present).toBe("a");
	});

	it("clears redo when a new change is made", () => {
		const s = run(initHistory("a"), set("b", 1), { type: "undo" }, set("c", 2));
		expect(s.future).toEqual([]);
		expect(run(s, { type: "redo" }).present).toBe("c");
	});

	it("silent updates replace the state without an undo step", () => {
		const s = run(
			initHistory("a"),
			set("uploading", 1),
			set("image", 2, { silent: true }),
		);
		expect(s.present).toBe("image");
		expect(run(s, { type: "undo" }).present).toBe("a");
	});

	it("ignores updates that return the same value", () => {
		const s0 = initHistory("a");
		expect(run(s0, { type: "set", update: (p) => p, now: 1 })).toBe(s0);
	});

	it(`keeps at most ${HISTORY_LIMIT} steps`, () => {
		let s = initHistory("0");
		for (let i = 1; i <= HISTORY_LIMIT + 20; i++) s = run(s, set(String(i), i));
		expect(s.past.length).toBe(HISTORY_LIMIT);
		expect(s.past[0]).toBe("20");
	});
});
