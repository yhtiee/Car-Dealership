import type { DecodedVehicleSpecs } from "#/types/admin";
import type {
	BodyStyle,
	Category,
	Drivetrain,
	FuelType,
	Gearbox,
} from "#/types/vehicle";

const MAKE_CANONICAL: Record<string, string> = {
	BMW: "BMW",
	GMC: "GMC",
	MINI: "MINI",
	RAM: "Ram",
	FIAT: "FIAT",
	"MERCEDES-BENZ": "Mercedes-Benz",
	"LAND ROVER": "Land Rover",
	"ALFA ROMEO": "Alfa Romeo",
	"ASTON MARTIN": "Aston Martin",
	"ROLLS-ROYCE": "Rolls-Royce",
};

const LUXURY_MAKES = new Set([
	"Porsche",
	"Mercedes-Benz",
	"Land Rover",
	"Jaguar",
	"Maserati",
	"Aston Martin",
	"Bentley",
	"Ferrari",
	"Lamborghini",
	"Rolls-Royce",
	"McLaren",
]);

const PREMIUM_MAKES = new Set([
	"BMW",
	"Audi",
	"Lexus",
	"Tesla",
	"Acura",
	"Infiniti",
	"Volvo",
	"Cadillac",
	"Lincoln",
	"Genesis",
	"Rivian",
	"Lucid",
	"Alfa Romeo",
]);

function clean(val?: string | null): string | undefined {
	const t = val?.trim();
	if (!t || t.toLowerCase() === "not applicable") return undefined;
	return t;
}

