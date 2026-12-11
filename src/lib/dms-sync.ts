import type {
	BodyStyle,
	Category,
	Drivetrain,
	FuelType,
	Gearbox,
	TitleStatus,
	VehicleStatus,
} from "#/types/vehicle";

/**
 * DMS Sync normalization, RFC-4180 CSV parser, and field-ownership conflict resolver (PRD FX-04).
 * Free/easy adapters (CSV upload, CSV URL pull, inbound webhook) ship ready out of the box;
 * named vendor DMS platforms are listed as options pending client selection.
 */

export const DMS_PROVIDERS = [
	"csv_upload",
	"csv_url",
	"webhook_push",
	"dealercenter",
	"frazer",
	"vauto",
	"homenet",
	"dealertrack_dms",
	"cdk",
	"reynolds",
	"tekion",
] as const;
export type DmsProvider = (typeof DMS_PROVIDERS)[number];

export interface DmsProviderMeta {
	id: DmsProvider;
	name: string;
	tier: "free" | "vendor";
	description: string;
}

export const DMS_PROVIDER_CATALOG: readonly DmsProviderMeta[] = [
	{
		id: "csv_upload",
		name: "CSV File Upload (Manual / Export)",
		tier: "free",
		description:
			"Upload any DMS or spreadsheet CSV export with auto-mapped headers and a dry-run diff preview.",
	},
	{
		id: "csv_url",
		name: "Scheduled CSV URL Pull",
		tier: "free",
		description:
			"Pull inventory automatically every 30 minutes from a published CSV URL (DMS export or Google Sheets).",
	},
	{
		id: "webhook_push",
		name: "Inbound Webhook API (HMAC Signed)",
		tier: "free",
		description:
			"Push vehicle creates/updates/sold events in real time from Zapier, Make, or any webhook-capable DMS.",
	},
	{
		id: "dealercenter",
		name: "DealerCenter",
		tier: "vendor",
		description:
			"Popular independent US dealer DMS (CSV export or partner feed).",
	},
	{
		id: "frazer",
		name: "Frazer",
		tier: "vendor",
		description:
			"Independent used car DMS (supports automated inventory uploads).",
	},
	{
		id: "vauto",
		name: "vAuto (Cox Automotive)",
		tier: "vendor",
		description: "Enterprise inventory & pricing management platform.",
	},
	{
		id: "homenet",
		name: "HomeNet Automotive",
		tier: "vendor",
		description: "Inventory merchandising & multi-channel syndication hub.",
	},
	{
		id: "dealertrack_dms",
		name: "Dealertrack DMS",
		tier: "vendor",
		description: "Full dealership accounting, desking & inventory DMS.",
	},
	{
		id: "cdk",
		name: "CDK Global",
		tier: "vendor",
		description: "Enterprise franchise/multi-rooftop DMS partner API.",
	},
	{
		id: "reynolds",
		name: "Reynolds & Reynolds",
		tier: "vendor",
		description: "Enterprise DMS partner integration.",
	},
	{
		id: "tekion",
		name: "Tekion",
		tier: "vendor",
		description: "Cloud-native automotive retail DMS with real-time webhooks.",
	},
] as const;

export interface DmsFieldOwnership {
	pricing: "dms_wins" | "ims_wins";
	status: "dms_wins" | "ims_wins";
	merchandising: "dms_wins" | "ims_wins" | "fill_if_empty";
}

export const DEFAULT_FIELD_OWNERSHIP: DmsFieldOwnership = {
	pricing: "dms_wins",
	status: "dms_wins",
	merchandising: "ims_wins",
};

export interface NormalizedDmsVehicle {
	externalId: string;
	vin: string;
	stock: string;
	year: number;
	make: string;
	model: string;
	trim: string;
	price: number;
	mileage: number;
	status: VehicleStatus;
	body: BodyStyle;
	category: Category;
	drivetrain: Drivetrain;
	transmission: string;
	gearbox: Gearbox;
	fuel: FuelType;
	exteriorColor: string;
	interiorColor: string;
	titleStatus: TitleStatus;
	description: string;
	acquisitionCost: number | null;
}

/** RFC-4180 CSV parser supporting quoted fields, embedded commas and escaped quotes. */
export function parseCsvText(raw: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let inQuotes = false;

	const text = raw.replace(/^\uFEFF/, "");
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (inQuotes) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					cell += '"';
					i++;
				} else {
					inQuotes = false;
				}
			} else {
				cell += ch;
			}
		} else if (ch === '"') {
			inQuotes = true;
		} else if (ch === ",") {
			row.push(cell.trim());
			cell = "";
		} else if (ch === "\n") {
			row.push(cell.trim());
			if (row.some((c) => c !== "")) rows.push(row);
			row = [];
			cell = "";
		} else if (ch !== "\r") {
			cell += ch;
		}
	}
	if (cell !== "" || row.length > 0) {
		row.push(cell.trim());
		if (row.some((c) => c !== "")) rows.push(row);
	}
	return rows;
}

