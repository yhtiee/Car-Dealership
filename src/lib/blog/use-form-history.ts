import { useCallback, useMemo, useReducer } from "react";

/** Most undo steps kept; older ones are dropped. */
export const HISTORY_LIMIT = 100;
/** Typing in the same field with pauses shorter than this is one undo step. */
export const COALESCE_IDLE_MS = 800;
/** …but a step never spans longer than this, so long bursts still split up. */
export const COALESCE_MAX_MS = 5000;

export interface HistoryState<T> {
	past: T[];
	present: T;
	future: T[];
	/** Coalesce key of the step being typed into, if any. */
	groupKey: string | null;
	groupStartedAt: number;
	groupLastAt: number;
}

export interface SetOptions {
	/** Merge with the previous update when it had the same key and was recent. */
	coalesce?: string;
	/** Replace the current state without adding an undo step. */
	silent?: boolean;
}

export type HistoryAction<T> =
	| ({
			type: "set";
			update: T | ((prev: T) => T);
			now: number;
	  } & SetOptions)
	| { type: "undo" }
	| { type: "redo" };

export function initHistory<T>(present: T): HistoryState<T> {
	return {
		past: [],
		present,
		future: [],
		groupKey: null,
		groupStartedAt: 0,
		groupLastAt: 0,
	};
}

export function historyReducer<T>(
	s: HistoryState<T>,
	a: HistoryAction<T>,
): HistoryState<T> {
	switch (a.type) {
		case "set": {
			const next =
				typeof a.update === "function"
					? (a.update as (prev: T) => T)(s.present)
					: a.update;
			if (Object.is(next, s.present)) return s;
			if (a.silent) return { ...s, present: next };
			const merge =
				a.coalesce !== undefined &&
				a.coalesce === s.groupKey &&
				a.now - s.groupLastAt < COALESCE_IDLE_MS &&
				a.now - s.groupStartedAt < COALESCE_MAX_MS;
			if (merge) {
				return { ...s, present: next, future: [], groupLastAt: a.now };
			}
			return {
				past: [...s.past, s.present].slice(-HISTORY_LIMIT),
				present: next,
				future: [],
				groupKey: a.coalesce ?? null,
				groupStartedAt: a.now,
				groupLastAt: a.now,
			};
		}
		case "undo": {
			if (s.past.length === 0) return s;
			return {
				past: s.past.slice(0, -1),
				present: s.past[s.past.length - 1],
				future: [s.present, ...s.future],
				groupKey: null,
				groupStartedAt: 0,
				groupLastAt: 0,
			};
		}
		case "redo": {
			if (s.future.length === 0) return s;
			return {
				past: [...s.past, s.present].slice(-HISTORY_LIMIT),
				present: s.future[0],
				future: s.future.slice(1),
				groupKey: null,
				groupStartedAt: 0,
				groupLastAt: 0,
			};
		}
	}
}

/**
 * Form state with undo/redo, one change at a time. Updaters that return the
 * same object are ignored, so they add no step.
 */
export function useFormHistory<T>(initial: T | (() => T)) {
	const [state, dispatch] = useReducer(
		historyReducer<T>,
		initial,
		(i: T | (() => T)) =>
			initHistory(typeof i === "function" ? (i as () => T)() : i),
	);
	const set = useCallback(
		(update: T | ((prev: T) => T), opts?: SetOptions) =>
			dispatch({ type: "set", update, now: Date.now(), ...opts }),
		[],
	);
	const undo = useCallback(() => dispatch({ type: "undo" }), []);
	const redo = useCallback(() => dispatch({ type: "redo" }), []);
	return useMemo(
		() => ({
			value: state.present,
			set,
			undo,
			redo,
			canUndo: state.past.length > 0,
			canRedo: state.future.length > 0,
		}),
		[state, set, undo, redo],
	);
}
