import { asc, desc, eq } from "drizzle-orm";
import {
	type DealerLocation,
	FALLBACK_LOCATION,
	FALLBACK_PUBLIC_LOCATIONS,
	normaliseHours,
	type PublicLocations,
} from "#/lib/locations";
import { getDb, withDbRetry } from "#/server/db";
import { type LocationRow, locationsTable } from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";

/** Admin view adds private lead routing emails. */
export interface AdminDealerLocation extends DealerLocation {
	leadNotifyEmails: string[];
	vehicleCount: number;
	activeVehicleCount: number;
	createdAt: string;
	updatedAt: string;
}

const CACHE_TTL_MS = 2_000;
let cachedLocations: { data: DealerLocation[]; expiresAt: number } | null =
	null;

export function invalidateLocationsCache(): void {
	cachedLocations = null;
}

export function rowToDealerLocation(r: LocationRow): DealerLocation {
	return {
		id: r.id,
		slug: r.slug,
		code: r.code,
		name: r.name,
		legalName: r.legalName,
		isPrimary: r.isPrimary,
		isActive: r.isActive,
		isPublic: r.isPublic,
		phone: r.phone,
		tel: r.tel,
		sms: r.sms,
		email: r.email,
		street: r.street,
		suite: r.suite,
		city: r.city,
		region: r.region,
		postalCode: r.postalCode,
		country: r.country,
		lat: r.lat,
		lng: r.lng,
		mapsPlaceId: r.mapsPlaceId,
		timeZone: r.timeZone,
		hours: normaliseHours(r.hours),
		dealerLicence: r.dealerLicence,
		docFeeMax: r.docFeeMax,
		seoTitle: r.seoTitle,
		seoDescription: r.seoDescription,
		aboutCopy: r.aboutCopy,
		sortOrder: r.sortOrder,
	};
}

/** Load all locations (cached briefly for public reads). */
export async function getAllDealerLocations(): Promise<DealerLocation[]> {
	if (!hasDatabaseUrl()) return [FALLBACK_LOCATION];
	const now = Date.now();
	if (cachedLocations && cachedLocations.expiresAt > now) {
		return cachedLocations.data;
	}
	const db = getDb();
	const rows = await withDbRetry(() =>
		db
			.select()
			.from(locationsTable)
			.orderBy(
				desc(locationsTable.isPrimary),
				asc(locationsTable.sortOrder),
				asc(locationsTable.name),
			),
	);
	const list =
		rows.length > 0 ? rows.map(rowToDealerLocation) : [FALLBACK_LOCATION];
	cachedLocations = { data: list, expiresAt: Date.now() + CACHE_TTL_MS };
	return list;
}

export async function getPublicLocations(): Promise<PublicLocations> {
	if (!hasDatabaseUrl()) return FALLBACK_PUBLIC_LOCATIONS;
	const all = await getAllDealerLocations();
	const visible = all.filter((l) => l.isActive && l.isPublic);
	const list = visible.length > 0 ? visible : [all[0] ?? FALLBACK_LOCATION];
	const primary = list.find((l) => l.isPrimary) ?? list[0];
	return {
		locations: list,
		primary,
		isMulti: list.length > 1,
	};
}

export async function getPrimaryLocation(): Promise<DealerLocation> {
	const { primary } = await getPublicLocations();
	return primary;
}

export async function getLocationBySlug(
	slug: string,
): Promise<DealerLocation | null> {
	const { locations } = await getPublicLocations();
	return (
		locations.find((l) => l.slug.toLowerCase() === slug.toLowerCase()) ?? null
	);
}

export async function getLocationById(
	id: string | null | undefined,
): Promise<DealerLocation | null> {
	if (!id) return null;
	const all = await getAllDealerLocations();
	return all.find((l) => l.id === id) ?? null;
}

/** Load raw location row including private lead routing emails (server-only). */
export async function getLocationRowById(
	id: string | null | undefined,
): Promise<LocationRow | null> {
	if (!id || !hasDatabaseUrl()) return null;
	const db = getDb();
	const [row] = await withDbRetry(() =>
		db.select().from(locationsTable).where(eq(locationsTable.id, id)).limit(1),
	);
	return row ?? null;
}
