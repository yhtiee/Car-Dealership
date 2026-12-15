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
		body: "Hello {first_name}, thank you for reaching out to {dealer}. The {vehicle} (stock {stock}) is still available. When would you like to come see it? You can reach us at {phone}.",
	},
	{
		id: "test-drive",
		name: "Confirm test drive",
		body: "Hello {first_name}, your test drive of the {vehicle} is confirmed for {appointment}. Please bring a valid driver's license. We look forward to seeing you. — {dealer}, {phone}",
	},
	{
		id: "follow-up",
		name: "Following up",
		body: "Hello {first_name}, following up on your inquiry about the {vehicle}. Let me know if you have any questions or would like to set up a time to see it. — {dealer}",
	},
	{
		id: "offer",
		name: "About your offer",
		body: "Hello {first_name}, thank you for your offer on the {vehicle}. Do you have a few minutes for a quick call to talk it through? — {dealer}, {phone}",
	},
	{
		id: "preliminary-offer",
		name: "Preliminary offer on their car",
		body: "Hello {first_name}, thank you for sending us your car's details. Based on what you shared, our preliminary offer is $____. It's subject to a physical inspection, ownership and title verification and confirmation of any loan payoff. When would suit you to bring it by? — {dealer}, {phone}",
	},
	{
		id: "sold",
		name: "Sold, similar available",
		body: "Hello {first_name}, the {vehicle} has just sold, but we have similar vehicles in stock and arriving soon. Would you like me to send over a few options? — {dealer}",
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
