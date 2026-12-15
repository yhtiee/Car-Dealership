import type { AnalyticsSnapshot } from "#/lib/admin/analytics";
import { firstResponseMinutes } from "#/lib/crm/follow-ups";
import { photoUrl } from "#/lib/images";
import { LEAD_LABELS, LEAD_TYPES, type LeadType } from "#/lib/leads";
import type { AdminVehicle, AuditLogEntry, BackupRecord } from "#/types/admin";
import {
	type AdminLead,
	APPOINTMENT_STATUS_LABELS,
	type AppointmentStatus,
	LEAD_STATUS_LABELS,
} from "#/types/lead";

export type CsvScope = "all" | "active" | "sold" | "drafts" | "archived";
export type CsvPreset = "standard" | "full" | "pricing";

export interface FullBackupPayload {
	schemaVersion: 1;
	exportedAt: string;
	exportedBy: string;
	dealership: string;
	vehicles: AdminVehicle[];
	auditLog: AuditLogEntry[];
	backupHistory: BackupRecord[];
}

/** RFC-4180 CSV cell escaping with formula injection protection. */
export function escapeCsvCell(value: unknown): string {
	if (value === null || value === undefined) return "";
	let str = String(value);
	// Neutralize spreadsheet formula prefixes (=, +, -, @) if unquoted raw user text
	if (/^[=+\-@]/.test(str)) {
		str = `'${str}`;
	}
	if (/[",\r\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

export function filterVehiclesByScope(
	vehicles: AdminVehicle[],
	scope: CsvScope,
): AdminVehicle[] {
	switch (scope) {
		case "active":
			return vehicles.filter(
				(v) => !v.archived && v.published && v.status !== "sold",
			);
		case "sold":
			return vehicles.filter((v) => !v.archived && v.status === "sold");
		case "drafts":
			return vehicles.filter((v) => !v.archived && !v.published);
		case "archived":
			return vehicles.filter((v) => v.archived);
		default:
			return vehicles;
	}
}

export function buildInventoryCsv(
	vehicles: AdminVehicle[],
	scope: CsvScope = "all",
	preset: CsvPreset = "standard",
): { csv: string; rowCount: number } {
	const rows = filterVehiclesByScope(vehicles, scope);

	const standardHeaders = [
		"Stock",
		"VIN",
		"Year",
		"Make",
		"Model",
		"Trim",
		"Status",
		"Published",
		"Archived",
		"Price",
		"Was Price",
		"Call For Price",
		"Mileage",
		"Body",
		"Category",
		"Drivetrain",
		"Transmission",
		"Fuel",
		"Engine",
		"Exterior Color",
		"Interior Color",
		"Title Status",
		"Featured Order",
		"Listed At",
		"Photo Count",
		"Cover Photo URL",
	];

	const pricingHeaders = [
		"Stock",
		"VIN",
		"Title",
		"Status",
		"Price",
		"Was Price",
		"Call For Price",
		"Sold Price",
		"Sold At",
		"Acquisition Cost",
		"Listed At",
	];

	const fullHeaders = [
		...standardHeaders,
		"Description",
		"Disclosures",
		"Sold At",
		"Sold Price",
		"Acquisition Cost",
		"Acquisition Source",
		"Internal Notes",
		"Updated At",
	];

	const headers =
		preset === "pricing"
			? pricingHeaders
			: preset === "full"
				? fullHeaders
				: standardHeaders;

	const coverUrlFor = (v: AdminVehicle): string => {
		const first = v.media.find((m) => m.kind === "photo");
		if (first?.photoKey) return photoUrl(first.photoKey, 1200);
		if (
			first?.url &&
			!first.url.startsWith("data:") &&
			!first.url.startsWith("blob:")
		) {
			return first.url;
		}
		if (v.photos[0]) return photoUrl(v.photos[0], 1200);
		return "";
	};

	const lines: string[] = [headers.map(escapeCsvCell).join(",")];

	for (const v of rows) {
		const photoCount =
			v.media.filter((m) => m.kind === "photo").length || v.photos.length;
		if (preset === "pricing") {
			lines.push(
				[
					v.stock,
					v.vin,
					v.fullTitle,
					v.status,
					v.price,
					v.previousPrice ?? "",
					v.callForPrice ? "Yes" : "No",
					v.soldPrice ?? "",
					v.soldAt ?? "",
					v.acquisitionCost ?? "",
					v.listedAt,
				]
					.map(escapeCsvCell)
					.join(","),
			);
			continue;
		}

		const base = [
			v.stock,
			v.vin,
			v.year,
			v.make,
			v.model,
			v.trim,
			v.status,
			v.published ? "Yes" : "No",
			v.archived ? "Yes" : "No",
			v.price,
			v.previousPrice ?? "",
			v.callForPrice ? "Yes" : "No",
			v.mileage,
			v.body,
			v.category,
			v.drivetrain,
			v.transmission,
			v.fuel,
			v.engine,
			v.exteriorColor,
			v.interiorColor,
			v.titleStatus,
			v.featuredOrder ?? "",
			v.listedAt,
			photoCount,
			coverUrlFor(v),
		];

		if (preset === "full") {
			base.push(
				v.description,
				[...v.disclosures, v.customDisclosure].filter(Boolean).join("; "),
				v.soldAt ?? "",
				v.soldPrice ?? "",
				v.acquisitionCost ?? "",
				v.acquisitionSource,
				v.internalNotes,
				v.updatedAt,
			);
		}

		lines.push(base.map(escapeCsvCell).join(","));
	}

	// Prepend UTF-8 BOM so Microsoft Excel opens UTF-8 characters cleanly
	return { csv: `\uFEFF${lines.join("\r\n")}`, rowCount: rows.length };
}

/** One answer from a lead's detail sections, e.g. "Preferred date". */
function leadDetail(lead: AdminLead, label: string): string {
	for (const section of lead.details)
		for (const row of section.rows) if (row.label === label) return row.value;
	return "";
}

/**
 * Leads as CSV for a CRM import or a spreadsheet (PRD LD-07).
 * Exports exactly the rows given (the admin passes its filtered list).
 */
export function buildLeadsCsv(leads: AdminLead[]): string {
	const headers = [
		"Received",
		"Reference",
		"Type",
		"Status",
		"Name",
		"Email",
		"Phone",
		"Prefers",
		"Texts OK",
		"Marketing email OK",
		"Marketing texts OK",
		"Vehicle",
		"Stock",
		"VIN",
		"Price at enquiry",
		"Vehicle URL",
		"Preferred date",
		"Preferred time",
		"Offer",
		"Message",
		"Other details",
		"Source page",
		"Referrer",
		"UTM",
		"Device",
		"Internal notes",
		"Next follow-up",
		"Follow-up note",
		"Appointment",
		"Appointment status",
		"Lost reason",
		"Sold vehicle ID",
		"First response (min)",
	];
	const lines = [headers.map(escapeCsvCell).join(",")];
	for (const l of leads) {
		const typeLabel = (LEAD_TYPES as readonly string[]).includes(l.type)
			? LEAD_LABELS[l.type as LeadType]
			: l.type;
		const shown = new Set(["Preferred date", "Preferred time", "Offer"]);
		const other = l.details
			.flatMap((sec) => [
				...(sec.headline ? [`${sec.title}: ${sec.headline}`] : []),
				...sec.rows
					.filter((r) => !shown.has(r.label))
					.map((r) => `${r.label}: ${r.value}`),
				...(sec.tags.length
					? [`${sec.tagsLabel ?? "Notes"}: ${sec.tags.join(", ")}`]
					: []),
			])
			.join("; ");
		lines.push(
			[
				l.createdAt,
				l.reference,
				typeLabel,
				LEAD_STATUS_LABELS[l.status],
				l.name,
				l.email,
				l.phone,
				l.contactPreference,
				l.smsConsent ? "Yes" : "No",
				l.marketingEmailConsent && !l.marketingOptedOutAt ? "Yes" : "No",
				l.marketingSmsConsent && !l.marketingOptedOutAt ? "Yes" : "No",
				l.vehicle?.title ?? "",
				l.vehicle?.stock ?? "",
				l.vehicle?.vin ?? "",
				l.vehicle?.price ?? "",
				l.vehicle?.url ?? "",
				leadDetail(l, "Preferred date"),
				leadDetail(l, "Preferred time"),
				leadDetail(l, "Offer"),
				l.message,
				other,
				l.sourceUrl,
				l.referrer,
				Object.entries(l.utm)
					.map(([k, v]) => `${k}=${v}`)
					.join("&"),
				l.deviceType,
				l.internalNotes,
				l.nextFollowUpAt,
				l.followUpNote,
				l.appointmentAt,
				l.appointmentStatus
					? APPOINTMENT_STATUS_LABELS[l.appointmentStatus as AppointmentStatus]
					: "",
				l.lostReason,
				l.soldVehicleId ?? "",
				firstResponseMinutes(l) ?? "",
			]
				.map(escapeCsvCell)
				.join(","),
		);
	}
	return `﻿${lines.join("\r\n")}`;
}

export function buildAnalyticsCsv(snapshot: AnalyticsSnapshot): string {
	const lines: string[] = [
		["Metric", "Value"].map(escapeCsvCell).join(","),
		["Timeframe", snapshot.timeframe.toUpperCase()]
			.map(escapeCsvCell)
			.join(","),
		["Active Vehicles", snapshot.activeCount].map(escapeCsvCell).join(","),
		["Total Active Value (USD)", snapshot.totalActiveValue]
			.map(escapeCsvCell)
			.join(","),
		["Average Asking Price (USD)", snapshot.avgAskingPrice]
			.map(escapeCsvCell)
			.join(","),
		["Average Days on Lot", snapshot.avgDaysOnLot].map(escapeCsvCell).join(","),
		["Aging > 60 Days", snapshot.agingOver60Count].map(escapeCsvCell).join(","),
		["Units Sold (Period)", snapshot.soldCount].map(escapeCsvCell).join(","),
		["Sold Volume (USD)", snapshot.soldRevenue].map(escapeCsvCell).join(","),
		["VDP Views", snapshot.totalViews].map(escapeCsvCell).join(","),
		["Customer Inquiries", snapshot.totalInquiries]
			.map(escapeCsvCell)
			.join(","),
		["Conversion Rate (%)", snapshot.conversionRate]
			.map(escapeCsvCell)
			.join(","),
		"",
		["Category", "Active Units", "Total Value (USD)"]
			.map(escapeCsvCell)
			.join(","),
		...snapshot.categoryBreakdown.map((c) =>
			[c.label, c.count, c.value].map(escapeCsvCell).join(","),
		),
	];
	return `\uFEFF${lines.join("\r\n")}`;
}

export function serializeBackup(payload: FullBackupPayload): string {
	return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(
	raw: string,
): { ok: true; data: FullBackupPayload } | { ok: false; error: string } {
	try {
		const parsed = JSON.parse(raw) as Partial<FullBackupPayload>;
		if (
			!parsed ||
			parsed.schemaVersion !== 1 ||
			!Array.isArray(parsed.vehicles)
		) {
			return {
				ok: false,
				error:
					"Unrecognized backup file format. Select an Auto Royal JSON backup file.",
			};
		}
		for (const v of parsed.vehicles) {
			if (
				typeof v !== "object" ||
				v === null ||
				typeof v.id !== "number" ||
				typeof v.make !== "string" ||
				typeof v.model !== "string"
			) {
				return {
					ok: false,
					error: "Backup file contains malformed vehicle records.",
				};
			}
		}
		return {
			ok: true,
			data: {
				schemaVersion: 1,
				exportedAt: parsed.exportedAt ?? new Date().toISOString(),
				exportedBy: parsed.exportedBy ?? "Unknown",
				dealership: parsed.dealership ?? "Auto Royal LLC",
				vehicles: parsed.vehicles,
				auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
				backupHistory: Array.isArray(parsed.backupHistory)
					? parsed.backupHistory
					: [],
			},
		};
	} catch {
		return {
			ok: false,
			error: "Could not parse JSON file. Ensure the file is a valid backup.",
		};
	}
}

export function triggerBrowserDownload(
	content: string,
	filename: string,
	mimeType: string,
): void {
	if (typeof window === "undefined") return;
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function timestampSlug(date = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
