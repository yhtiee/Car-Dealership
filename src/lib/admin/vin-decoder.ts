import { decodeVinServerFn } from "#/server/vin.functions";
import type { DecodedVehicleSpecs } from "#/types/admin";

export interface SampleBarcodeVin {
	vin: string;
	label: string;
	sublabel: string;
}

/**
 * Valid North American sample VINs that decode live against NHTSA vPIC API
 * for instant barcode-scanner & decoder testing.
 */
export const SAMPLE_SCAN_VINS: SampleBarcodeVin[] = [
	{
		vin: "1FTFW1E84MFA00001",
		label: "2021 Ford F-150",
		sublabel: "Live NHTSA vPIC decode · Pickup",
	},
	{
		vin: "JTMRWRFV5MD000002",
		label: "2021 Toyota RAV4 Hybrid",
		sublabel: "Live NHTSA vPIC decode · SUV",
	},
	{
		vin: "5YJYGDEE4MF000003",
		label: "2021 Tesla Model Y",
		sublabel: "Live NHTSA vPIC decode · Electric SUV",
	},
	{
		vin: "2HGFE2F5XNH000004",
		label: "2022 Honda Civic",
		sublabel: "Live NHTSA vPIC decode · Sedan",
	},
	{
		vin: "WBS33AZ05NFM00005",
		label: "2022 BMW M3",
		sublabel: "Live NHTSA vPIC decode · Sedan",
	},
	{
		vin: "WP0AB2A9XNS220006",
		label: "2022 Porsche 911",
		sublabel: "Live NHTSA vPIC decode · Coupe",
	},
];

/**
 * Live VIN Decoder client wrapper calling our server-side NHTSA vPIC function.
 */
export async function decodeVin(
	vin: string,
): Promise<
	{ ok: true; specs: DecodedVehicleSpecs } | { ok: false; error: string }
> {
	return decodeVinServerFn({ data: { vin } });
}
