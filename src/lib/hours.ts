import { site } from "./site";

export const DAY_NAMES = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
] as const;
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type Hours = readonly (readonly [number, number] | null)[];

export interface LocalTime {
	day: number;
	hour: number;
}

/** Current day/hour in the dealership's time zone (not the visitor's). */
export function localNow(
	date = new Date(),
	timeZone: string = site.timeZone,
): LocalTime {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		weekday: "short",
		hour: "numeric",
		minute: "numeric",
		hour12: false,
	}).formatToParts(date);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
	return {
		day: DAY_SHORT.indexOf(get("weekday")),
		hour: (Number(get("hour")) % 24) + Number(get("minute")) / 60,
	};
}

export function formatHour(h: number): string {
	const hh = Math.floor(h);
	const suffix = hh >= 12 ? "PM" : "AM";
	const display = hh % 12 || 12;
	return `${display}${h % 1 ? ":30" : ""} ${suffix}`;
}

export function hoursLabel(day: number, hours: Hours = site.hours): string {
	const h = hours[day];
	return h ? `${formatHour(h[0])} – ${formatHour(h[1])}` : "Closed";
}

export interface OpenStatus {
	open: boolean;
	label: string;
	detail: string;
}

export function openStatus(
	now: LocalTime,
	hours: Hours = site.hours,
): OpenStatus {
	const today = hours[now.day];
	if (today && now.hour >= today[0] && now.hour < today[1]) {
		return {
			open: true,
			label: "Open now",
			detail: `Closes ${formatHour(today[1])}`,
		};
	}
	for (let i = 0; i < 8; i++) {
		const d = (now.day + i) % 7;
		const h = hours[d];
		if (h && (i > 0 || now.hour < h[0])) {
			const when = i === 0 ? "today" : i === 1 ? "tomorrow" : DAY_NAMES[d];
			return {
				open: false,
				label: "Closed now",
				detail: `Opens ${when} ${formatHour(h[0])}`,
			};
		}
	}
	return { open: false, label: "Closed", detail: "" };
}

/** Monday-first order for hours tables. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** "Monday – Saturday: 10 AM – 4 PM, Sunday: Closed" */
export function hoursSummary(hours: Hours = site.hours): string {
	const groups: { from: number; to: number; label: string }[] = [];
	for (const d of WEEK_ORDER) {
		const label = hoursLabel(d, hours);
		const last = groups.at(-1);
		if (last && last.label === label) last.to = d;
		else groups.push({ from: d, to: d, label });
	}
	return groups
		.map(
			(g) =>
				`${DAY_NAMES[g.from]}${g.from === g.to ? "" : ` – ${DAY_NAMES[g.to]}`}: ${g.label}`,
		)
		.join(", ");
}
