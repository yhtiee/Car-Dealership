import type { AdminLead, LeadStatus } from "#/types/lead";

/**
 * A "customer" is everyone's enquiries that share an email address or phone number,
 * so a repeat buyer shows up as one person. Derived on read; no table of its own.
 */

export function normaliseEmail(email: string): string {
	return email.trim().toLowerCase();
}

/** Last 10 digits, so "+1 (425) 555-0199" and "425.555.0199" match. "" if too short. */
export function normalisePhone(phone: string): string {
	const digits = phone.replace(/\D/g, "");
	return digits.length >= 10 ? digits.slice(-10) : "";
}

/**
 * Map of lead id → customer key. Leads are linked when they share a normalised email
 * or phone; links chain (A~B by email, B~C by phone ⇒ A, B, C are one customer).
 * The key is the id of the earliest lead in the group, so it stays stable.
 */
export function customerKeys(
	leads: Pick<AdminLead, "id" | "email" | "phone" | "createdAt">[],
): Map<string, string> {
	const parent = new Map<string, string>();
	const find = (x: string): string => {
		let root = x;
		while (parent.get(root) !== root) root = parent.get(root) ?? root;
		// Path compression.
		let cur = x;
		while (cur !== root) {
			const next = parent.get(cur) ?? root;
			parent.set(cur, root);
			cur = next;
		}
		return root;
	};
	const union = (a: string, b: string) => {
		const ra = find(a);
		const rb = find(b);
		if (ra !== rb) parent.set(rb, ra);
	};

	const sorted = [...leads].sort(
		(a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
	);
	const firstBy = new Map<string, string>();
	for (const l of sorted) {
		parent.set(l.id, l.id);
		for (const id of [
			`e:${normaliseEmail(l.email)}`,
			normalisePhone(l.phone) ? `p:${normalisePhone(l.phone)}` : "",
		]) {
			if (!id || id === "e:") continue;
			const seen = firstBy.get(id);
			if (seen) union(seen, l.id);
			else firstBy.set(id, l.id);
		}
	}
	// Each group's key = its earliest lead (the first one added keeps root via union order).
	const earliest = new Map<string, string>();
	for (const l of sorted) {
		const root = find(l.id);
		if (!earliest.has(root)) earliest.set(root, l.id);
	}
	const out = new Map<string, string>();
	for (const l of sorted) out.set(l.id, earliest.get(find(l.id)) ?? l.id);
	return out;
}

/** Returns new lead objects with customerKey set. */
export function withCustomerKeys<
	T extends Pick<AdminLead, "id" | "email" | "phone" | "createdAt"> & {
		customerKey: string;
	},
>(leads: T[]): T[] {
	const keys = customerKeys(leads);
	return leads.map((l) => ({ ...l, customerKey: keys.get(l.id) ?? l.id }));
}

/** Most advanced status across a customer's enquiries (Sold beats everything). */
const STATUS_RANK: Record<LeadStatus, number> = {
	lost: 0,
	new: 1,
	contacted: 2,
	appointment: 3,
	sold: 4,
};

export interface CrmCustomer {
	key: string;
	name: string;
	email: string;
	phone: string;
	/** Newest first. */
	leads: AdminLead[];
	vehicles: { title: string; stock: string }[];
	firstSeenAt: string;
	lastSeenAt: string;
	bestStatus: LeadStatus;
	openCount: number;
}

export function buildCustomers(leads: AdminLead[]): CrmCustomer[] {
	const groups = new Map<string, AdminLead[]>();
	for (const l of leads) {
		const list = groups.get(l.customerKey) ?? [];
		list.push(l);
		groups.set(l.customerKey, list);
	}
	const customers: CrmCustomer[] = [];
	for (const [key, list] of groups) {
		list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
		const latest = list[0];
		const vehicles = new Map<string, string>();
		for (const l of list)
			if (l.vehicle && !vehicles.has(l.vehicle.stock))
				vehicles.set(l.vehicle.stock, l.vehicle.title);
		customers.push({
			key,
			name: latest.name,
			email: latest.email,
			phone: latest.phone,
			leads: list,
			vehicles: [...vehicles].map(([stock, title]) => ({ stock, title })),
			firstSeenAt: list[list.length - 1].createdAt,
			lastSeenAt: latest.createdAt,
			bestStatus: list.reduce<LeadStatus>(
				(best, l) =>
					STATUS_RANK[l.status] > STATUS_RANK[best] ? l.status : best,
				"lost",
			),
			openCount: list.filter((l) => l.status !== "sold" && l.status !== "lost")
				.length,
		});
	}
	return customers.sort(
		(a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
	);
}
