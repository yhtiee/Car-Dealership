/**
 * VIN helpers (PRD IMS-01, ST-05).
 * 17 characters, no I/O/Q. Position 9 is a check digit for North American VINs.
 * Pre-1981 classics have shorter, non-standard VINs: the admin can override.
 */
const TRANSLIT: Record<string, number> = {
	A: 1,
	B: 2,
	C: 3,
	D: 4,
	E: 5,
	F: 6,
	G: 7,
	H: 8,
	J: 1,
	K: 2,
	L: 3,
	M: 4,
	N: 5,
	P: 7,
	R: 9,
	S: 2,
	T: 3,
	U: 4,
	V: 5,
	W: 6,
	X: 7,
	Y: 8,
	Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export function normaliseVin(input: string): string {
	return input
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, "")
		.slice(0, 17);
}

export function isVinFormat(vin: string): boolean {
	return VIN_PATTERN.test(vin);
}

export function vinCheckDigitValid(vin: string): boolean {
	if (!isVinFormat(vin)) return false;
	let sum = 0;
	for (let i = 0; i < 17; i++) {
		const c = vin[i];
		const value = /\d/.test(c) ? Number(c) : TRANSLIT[c];
		sum += value * WEIGHTS[i];
	}
	const r = sum % 11;
	return vin[8] === (r === 10 ? "X" : String(r));
}

export interface DecodedVin {
	year?: string;
	make?: string;
	model?: string;
	trim?: string;
	bodyClass?: string;
	driveType?: string;
	fuelType?: string;
	engineCylinders?: string;
	displacementL?: string;
}

/** Free NHTSA vPIC decoder (PRD IMS-07 default). Paid decoders plug in behind the same shape. */
export async function decodeVinNhtsa(
	vin: string,
	signal?: AbortSignal,
): Promise<DecodedVin | null> {
	const res = await fetch(
		`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`,
		{ signal },
	);
	if (!res.ok) return null;
	const json = (await res.json()) as { Results?: Record<string, string>[] };
	const r = json.Results?.[0];
	if (!r?.Make) return null;
	return {
		year: r.ModelYear || undefined,
		make: r.Make || undefined,
		model: r.Model || undefined,
		trim: r.Trim || undefined,
		bodyClass: r.BodyClass || undefined,
		driveType: r.DriveType || undefined,
		fuelType: r.FuelTypePrimary || undefined,
		engineCylinders: r.EngineCylinders || undefined,
		displacementL: r.DisplacementL || undefined,
	};
}