function cleanInt(val: string | undefined): number {
	if (!val) return 0;
	const n = Number.parseInt(val.replace(/[^0-9-]/g, ""), 10);
	return Number.isFinite(n) && n >= 0 ? n : 0;
}

function normaliseStatus(raw: string | undefined): VehicleStatus {
	const s = (raw ?? "").trim().toLowerCase();
	if (s.includes("sold")) return "sold";
	if (s.includes("pend")) return "pending";
	if (s.includes("reserv") || s.includes("hold")) return "reserved";
	if (s.includes("soon") || s.includes("recon") || s.includes("transit")) {
		return "coming_soon";
	}
	return "available";
}

function normaliseBody(raw: string | undefined): BodyStyle {
	const s = (raw ?? "").trim().toLowerCase();
	if (s.includes("truck") || s.includes("pickup")) return "Pickup";
	if (s.includes("sedan")) return "Sedan";
	if (s.includes("coupe")) return "Coupe";
	if (s.includes("convert")) return "Convertible";
	if (s.includes("hatch")) return "Hatchback";
	if (s.includes("wagon")) return "Wagon";
	return "SUV";
}

function normaliseDrivetrain(raw: string | undefined): Drivetrain {
	const s = (raw ?? "").trim().toUpperCase();
	if (s.includes("4WD") || s.includes("4X4")) return "4WD";
	if (s.includes("RWD") || s.includes("REAR")) return "RWD";
	if (s.includes("FWD") || s.includes("FRONT")) return "FWD";
	return "AWD";
}

function normaliseFuel(raw: string | undefined): FuelType {
	const s = (raw ?? "").trim().toLowerCase();
	if (s.includes("elec") || s === "ev") return "Electric";
	if (s.includes("hybrid") || s.includes("phev")) return "Hybrid";
	if (s.includes("diesel")) return "Diesel";
	return "Gasoline";
}

function normaliseTitle(raw: string | undefined): TitleStatus {
	const s = (raw ?? "").trim().toLowerCase();
	if (s.includes("rebuilt")) return "Rebuilt";
	if (s.includes("salvage")) return "Salvage";
	if (s.includes("buyback") || s.includes("lemon")) return "Buyback";
	return "Clean";
}

