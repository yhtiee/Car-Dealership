import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { mapNhtsaResult } from "#/lib/admin/nhtsa-mapper";
import { isVinFormat, normaliseVin } from "#/lib/vin";
import { requireAdminSession } from "#/server/auth/session";
import type { VehicleRecallSummary } from "#/types/admin";

const NHTSA_DECODE_URL =
	"https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended";
const NHTSA_RECALLS_URL = "https://api.nhtsa.gov/recalls/recallsByVehicle";

async function fetchWithTimeout(
	url: string,
	timeoutMs: number,
): Promise<Response> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, {
			signal: controller.signal,
			headers: { Accept: "application/json" },
		});
	} finally {
		clearTimeout(timer);
	}
}

async function fetchOpenRecalls(
	make: string,
	model: string,
	year: number,
): Promise<VehicleRecallSummary[]> {
	try {
		const url = `${NHTSA_RECALLS_URL}?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${year}`;
		const res = await fetchWithTimeout(url, 4000);
		if (!res.ok) return [];
		const json = (await res.json()) as {
			results?: {
				NHTSACampaignNumber?: string;
				Component?: string;
				Summary?: string;
			}[];
		};
		if (!Array.isArray(json.results)) return [];
		return json.results.slice(0, 6).map((r) => ({
			campaignNumber: r.NHTSACampaignNumber ?? "N/A",
			component: r.Component ?? "General",
			summary: r.Summary ?? "",
		}));
	} catch {
		// Non-blocking: recalls lookup should never fail a VIN decode
		return [];
	}
}

/**
 * Live server-side NHTSA vPIC VIN decoder (PRD IMS-04..08).
 * Authenticated to admin sessions so public callers cannot abuse it.
 */
export const decodeVinServerFn = createServerFn({ method: "POST" })
	.validator(z.object({ vin: z.string().trim().min(11).max(20) }))
	.handler(async ({ data }) => {
		await requireAdminSession();

		const vin = normaliseVin(data.vin);
		if (!isVinFormat(vin)) {
			return {
				ok: false as const,
				error:
					"Enter a valid 17-character VIN (letters I, O, and Q are not valid).",
			};
		}

		try {
			const res = await fetchWithTimeout(
				`${NHTSA_DECODE_URL}/${encodeURIComponent(vin)}?format=json`,
				8500,
			);
			if (!res.ok) {
				return {
					ok: false as const,
					error: `NHTSA vPIC returned status ${res.status}. Try again or enter details manually.`,
				};
			}

			const json = (await res.json()) as {
				Results?: Record<string, string>[];
			};
			const raw = json.Results?.[0];
			if (!raw) {
				return {
					ok: false as const,
					error: "No specification data returned by NHTSA for this VIN.",
				};
			}

			const mapped = mapNhtsaResult(vin, raw);
			if (!mapped) {
				return {
					ok: false as const,
					error:
						"VIN was not recognized by NHTSA vPIC. Double-check the VIN or enter specs manually.",
				};
			}

			// Optional non-blocking open recalls lookup (admin-only info)
			if (mapped.make && mapped.model && mapped.year) {
				mapped.openRecalls = await fetchOpenRecalls(
					mapped.make,
					mapped.model,
					mapped.year,
				);
			}

			return { ok: true as const, specs: mapped };
		} catch (err) {
			const isTimeout = err instanceof Error && err.name === "AbortError";
			return {
				ok: false as const,
				error: isTimeout
					? "NHTSA vPIC timed out. Try again or continue with manual entry."
					: "Could not reach NHTSA vPIC service. Continue with manual entry.",
			};
		}
	});
