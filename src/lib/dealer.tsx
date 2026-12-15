import { createContext, type ReactNode, useContext } from "react";
import {
	type DealerLocation,
	FALLBACK_LOCATION,
	type LocationHours,
} from "#/lib/locations";
import { site } from "#/lib/site";

/**
 * Public dealership details (phone, email, address, hours, licence) as edited in
 * Admin → Locations for the primary lot. Every public page reads them from here so
 * they stay the same everywhere; src/lib/site.ts is only the offline fallback.
 */
export interface DealerInfo {
	/** Brand name (site-wide, not the lot's internal name). */
	name: string;
	legalName: string;
	phone: string | null;
	tel: string | null;
	sms: string | null;
	email: string;
	street: string;
	suite: string;
	city: string;
	region: string;
	postalCode: string;
	country: string;
	/** "318 SE Everett Mall Way, Suite 101" */
	streetLine: string;
	/** "318 SE Everett Mall Way, Suite 101, Everett, WA 98208" */
	fullAddress: string;
	lat: number;
	lng: number;
	mapsPlaceId: string;
	timeZone: string;
	hours: LocationHours;
	dealerLicence: string;
	docFeeMax: string;
}

export function toDealerInfo(
	loc: DealerLocation | null | undefined,
): DealerInfo {
	const l = loc ?? FALLBACK_LOCATION;
	const street = l.street || FALLBACK_LOCATION.street;
	const suite = l.street ? l.suite : FALLBACK_LOCATION.suite;
	const streetLine = suite ? `${street}, ${suite}` : street;
	const city = l.city || site.address.city;
	const region = l.region || site.address.region;
	const postalCode = l.postalCode || site.address.postalCode;
	const hours =
		Array.isArray(l.hours) && l.hours.length === 7 ? l.hours : site.hours;
	return {
		name: site.name,
		legalName: site.legalName,
		phone: l.phone || site.phone,
		tel: l.tel || site.tel,
		sms: l.sms || site.sms,
		email: l.email || site.email,
		street,
		suite,
		city,
		region,
		postalCode,
		country: l.country || site.address.country,
		streetLine,
		fullAddress: `${streetLine}, ${city}, ${region} ${postalCode}`,
		lat: l.lat ?? site.geo.lat,
		lng: l.lng ?? site.geo.lng,
		mapsPlaceId: l.mapsPlaceId || site.mapsPlaceId,
		timeZone: l.timeZone || site.timeZone,
		hours,
		dealerLicence: l.dealerLicence || site.dealerLicence,
		docFeeMax: l.docFeeMax || site.docFeeMax,
	};
}

export const FALLBACK_DEALER: DealerInfo = toDealerInfo(FALLBACK_LOCATION);

const DealerContext = createContext<DealerInfo>(FALLBACK_DEALER);

export function DealerProvider({
	value,
	children,
}: {
	value: DealerInfo;
	children: ReactNode;
}) {
	return (
		<DealerContext.Provider value={value}>{children}</DealerContext.Provider>
	);
}

export function useDealer(): DealerInfo {
	return useContext(DealerContext);
}

/** Directions URL to the dealership entrance (exact Business Profile listing when the place ID is set). */
export function dealerDirectionsUrl(d: DealerInfo): string {
	const base = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(d.fullAddress)}`;
	return d.mapsPlaceId
		? `${base}&destination_place_id=${encodeURIComponent(d.mapsPlaceId)}`
		: base;
}
