import type { AdminRole, Permission } from "#/lib/admin/permissions";
import type { PhotoKey } from "#/lib/images";
import type {
	BodyStyle,
	Category,
	Drivetrain,
	FuelType,
	Gearbox,
	PromoType,
	TitleStatus,
	Vehicle,
	VehicleStatus,
	WarrantyType,
} from "#/types/vehicle";

export type MediaKind = "photo" | "video";

export interface AdminMediaItem {
	id: string;
	kind: MediaKind;
	/** Seed photo key when originating from Unsplash placeholder inventory. */
	photoKey?: PhotoKey;
	/** Supabase Storage object path (vehicles/...) for uploaded media cleanup. */
	storagePath?: string;
	/** IndexedDB blob key (legacy fallback). */
	blobId?: string;
	/** Direct image/video URL, object URL, or Supabase Storage public CDN URL. */
	url?: string;
	/** Optional video link (YouTube/Vimeo) when kind === "video" and not uploaded as a file. */
	externalVideoUrl?: string;
	name: string;
	mimeType?: string;
	sizeBytes?: number;
	width?: number;
	height?: number;
	addedAt: string;
}

export interface PriceHistoryEntry {
	id: string;
	date: string;
	previousPrice: number | null;
	newPrice: number;
	changedBy: string;
	note?: string;
}

export interface AdminVehicle extends Vehicle {
	/** Custom cover image URL (used on storefront & admin when first photo is uploaded). */
	coverImageUrl?: string;
	/** Rich/formatted text description shown on the vehicle page. */
	description: string;
	/** Disclosure tags + optional custom disclosure statement. */
	disclosures: string[];
	customDisclosure: string;
	/** Optional per-vehicle authorized history report URL (e.g. CARFAX ar20 link), overriding dealer template. */
	historyReportUrl?: string;
	/** Ordered photos & videos. First photo is the cover image. */
	media: AdminMediaItem[];
	/** Optional prior price for "Was $X" display. */
	previousPrice: number | null;
	callForPrice: boolean;
	showPaymentEstimate: boolean;
	priceHistory: PriceHistoryEntry[];
	/** False = Draft (not visible on public storefront). */
	published: boolean;
	/** True = Archived (removed from active and sold working lists). */
	archived: boolean;
	soldAt: string | null;
	soldPrice: number | null;
	/** Internal-only dealer fields (never shown publicly). */
	acquisitionCost: number | null;
	acquisitionSource: string;
	internalNotes: string;
	/** True when VIN check-digit validation was intentionally overridden (pre-1981 classics). */
	classicVinOverride?: boolean;
	/** Field names last auto-filled by the VIN decoder (cleared once manually edited). */
	decodedFields?: string[];
	updatedAt: string;
}

export interface AdminSession {
	userId: string;
	email: string;
	name: string;
	role: AdminRole;
	permissions: Permission[];
	allLocations: boolean;
	locationIds: string[];
	authenticatedAt: string;
	lastActivityAt: string;
	trustedDevice: boolean;
	sessionTimeoutMinutes: number;
}

export type AuditAction =
	| "login"
	| "logout"
	| "profile_updated"
	| "password_changed"
	| "mfa_updated"
	| "vehicle_created"
	| "vehicle_updated"
	| "price_changed"
	| "status_changed"
	| "featured_changed"
	| "promotion_expired"
	| "vehicle_archived"
	| "vehicle_restored"
	| "vehicle_deleted"
	| "inventory_exported"
	| "backup_created"
	| "backup_restored"
	| "lead_updated"
	| "lead_marked_spam"
	| "lead_released_from_spam"
	| "spam_lead_deleted"
	| "spam_leads_purged"
	| "spam_settings_updated"
	| "crm_templates_updated"
	| "location_created"
	| "location_updated"
	| "location_deactivated"
	| "vehicles_transferred"
	| "staff_invited"
	| "staff_invite_revoked"
	| "staff_updated"
	| "staff_deactivated"
	| "staff_reactivated"
	| "lead_assigned"
	| "reservation_policy_updated"
	| "reservation_extended"
	| "reservation_converted"
	| "reservation_refunded"
	| "financing_provider_saved"
	| "financing_compliance_signed"
	| "financing_provider_toggled"
	| "feed_saved"
	| "feed_token_rotated"
	| "dms_connection_saved"
	| "dms_sync_completed"
	| "blog_post_created"
	| "blog_post_updated"
	| "blog_post_published"
	| "blog_post_unpublished"
	| "blog_post_deleted"
	| "blog_media_deleted";

export interface AuditLogEntry {
	id: string;
	timestamp: string;
	actor: string;
	action: AuditAction;
	vehicleId?: number;
	vehicleTitle?: string;
	summary: string;
}