/** Auto-detect and normalize DMS CSV rows into structured vehicle records. */
export function normalizeDmsCsvRows(
	rawCsv: string,
	customMap: Record<string, string> = {},
): { records: NormalizedDmsVehicle[]; errors: string[] } {
	const matrix = parseCsvText(rawCsv);
	if (matrix.length < 2) {
		return {
			records: [],
			errors: ["CSV must contain a header row and at least one vehicle row."],
		};
	}

	const headers = matrix[0].map((h) => h.trim().toLowerCase());
	const colIndex = (aliases: string[], customKey?: string): number => {
		if (customKey && customMap[customKey]) {
			const idx = headers.indexOf(customMap[customKey].toLowerCase());
			if (idx >= 0) return idx;
		}
		for (const a of aliases) {
			const idx = headers.indexOf(a);
			if (idx >= 0) return idx;
		}
		return -1;
	};

	const idx = {
		externalId: colIndex(
			["id", "external_id", "dms_id", "vehicle_id"],
			"externalId",
		),
		vin: colIndex(["vin", "vehicle_identification_number"], "vin"),
		stock: colIndex(
			["stock", "stocknumber", "stock_number", "stock #", "stock#"],
			"stock",
		),
		year: colIndex(["year", "model_year"], "year"),
		make: colIndex(["make", "brand"], "make"),
		model: colIndex(["model"], "model"),
		trim: colIndex(["trim", "series"], "trim"),
		price: colIndex(
			[
				"price",
				"internet_price",
				"internetprice",
				"asking_price",
				"retail_price",
			],
			"price",
		),
		mileage: colIndex(["mileage", "odometer", "miles"], "mileage"),
		status: colIndex(["status", "inventory_status"], "status"),
		body: colIndex(["body", "bodystyle", "body_style"], "body"),
		drivetrain: colIndex(["drivetrain", "drive_type", "drive"], "drivetrain"),
		transmission: colIndex(["transmission", "trans"], "transmission"),
		fuel: colIndex(["fuel", "fuel_type", "fueltype"], "fuel"),
		exteriorColor: colIndex(
			["exterior_color", "exteriorcolor", "color", "ext_color"],
			"exteriorColor",
		),
		interiorColor: colIndex(
			["interior_color", "interiorcolor", "int_color"],
			"interiorColor",
		),
		titleStatus: colIndex(
			["title_status", "titlestatus", "title"],
			"titleStatus",
		),
		description: colIndex(
			["description", "comments", "dealer_comments"],
			"description",
		),
		acquisitionCost: colIndex(
			["acquisition_cost", "cost", "unit_cost"],
			"acquisitionCost",
		),
	};

	const records: NormalizedDmsVehicle[] = [];
	const errors: string[] = [];

	for (let r = 1; r < matrix.length; r++) {
		const row = matrix[r];
		const get = (i: number) => (i >= 0 ? (row[i] ?? "").trim() : "");
		const vin = get(idx.vin).toUpperCase();
		const stock = get(idx.stock).toUpperCase();
		const year = cleanInt(get(idx.year));
		const make = get(idx.make);
		const model = get(idx.model);

		if ((!vin && !stock) || !year || !make || !model) {
			errors.push(
				`Row ${r + 1}: skipped (requires VIN or Stock plus Year, Make and Model).`,
			);
			continue;
		}

		const body = normaliseBody(get(idx.body));
		const transmission = get(idx.transmission) || "Automatic";
		const gearbox: Gearbox = transmission.toLowerCase().includes("man")
			? "Manual"
			: "Automatic";
		const category: Category =
			body === "Pickup" ? "truck" : body === "SUV" ? "suv" : "premium";
		const costRaw = get(idx.acquisitionCost);

		records.push({
			externalId: get(idx.externalId) || vin || stock,
			vin,
			stock,
			year,
			make,
			model,
			trim: get(idx.trim),
			price: cleanInt(get(idx.price)),
			mileage: cleanInt(get(idx.mileage)),
			status: normaliseStatus(get(idx.status)),
			body,
			category,
			drivetrain: normaliseDrivetrain(get(idx.drivetrain)),
			transmission,
			gearbox,
			fuel: normaliseFuel(get(idx.fuel)),
			exteriorColor: get(idx.exteriorColor) || "Unspecified",
			interiorColor: get(idx.interiorColor) || "Unspecified",
			titleStatus: normaliseTitle(get(idx.titleStatus)),
			description: get(idx.description),
			acquisitionCost: costRaw ? cleanInt(costRaw) : null,
		});
	}

	return { records, errors };
}

/**
 * Compute safe field updates respecting field-ownership rules and online reservation locks.
 * Never overwrites an active online `reserved` status unless DMS explicitly marks `sold`.
 */
export function planVehicleDmsMerge(
	existing: {
		price: number;
		mileage: number;
		status: string;
		description: string;
		acquisitionCost: number | null;
	},
	incoming: NormalizedDmsVehicle,
	ownership: DmsFieldOwnership,
): {
	patch: Partial<{
		price: number;
		previousPrice: number;
		mileage: number;
		status: VehicleStatus;
		description: string;
		acquisitionCost: number | null;
	}>;
	changes: string[];
	conflict?: string;
} {
	const patch: Partial<{
		price: number;
		previousPrice: number;
		mileage: number;
		status: VehicleStatus;
		description: string;
		acquisitionCost: number | null;
	}> = {};
	const changes: string[] = [];
	let conflict: string | undefined;

	if (incoming.mileage > 0 && incoming.mileage !== existing.mileage) {
		patch.mileage = incoming.mileage;
		changes.push(`mileage ${existing.mileage} → ${incoming.mileage}`);
	}

	if (
		ownership.pricing === "dms_wins" &&
		incoming.price > 0 &&
		incoming.price !== existing.price
	) {
		patch.previousPrice = existing.price;
		patch.price = incoming.price;
		changes.push(`price $${existing.price} → $${incoming.price}`);
	}

	if (
		ownership.pricing === "dms_wins" &&
		incoming.acquisitionCost !== null &&
		incoming.acquisitionCost !== existing.acquisitionCost
	) {
		patch.acquisitionCost = incoming.acquisitionCost;
		changes.push(`cost updated`);
	}

	if (ownership.status === "dms_wins" && incoming.status !== existing.status) {
		if (existing.status === "reserved" && incoming.status !== "sold") {
			conflict = `Protected active online reservation (DMS sent "${incoming.status}")`;
		} else {
			patch.status = incoming.status;
			changes.push(`status ${existing.status} → ${incoming.status}`);
		}
	}

	if (incoming.description) {
		if (
			ownership.merchandising === "dms_wins" &&
			incoming.description !== existing.description
		) {
			patch.description = incoming.description;
			changes.push("description updated");
		} else if (
			ownership.merchandising === "fill_if_empty" &&
			!existing.description.trim()
		) {
			patch.description = incoming.description;
			changes.push("description filled");
		}
	}

	return { patch, changes, conflict };
}