export function normaliseMakeName(raw?: string): string | undefined {
	const val = clean(raw);
	if (!val) return undefined;
	const upper = val.toUpperCase();
	if (MAKE_CANONICAL[upper]) return MAKE_CANONICAL[upper];
	return val.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function mapBodyStyle(bodyClass?: string): BodyStyle | undefined {
	const b = clean(bodyClass)?.toLowerCase();
	if (!b) return undefined;
	if (b.includes("pickup") || b.includes("truck")) return "Pickup";
	if (
		b.includes("suv") ||
		b.includes("sport utility") ||
		b.includes("multipurpose") ||
		b.includes("crossover")
	) {
		return "SUV";
	}
	if (
		b.includes("convertible") ||
		b.includes("cabriolet") ||
		b.includes("roadster")
	) {
		return "Convertible";
	}
	if (b.includes("coupe")) return "Coupe";
	if (b.includes("hatchback") || b.includes("liftback")) return "Hatchback";
	if (b.includes("wagon")) return "Wagon";
	if (b.includes("sedan") || b.includes("saloon")) return "Sedan";
	return undefined;
}

export function inferCategory(
	body?: BodyStyle,
	make?: string,
	year?: number,
): Category {
	if (year && year <= 1989) return "classic";
	if (make && LUXURY_MAKES.has(make)) return "luxury";
	if (body === "Pickup") return "truck";
	if (body === "SUV") return "suv";
	if (make && PREMIUM_MAKES.has(make)) return "premium";
	return "economy";
}

export function mapDrivetrain(driveType?: string): Drivetrain | undefined {
	const d = clean(driveType)?.toLowerCase();
	if (!d) return undefined;
	if (d.includes("awd") || d.includes("all-wheel") || d.includes("all wheel")) {
		return "AWD";
	}
	if (d.includes("4wd") || d.includes("4x4") || d.includes("4-wheel")) {
		return "4WD";
	}
	if (
		d.includes("rwd") ||
		d.includes("rear-wheel") ||
		d.includes("rear wheel")
	) {
		return "RWD";
	}
	if (
		d.includes("fwd") ||
		d.includes("front-wheel") ||
		d.includes("front wheel")
	) {
		return "FWD";
	}
	return undefined;
}

export function mapFuelType(
	fuelPrimary?: string,
	electrification?: string,
	fuelSecondary?: string,
): FuelType | undefined {
	const p = clean(fuelPrimary)?.toLowerCase() ?? "";
	const e = clean(electrification)?.toLowerCase() ?? "";
	const s = clean(fuelSecondary)?.toLowerCase() ?? "";

	if (e.includes("bev") || e.includes("battery electric") || p === "electric") {
		return "Electric";
	}
	if (
		e.includes("hybrid") ||
		e.includes("phev") ||
		e.includes("hev") ||
		p.includes("hybrid") ||
		(p.includes("gasoline") && s.includes("electric"))
	) {
		return "Hybrid";
	}
	if (p.includes("diesel")) return "Diesel";
	if (
		p.includes("gasoline") ||
		p.includes("flexible fuel") ||
		p.includes("ethanol")
	) {
		return "Gasoline";
	}
	return undefined;
}

export function mapTransmission(
	style?: string,
	speeds?: string,
	fuel?: FuelType,
): { transmission?: string; gearbox?: Gearbox } {
	if (fuel === "Electric") {
		return { transmission: "Single-speed direct drive", gearbox: "Automatic" };
	}
	const st = clean(style);
	const sp = clean(speeds);
	const lower = st?.toLowerCase() ?? "";

	if (lower.includes("manual")) {
		return {
			transmission: sp ? `${sp}-speed manual` : "Manual",
			gearbox: "Manual",
		};
	}
	if (lower.includes("cvt") || lower.includes("continuously variable")) {
		return { transmission: "CVT automatic", gearbox: "Automatic" };
	}
	if (lower.includes("dual-clutch") || lower.includes("dct")) {
		return {
			transmission: sp ? `${sp}-speed dual-clutch` : "Dual-clutch automatic",
			gearbox: "Automatic",
		};
	}
	if (st || sp) {
		return {
			transmission: sp ? `${sp}-speed automatic` : st,
			gearbox: "Automatic",
		};
	}
	return {};
}

export function buildEngineSummary(
	r: Record<string, string>,
	fuel?: FuelType,
): string | undefined {
	if (fuel === "Electric") {
		const hp = clean(r.EngineHP);
		return hp
			? `Electric motor (${Math.round(Number(hp))} hp)`
			: "Electric drive";
	}
	const dispRaw = clean(r.DisplacementL);
	const disp =
		dispRaw && !Number.isNaN(Number(dispRaw))
			? `${Number(dispRaw).toFixed(1)}L`
			: undefined;
	const turbo = clean(r.Turbo)?.toLowerCase() === "yes" ? "turbo" : undefined;
	const cyl = clean(r.EngineCylinders);
	const cfg = clean(r.EngineConfiguration)?.toLowerCase();

	let cylLabel: string | undefined;
	if (cyl) {
		if (cfg?.includes("v-shaped")) cylLabel = `V${cyl}`;
		else if (cfg?.includes("in-line") || cfg?.includes("inline")) {
			cylLabel = cyl === "4" ? "4-cyl" : `inline-${cyl}`;
		} else if (cfg?.includes("flat") || cfg?.includes("horizontally")) {
			cylLabel = `flat-${cyl}`;
		} else {
			cylLabel = `${cyl}-cyl`;
		}
	}

	const parts = [
		disp,
		turbo,
		cylLabel,
		fuel === "Hybrid" ? "Hybrid" : fuel === "Diesel" ? "Diesel" : undefined,
	].filter(Boolean);

	if (parts.length === 0) return undefined;
	const hp = clean(r.EngineHP);
	const base = parts.join(" ");
	return hp && !Number.isNaN(Number(hp))
		? `${base} (${Math.round(Number(hp))} hp)`
		: base;
}

/** Map a raw NHTSA vPIC DecodeVinValuesExtended row to Auto Royal's DecodedVehicleSpecs. */
export function mapNhtsaResult(
	vin: string,
	raw: Record<string, string>,
): DecodedVehicleSpecs | null {
	const make = normaliseMakeName(raw.Make);
	const model = clean(raw.Model);
	const yearNum = Number(clean(raw.ModelYear));
	const year =
		Number.isInteger(yearNum) && yearNum >= 1920 && yearNum <= 2035
			? yearNum
			: undefined;

	// If NHTSA returned neither Make nor Model, treat as undecodable
	if (!make && !model) return null;

	const trim = clean(raw.Trim) || clean(raw.Series) || clean(raw.Trim2);
	const body = mapBodyStyle(raw.BodyClass);
	const category = inferCategory(body, make, year);
	const drivetrain = mapDrivetrain(raw.DriveType);
	const fuel = mapFuelType(
		raw.FuelTypePrimary,
		raw.ElectrificationLevel,
		raw.FuelTypeSecondary,
	);
	const { transmission, gearbox } = mapTransmission(
		raw.TransmissionStyle,
		raw.TransmissionSpeeds,
		fuel,
	);
	const engine = buildEngineSummary(raw, fuel);

	// Compact raw snapshot (keep non-empty fields only)
	const compactRaw: Record<string, string> = {};
	for (const [k, v] of Object.entries(raw)) {
		const c = clean(v);
		if (c) compactRaw[k] = c;
	}

	const errorCode = clean(raw.ErrorCode);
	const warningText =
		errorCode && errorCode !== "0" ? clean(raw.ErrorText) : undefined;

	return {
		vin,
		year,
		make,
		model,
		trim,
		body,
		category,
		drivetrain,
		transmission,
		gearbox,
		fuel,
		engine,
		provider: "NHTSA vPIC API (Live)",
		matchedSample: false,
		decoderRaw: compactRaw,
		warningText,
	};
}
