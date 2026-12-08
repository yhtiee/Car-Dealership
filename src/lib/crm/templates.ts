import { money } from "#/lib/format";
import { site } from "#/lib/site";
import type { AdminLead, ReplyTemplate } from "#/types/lead";
import { formatDealerDateTime } from "./time";

/** Placeholders the dealer can use in a template, with what they become. */
export const TEMPLATE_VARIABLES = [
	{ key: "first_name", hint: "Customer's first name" },
	{ key: "vehicle", hint: "Car they asked about, e.g. 2021 Tesla Model Y" },
	{ key: "stock", hint: "Stock number" },
	{ key: "price", hint: "Price at enquiry" },
	{ key: "appointment", hint: "Confirmed test drive time" },
	{ key: "dealer", hint: site.name },
	{ key: "phone", hint: "Dealership phone" },
] as const;

export const DEFAULT_TEMPLATES: ReplyTemplate[] = [
	{
		id: "available",
		name: "It's available",
		body: "Hi {first_name}, thanks for reaching out to {dealer}. Good news: the {vehicle} (stock {stock}) is still available. When would you like to come see it? You can reach us at {phone}.",
	},
	{
		id: "test-drive",
		name: "Confirm test drive",
		body: "Hi {first_name}, you're booked for a test drive of the {vehicle} on {appointment}. Please bring your driver's licence. See you then! {dealer}, {phone}",
	},
	{
		id: "follow-up",
		name: "Following up",
		body: "Hi {first_name}, just following up on your enquiry about the {vehicle}. Do you have any questions, or would you like to set up a time to see it? {dealer}",
	},
	{
		id: "offer",
		name: "About your offer",
		body: "Hi {first_name}, thanks for your offer on the {vehicle}. Could we have a quick call to talk it through? {dealer}, {phone}",
	},
	{
		id: "sold",
		name: "Sold, similar available",
		body: "Hi {first_name}, sorry, the {vehicle} has just sold. We have similar cars in stock and can look out for one for you. Want me to send a few options? {dealer}",
	},
];

/** Values for the placeholders. Missing values become a neutral word, never "{x}". */
export function templateValues(
	lead: Pick<AdminLead, "name" | "vehicle" | "appointmentAt">,
): Record<string, string> {
	const first = lead.name.trim().split(/\s+/)[0] ?? "";
	return {
		first_name: first || "there",
		vehicle: lead.vehicle?.title || "car you asked about",
		stock: lead.vehicle?.stock || "",
		price:
			lead.vehicle && lead.vehicle.price > 0 ? money(lead.vehicle.price) : "",
		appointment: lead.appointmentAt
			? formatDealerDateTime(lead.appointmentAt)
			: "the time we agreed",
		dealer: site.name,
		phone: site.phone ?? "",
	};
}

/** Fill {placeholders}; unknown ones are left as typed so the dealer notices. */
export function renderTemplate(
	body: string,
	values: Record<string, string>,
): string {
	return body
		.replace(/\{(\w+)\}/g, (whole, key: string) =>
			key in values ? values[key] : whole,
		)
		.replace(/\(stock \)/g, "")
		.replace(/[ \t]{2,}/g, " ")
		.replace(/ ([,.!?])/g, "$1")
		.trim();
}

/** The saved list, or the defaults when the dealer hasn't saved any yet. */
export function effectiveTemplates(saved: ReplyTemplate[]): ReplyTemplate[] {
	return saved.length > 0 ? saved : DEFAULT_TEMPLATES;
}