export interface BackupRecord {
	id: string;
	timestamp: string;
	type: "csv_export" | "json_backup" | "json_restore" | "auto_snapshot";
	scope: string;
	recordCount: number;
	actor: string;
	filename: string;
}

export interface VehicleRecallSummary {
	campaignNumber: string;
	component: string;
	summary: string;
}

export interface DecodedVehicleSpecs {
	vin: string;
	year?: number;
	make?: string;
	model?: string;
	trim?: string;
	body?: BodyStyle;
	category?: Category;
	drivetrain?: Drivetrain;
	transmission?: string;
	gearbox?: Gearbox;
	fuel?: FuelType;
	engine?: string;
	economy?: string;
	provider: string;
	matchedSample: boolean;
	decoderRaw?: Record<string, string>;
	openRecalls?: VehicleRecallSummary[];
	warningText?: string;
}

export interface VehicleDraftInput {
	vin: string;
	classicVinOverride?: boolean;
	stock: string;
	/** Dealership lot UUID; omitted defaults to the primary location. */
	locationId?: string;
	year: number;
	make: string;
	model: string;
	trim: string;
	price: number;
	previousPrice: number | null;
	callForPrice: boolean;
	showPaymentEstimate: boolean;
	mileage: number;
	body: BodyStyle;
	category: Category;
	drivetrain: Drivetrain;
	transmission: string;
	gearbox: Gearbox;
	fuel: FuelType;
	engine: string;
	economy: string;
	exteriorColor: string;
	interiorColor: string;
	titleStatus: TitleStatus;
	status: VehicleStatus;
	featuredOrder: number | null;
	published: boolean;
	highlights: string[];
	description: string;
	disclosures: string[];
	customDisclosure: string;
	historyReportUrl?: string;
	warrantyType: WarrantyType;
	warrantyDetails: string;
	buyersGuideUrl: string;
	promoLabel: string;
	promoConditions: string;
	/** ISO timestamp; null = no promotion. */
	promoExpiresAt: string | null;
	promoType: PromoType;
	/** Dollars ($ off) or whole percent (% off); null for text-only offers. */
	promoAmount: number | null;
	/** ISO timestamp; null = live as soon as it is saved. */
	promoStartsAt: string | null;
	/** Show in the homepage Featured row while the promotion is live. */
	promoFeatured: boolean;
	features: Record<string, string[]>;
	media: AdminMediaItem[];
	acquisitionCost: number | null;
	acquisitionSource: string;
	internalNotes: string;
	decodedFields?: string[];
	decoderRaw?: Record<string, unknown> | null;
}

export const DISCLOSURE_PRESETS = [
	"Rebuilt / Salvage History",
	"Prior Accident Reported",
	"Mileage Not Actual (TMU)",
	"Out-of-State Title",
	"Manufacturer Buyback",
] as const;

export const FEATURE_GROUPS: Record<string, string[]> = {
	Safety: [
		"Backup camera",
		"Blind-spot monitoring",
		"Adaptive cruise control",
		"Lane keeping assist",
		"Automatic emergency braking",
		"Parking sensors",
	],
	Interior: [
		"Heated front seats",
		"Leather upholstery",
		"Power driver seat",
		"Dual-zone climate control",
		"Sunroof / Moonroof",
		"Keyless entry & push start",
	],
	Technology: [
		"Apple CarPlay & Android Auto",
		"Bluetooth audio",
		"Navigation system",
		"Premium sound system",
		"Wireless charging",
		"Remote start",
	],
	Exterior: [
		"LED headlights",
		"Alloy wheels",
		"Power liftgate",
		"Tow package",
		"Roof rails",
		"Tinted glass",
	],
};

export const STATUS_OPTIONS: {
	value: VehicleStatus;
	label: string;
	shortLabel: string;
	publicRule: string;
}[] = [
	{
		value: "available",
		label: "Available",
		shortLabel: "Available",
		publicRule: "Visible on storefront and eligible for homepage featuring.",
	},
	{
		value: "coming_soon",
		label: "Coming Soon",
		shortLabel: "Coming Soon",
		publicRule: "Visible with a 'Coming soon' badge while in reconditioning.",
	},
	{
		value: "reserved",
		label: "Reserved",
		shortLabel: "Reserved",
		publicRule: "Visible with a 'Reserved' badge while held by deposit.",
	},
	{
		value: "pending",
		label: "Sale Pending",
		shortLabel: "Sale Pending",
		publicRule: "Visible with a 'Sale pending' badge during paperwork/funding.",
	},
	{
		value: "sold",
		label: "Sold",
		shortLabel: "Sold",
		publicRule:
			"Removed from active inventory and homepage lineup immediately.",
	},
];
