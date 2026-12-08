import { site } from "#/lib/site";

/**
 * Dealer-time-zone helpers for the CRM. Follow-ups and appointments are about the
 * dealership's day (America/Los_Angeles), not the browser's or the server's.
 */

const TZ = site.timeZone;

interface ZonedParts {
	year: number;
	month: number; // 1-12
	day: number;
	hour: number;
	minute: number;
	weekday: number; // 0 = Sunday
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function zonedParts(date: Date, timeZone = TZ): ZonedParts {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		year: "numeric",
		month: "numeric",
		day: "numeric",
		hour: "numeric",
		minute: "numeric",
		weekday: "short",
		hour12: false,
	}).formatToParts(date);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
	return {
		year: Number(get("year")),
		month: Number(get("month")),
		day: Number(get("day")),
		hour: Number(get("hour")) % 24,
		minute: Number(get("minute")),
		weekday: WEEKDAYS.indexOf(get("weekday")),
	};
}

/** The instant when the dealer's wall clock shows this date and time. */
export function zonedTime(
	year: number,
	month: number,
	day: number,
	hour = 0,
	minute = 0,
	timeZone = TZ,
): Date {
	// Guess as if UTC, then correct by the zone's offset at that moment (twice, for DST edges).
	let ts = Date.UTC(year, month - 1, day, hour, minute);
	for (let i = 0; i < 2; i++) {
		const p = zonedParts(new Date(ts), timeZone);
		const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
		ts += Date.UTC(year, month - 1, day, hour, minute) - shown;
	}
	return new Date(ts);
}

/** "2026-12-08" in the dealer's time zone. */
export function dealerDateKey(date: Date): string {
	const p = zonedParts(date);
	return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Start of the dealer's day containing `date`, plus `addDays`. */
export function dealerDayStart(date: Date, addDays = 0): Date {
	const p = zonedParts(date);
	const shifted = new Date(Date.UTC(p.year, p.month - 1, p.day + addDays));
	return zonedTime(
		shifted.getUTCFullYear(),
		shifted.getUTCMonth() + 1,
		shifted.getUTCDate(),
	);
}

/** "10 AM – 11 AM" / "10:30 AM" → { hour: 10, minute: 0 }. */
export function parseHourLabel(
	label: string,
): { hour: number; minute: number } | null {
	const m = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i.exec(label);
	if (!m) return null;
	let hour = Number(m[1]) % 12;
	if (m[3].toUpperCase() === "PM") hour += 12;
	return { hour, minute: Number(m[2] ?? 0) };
}

/** The customer's requested test-drive slot as an instant, if it parses. */
export function requestedSlot(
	preferredDate: string,
	preferredTime: string,
): Date | null {
	const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(preferredDate);
	if (!d) return null;
	const t = parseHourLabel(preferredTime) ?? { hour: 10, minute: 0 };
	return zonedTime(Number(d[1]), Number(d[2]), Number(d[3]), t.hour, t.minute);
}

/** "Sat, Dec 12, 10:00 AM" in the dealer's time zone. */
export function formatDealerDateTime(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso;
	if (Number.isNaN(date.getTime())) return "";
	return date.toLocaleString("en-US", {
		timeZone: TZ,
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

export function formatDealerDay(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso;
	return date.toLocaleDateString("en-US", {
		timeZone: TZ,
		weekday: "long",
		month: "long",
		day: "numeric",
	});
}

export function formatDealerTime(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso;
	return date.toLocaleTimeString("en-US", {
		timeZone: TZ,
		hour: "numeric",
		minute: "2-digit",
	});
}

/** Value for <input type="datetime-local"> in dealer time ("2026-12-12T10:00"). */
export function toDealerInputValue(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso;
	if (Number.isNaN(date.getTime())) return "";
	const p = zonedParts(date);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Parse a datetime-local value as dealer time. */
export function fromDealerInputValue(value: string): Date | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
	if (!m) return null;
	return zonedTime(
		Number(m[1]),
		Number(m[2]),
		Number(m[3]),
		Number(m[4]),
		Number(m[5]),
	);
}

/** "5 min", "3 h", "2 d". */
export function shortDuration(ms: number): string {
	const min = Math.max(0, Math.round(ms / 60_000));
	if (min < 60) return `${min} min`;
	const h = Math.round(min / 60);
	if (h < 48) return `${h} h`;
	return `${Math.round(h / 24)} d`;
}
