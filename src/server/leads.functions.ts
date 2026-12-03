import { createServerFn } from "@tanstack/react-start";
import { leadSchema } from "#/lib/leads";
import { inventory, recordVehicleEvent } from "./inventory-repository";

/**
 * Receives every website enquiry (PRD §9.2).
 * Phase 1 TODO (tracked in README "Next steps"):
 *  - persist to the leads table (with UTM/referrer, LD-02)
 *  - email + SMS notification to the dealership (LD-03) and auto-reply (LD-04)
 *  - ADF/XML email + webhook for CRMs (LD-07)
 *  - Turnstile verification + per-IP rate limit (§12.3)
 */
export const submitLead = createServerFn({ method: "POST" })
	.validator(leadSchema)
	.handler(async ({ data }) => {
		const vehicle = data.stock ? await inventory.byStock(data.stock) : null;
		if (vehicle) {
			void recordVehicleEvent(vehicle.id, "inquiry");
		}
		const lead = {
			...data,
			receivedAt: new Date().toISOString(),
			vehicle: vehicle
				? {
						stock: vehicle.stock,
						vin: vehicle.vin,
						title: vehicle.fullTitle,
						price: vehicle.price,
						slug: vehicle.slug,
					}
				: null,
		};
		// Placeholder delivery: logs server-side only (never the client). Replace with the notifier.
		console.info(
			"[lead]",
			lead.type,
			lead.vehicle?.stock ?? "-",
			lead.receivedAt,
		);
		return {
			ok: true as const,
			reference: `L-${Date.now().toString(36).toUpperCase()}`,
		};
	});
