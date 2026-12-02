import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import { SEED_VEHICLES } from "#/data/inventory.seed";
import { getAdminSession } from "#/lib/admin/auth";
import {
	buildInventoryCsv,
	type CsvPreset,
	type CsvScope,
	type FullBackupPayload,
	parseBackupJson,
	serializeBackup,
	timestampSlug,
	triggerBrowserDownload,
} from "#/lib/admin/export";
import {
	ADMIN_INVENTORY_STORAGE_KEY,
	ADMIN_SYNC_EVENT,
} from "#/lib/admin/home-sync";
import { slugify } from "#/lib/format";
import { type PhotoKey, photoUrl } from "#/lib/images";
import type {
	AdminMediaItem,
	AdminVehicle,
	AuditAction,
	AuditLogEntry,
	BackupRecord,
	VehicleDraftInput,
} from "#/types/admin";
import {
	isPublicCategory,
	type Vehicle,
	type VehicleStatus,
} from "#/types/vehicle";

interface PersistedAdminState {
	version: 1;
	vehicles: AdminVehicle[];
	auditLog: AuditLogEntry[];
	backupHistory: BackupRecord[];
}

function makeId(prefix: string): string {
	return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function defaultDescription(v: Vehicle): string {
	const highlights = v.highlights.length ? `${v.highlights.join(", ")}. ` : "";
	return `${v.fullTitle} finished in ${v.exteriorColor} over ${v.interiorColor}. Powered by a ${v.engine} paired with ${v.transmission} (${v.drivetrain}). ${highlights}Inspected and ready for delivery at Auto Royal in Everett, WA.`;
}

function hydrateSeedVehicle(v: Vehicle): AdminVehicle {
	const media: AdminMediaItem[] = v.photos.map((key, idx) => ({
		id: `seed-${v.id}-${idx}`,
		kind: "photo",
		photoKey: key,
		url: photoUrl(key, 1200),
		name: `${v.stock}-${idx + 1}.jpg`,
		addedAt: v.listedAt,
	}));

	return {
		...v,
		featuredOrder: isPublicCategory(v.category) ? v.featuredOrder : null,
		description: defaultDescription(v),
		disclosures: v.titleStatus === "Clean" ? [] : [`${v.titleStatus} Title`],
		customDisclosure: "",
		media,
		previousPrice: null,
		callForPrice: false,
		showPaymentEstimate: true,
		priceHistory: [
			{
				id: `ph-init-${v.id}`,
				date: v.listedAt,
				previousPrice: null,
				newPrice: v.price,
				changedBy: "System Seed",
				note: "Initial listing price",
			},
		],
		published: true,
		archived: false,
		soldAt: v.status === "sold" ? v.listedAt : null,
		soldPrice: v.status === "sold" ? v.price : null,
		acquisitionCost: Math.round(v.price * 0.78),
		acquisitionSource: "Dealer Auction",
		internalNotes: "",
		updatedAt: v.listedAt,
	};
}

export function createInitialAdminState(): PersistedAdminState {
	const vehicles = SEED_VEHICLES.map(hydrateSeedVehicle);
	const nowIso = new Date().toISOString();
	return {
		version: 1,
		vehicles,
		auditLog: [
			{
				id: "audit-seed-1",
				timestamp: nowIso,
				actor: "System",
				action: "vehicle_created",
				summary: `Initialized inventory store with ${vehicles.length} vehicles`,
			},
		],
		backupHistory: [
			{
				id: "bak-auto-1",
				timestamp: new Date(Date.now() - 86_400_000).toISOString(),
				type: "json_backup",
				scope: "Automatic Daily Snapshot",
				recordCount: vehicles.length,
				actor: "Automated Schedule",
				filename: `auto-royal-auto-${timestampSlug(new Date(Date.now() - 86_400_000))}.json`,
			},
		],
	};
}

function loadState(): PersistedAdminState {
	if (typeof window === "undefined") return createInitialAdminState();
	try {
		const raw = window.localStorage.getItem(ADMIN_INVENTORY_STORAGE_KEY);
		if (!raw) return createInitialAdminState();
		const parsed = JSON.parse(raw) as Partial<PersistedAdminState>;
		if (parsed && parsed.version === 1 && Array.isArray(parsed.vehicles)) {
			return {
				version: 1,
				vehicles: parsed.vehicles,
				auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
				backupHistory: Array.isArray(parsed.backupHistory)
					? parsed.backupHistory
					: [],
			};
		}
	} catch {
		// Fall back cleanly if stored data is corrupt
	}
	return createInitialAdminState();
}

function persistState(state: PersistedAdminState): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(
			ADMIN_INVENTORY_STORAGE_KEY,
			JSON.stringify(state),
		);
		window.dispatchEvent(new CustomEvent(ADMIN_SYNC_EVENT));
	} catch {
		// Ignore localStorage quota exceeded errors cleanly
	}
}

function currentActor(): string {
	return getAdminSession()?.email ?? "owner@autoroyal.example";
}

function appendAudit(
	log: AuditLogEntry[],
	action: AuditAction,
	summary: string,
	vehicle?: { id: number; title: string },
): AuditLogEntry[] {
	const entry: AuditLogEntry = {
		id: makeId("aud"),
		timestamp: new Date().toISOString(),
		actor: currentActor(),
		action,
		vehicleId: vehicle?.id,
		vehicleTitle: vehicle?.title,
		summary,
	};
	return [entry, ...log].slice(0, 200);
}

function extractPhotoKeysAndCover(media: AdminMediaItem[]): {
	photos: PhotoKey[];
	coverImageUrl?: string;
} {
	const photoItems = media.filter((m) => m.kind === "photo");
	const photos: PhotoKey[] = [];
	for (const item of photoItems) {
		if (item.photoKey) photos.push(item.photoKey);
	}
	const first = photoItems[0];
	const coverImageUrl = first && !first.photoKey ? first.url : undefined;
	return { photos, coverImageUrl };
}

function normaliseFeaturedOrders(vehicles: AdminVehicle[]): AdminVehicle[] {
	const featured = vehicles
		.filter(
			(v) =>
				!v.archived &&
				v.published &&
				v.status !== "sold" &&
				v.featuredOrder !== null,
		)
		.sort((a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999));

	const orderMap = new Map<number, number>();
	for (const [idx, v] of featured.entries()) {
		orderMap.set(v.id, idx + 1);
	}

	return vehicles.map((v) => {
		const nextOrder = orderMap.get(v.id) ?? null;
		if (v.featuredOrder === nextOrder) return v;
		return { ...v, featuredOrder: nextOrder };
	});
}

export function generateNextStock(vehicles: AdminVehicle[]): string {
	let maxNum = 1046;
	for (const v of vehicles) {
		const match = v.stock.match(/(\d+)$/);
		if (match) {
			const n = Number(match[1]);
			if (n > maxNum) maxNum = n;
		}
	}
	return `STK${maxNum + 1}`;
}

export interface AdminInventoryContextValue {
	hydrated: boolean;
	vehicles: AdminVehicle[];
	auditLog: AuditLogEntry[];
	backupHistory: BackupRecord[];
	nextStockNumber: string;
	getById: (id: number) => AdminVehicle | undefined;
	findByVin: (vin: string, excludeId?: number) => AdminVehicle | undefined;
	createVehicle: (input: VehicleDraftInput) => AdminVehicle;
	updateVehicle: (
		id: number,
		input: Partial<VehicleDraftInput>,
	) => AdminVehicle | null;
	updatePrice: (
		id: number,
		nextPrice: number,
		options?: {
			keepPreviousAsWas?: boolean;
			callForPrice?: boolean;
			note?: string;
		},
	) => void;
	updateStatus: (
		id: number,
		status: VehicleStatus,
		options?: { soldDate?: string; soldPrice?: number | null },
	) => void;
	bulkUpdateStatus: (ids: number[], status: VehicleStatus) => void;
	toggleFeatured: (id: number) => boolean;
	reorderFeatured: (orderedIds: number[]) => void;
	bulkToggleFeatured: (ids: number[], featured: boolean) => void;
	archiveVehicles: (ids: number[]) => void;
	restoreVehicles: (ids: number[]) => void;
	deleteVehiclePermanently: (id: number) => void;
	duplicateVehicle: (id: number) => AdminVehicle | null;
	logEvent: (
		action: AuditAction,
		summary: string,
		vehicle?: { id: number; title: string },
	) => void;
	exportCsv: (
		scope: CsvScope,
		preset: CsvPreset,
	) => { filename: string; rowCount: number };
	exportSelectedCsv: (ids: number[]) => { filename: string; rowCount: number };
	createFullBackup: () => { filename: string; recordCount: number };
	restoreFromBackupJson: (
		rawJson: string,
	) => { ok: true; recordCount: number } | { ok: false; error: string };
	resetToSeedData: () => void;
}

const AdminInventoryContext = createContext<AdminInventoryContextValue | null>(
	null,
);

export function AdminInventoryProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<PersistedAdminState>(() =>
		createInitialAdminState(),
	);
	const [hydrated, setHydrated] = useState(false);

	useEffect(() => {
		setState(loadState());
		setHydrated(true);
	}, []);

	const commit = useCallback(
		(updater: (prev: PersistedAdminState) => PersistedAdminState) => {
			setState((prev) => {
				const next = updater(prev);
				persistState(next);
				return next;
			});
		},
		[],
	);

	// Sync across tabs if edited in another window
	useEffect(() => {
		if (!hydrated || typeof window === "undefined") return;
		const onStorage = (e: StorageEvent) => {
			if (e.key === ADMIN_INVENTORY_STORAGE_KEY) {
				setState(loadState());
			}
		};
		window.addEventListener("storage", onStorage);
		return () => window.removeEventListener("storage", onStorage);
	}, [hydrated]);

	const getById = useCallback(
		(id: number) => state.vehicles.find((v) => v.id === id),
		[state.vehicles],
	);

	const findByVin = useCallback(
		(vin: string, excludeId?: number) => {
			const clean = vin.trim().toUpperCase();
			if (!clean) return undefined;
			return state.vehicles.find(
				(v) => v.id !== excludeId && v.vin.toUpperCase() === clean,
			);
		},
		[state.vehicles],
	);

	const createVehicle = useCallback(
		(input: VehicleDraftInput): AdminVehicle => {
			const nowIso = new Date().toISOString();
			const maxId = state.vehicles.reduce((m, v) => Math.max(m, v.id), 100);
			const id = maxId + 1;
			const stock = input.stock.trim() || generateNextStock(state.vehicles);
			const title = `${input.year} ${input.make} ${input.model}`.trim();
			const fullTitle = [input.year, input.make, input.model, input.trim]
				.filter(Boolean)
				.join(" ")
				.trim();
			const slug = slugify(`${fullTitle || stock}-${stock}`);
			const { photos, coverImageUrl } = extractPhotoKeysAndCover(input.media);

			const maxFeatured = state.vehicles.reduce(
				(m, v) => (v.featuredOrder !== null ? Math.max(m, v.featuredOrder) : m),
				0,
			);
			const featuredOrder =
				input.featuredOrder !== null &&
				input.published &&
				input.status !== "sold"
					? maxFeatured + 1
					: null;

			const created: AdminVehicle = {
				id,
				stock,
				vin: input.vin.trim().toUpperCase(),
				classicVinOverride: input.classicVinOverride,
				slug,
				year: input.year,
				make: input.make.trim(),
				model: input.model.trim(),
				trim: input.trim.trim(),
				title: title || "Untitled Vehicle",
				fullTitle: fullTitle || "Untitled Vehicle",
				price: input.price,
				previousPrice: input.previousPrice,
				callForPrice: input.callForPrice,
				showPaymentEstimate: input.showPaymentEstimate,
				mileage: input.mileage,
				body: input.body,
				category: input.category,
				drivetrain: input.drivetrain,
				transmission: input.transmission.trim() || "Automatic",
				gearbox: input.gearbox,
				fuel: input.fuel,
				engine: input.engine.trim() || "Standard",
				economy: input.economy.trim() || "—",
				exteriorColor: input.exteriorColor.trim() || "Unspecified",
				interiorColor: input.interiorColor.trim() || "Unspecified",
				titleStatus: input.titleStatus,
				status: input.status,
				featuredOrder,
				listedAt: nowIso,
				updatedAt: nowIso,
				highlights: input.highlights,
				photos,
				coverImageUrl,
				media: input.media,
				features: input.features,
				description: input.description,
				disclosures: input.disclosures,
				customDisclosure: input.customDisclosure,
				published: input.published,
				archived: false,
				soldAt: input.status === "sold" ? nowIso : null,
				soldPrice: input.status === "sold" ? input.price : null,
				acquisitionCost: input.acquisitionCost,
				acquisitionSource: input.acquisitionSource,
				internalNotes: input.internalNotes,
				decodedFields: input.decodedFields,
				priceHistory: [
					{
						id: makeId("ph"),
						date: nowIso,
						previousPrice: null,
						newPrice: input.price,
						changedBy: currentActor(),
						note: input.published ? "Published listing" : "Saved as draft",
					},
				],
			};

			commit((prev) => ({
				...prev,
				vehicles: normaliseFeaturedOrders([created, ...prev.vehicles]),
				auditLog: appendAudit(
					prev.auditLog,
					"vehicle_created",
					`${input.published ? "Published" : "Saved draft"} ${created.fullTitle} (${created.stock})`,
					{ id: created.id, title: created.fullTitle },
				),
			}));

			return created;
		},
		[state.vehicles, commit],
	);

	const updateVehicle = useCallback(
		(id: number, input: Partial<VehicleDraftInput>): AdminVehicle | null => {
			let updatedRecord: AdminVehicle | null = null;
			const nowIso = new Date().toISOString();

			commit((prev) => {
				const vehicles = prev.vehicles.map((v) => {
					if (v.id !== id) return v;
					const year = input.year ?? v.year;
					const make = (input.make ?? v.make).trim();
					const model = (input.model ?? v.model).trim();
					const trim = (input.trim ?? v.trim).trim();
					const stock = (input.stock ?? v.stock).trim() || v.stock;
					const title = `${year} ${make} ${model}`.trim();
					const fullTitle = [year, make, model, trim]
						.filter(Boolean)
						.join(" ")
						.trim();
					const media = input.media ?? v.media;
					const { photos, coverImageUrl } = extractPhotoKeysAndCover(media);
					const nextPrice = input.price ?? v.price;
					const priceChanged = nextPrice !== v.price;
					const nextStatus = input.status ?? v.status;
					const nextPublished = input.published ?? v.published;

					const priceHistory = priceChanged
						? [
								{
									id: makeId("ph"),
									date: nowIso,
									previousPrice: v.price,
									newPrice: nextPrice,
									changedBy: currentActor(),
									note: "Updated in vehicle editor",
								},
								...v.priceHistory,
							]
						: v.priceHistory;

					updatedRecord = {
						...v,
						...input,
						stock,
						vin: (input.vin ?? v.vin).trim().toUpperCase(),
						year,
						make,
						model,
						trim,
						title: title || v.title,
						fullTitle: fullTitle || v.fullTitle,
						slug: slugify(`${fullTitle || stock}-${stock}`),
						photos,
						coverImageUrl,
						media,
						price: nextPrice,
						priceHistory,
						status: nextStatus,
						published: nextPublished,
						featuredOrder:
							nextStatus === "sold" || !nextPublished
								? null
								: input.featuredOrder !== undefined
									? input.featuredOrder
									: v.featuredOrder,
						soldAt: nextStatus === "sold" ? (v.soldAt ?? nowIso) : null,
						updatedAt: nowIso,
					};
					return updatedRecord;
				});

				if (!updatedRecord) return prev;
				const rec = updatedRecord as AdminVehicle;
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(vehicles),
					auditLog: appendAudit(
						prev.auditLog,
						"vehicle_updated",
						`Updated ${rec.fullTitle} (${rec.stock})`,
						{ id: rec.id, title: rec.fullTitle },
					),
				};
			});

			return updatedRecord;
		},
		[commit],
	);

	const updatePrice = useCallback(
		(
			id: number,
			nextPrice: number,
			options?: {
				keepPreviousAsWas?: boolean;
				callForPrice?: boolean;
				note?: string;
			},
		) => {
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const target = prev.vehicles.find((v) => v.id === id);
				if (!target) return prev;
				const vehicles = prev.vehicles.map((v) => {
					if (v.id !== id) return v;
					const priceChanged = nextPrice !== v.price;
					const previousPrice =
						options?.keepPreviousAsWas && priceChanged && v.price > nextPrice
							? v.price
							: options?.keepPreviousAsWas === false
								? null
								: v.previousPrice;

					return {
						...v,
						price: nextPrice,
						previousPrice,
						callForPrice: options?.callForPrice ?? v.callForPrice,
						updatedAt: nowIso,
						priceHistory: priceChanged
							? [
									{
										id: makeId("ph"),
										date: nowIso,
										previousPrice: v.price,
										newPrice: nextPrice,
										changedBy: currentActor(),
										note: options?.note ?? "Quick price update",
									},
									...v.priceHistory,
								]
							: v.priceHistory,
					};
				});
				return {
					...prev,
					vehicles,
					auditLog: appendAudit(
						prev.auditLog,
						"price_changed",
						options?.callForPrice
							? `Set ${target.fullTitle} to Call for Price`
							: `Price changed on ${target.fullTitle}: $${target.price.toLocaleString()} → $${nextPrice.toLocaleString()}`,
						{ id: target.id, title: target.fullTitle },
					),
				};
			});
		},
		[commit],
	);

	const updateStatus = useCallback(
		(
			id: number,
			status: VehicleStatus,
			options?: { soldDate?: string; soldPrice?: number | null },
		) => {
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const target = prev.vehicles.find((v) => v.id === id);
				if (!target) return prev;
				const vehicles = prev.vehicles.map((v) => {
					if (v.id !== id) return v;
					return {
						...v,
						status,
						featuredOrder: status === "sold" ? null : v.featuredOrder,
						soldAt: status === "sold" ? (options?.soldDate ?? nowIso) : null,
						soldPrice:
							status === "sold" ? (options?.soldPrice ?? v.price) : null,
						updatedAt: nowIso,
					};
				});
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(vehicles),
					auditLog: appendAudit(
						prev.auditLog,
						"status_changed",
						`Status changed on ${target.fullTitle}: ${target.status} → ${status}`,
						{ id: target.id, title: target.fullTitle },
					),
				};
			});
		},
		[commit],
	);

	const bulkUpdateStatus = useCallback(
		(ids: number[], status: VehicleStatus) => {
			if (!ids.length) return;
			const idSet = new Set(ids);
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const vehicles = prev.vehicles.map((v) => {
					if (!idSet.has(v.id)) return v;
					return {
						...v,
						status,
						featuredOrder: status === "sold" ? null : v.featuredOrder,
						soldAt: status === "sold" ? (v.soldAt ?? nowIso) : null,
						soldPrice: status === "sold" ? (v.soldPrice ?? v.price) : null,
						updatedAt: nowIso,
					};
				});
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(vehicles),
					auditLog: appendAudit(
						prev.auditLog,
						"status_changed",
						`Bulk updated ${ids.length} vehicles to ${status}`,
					),
				};
			});
		},
		[commit],
	);

	const toggleFeatured = useCallback(
		(id: number): boolean => {
			let nextState = false;
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const target = prev.vehicles.find((v) => v.id === id);
				if (
					!target ||
					target.archived ||
					!target.published ||
					target.status === "sold"
				) {
					return prev;
				}
				const maxOrder = prev.vehicles.reduce(
					(m, v) =>
						v.featuredOrder !== null ? Math.max(m, v.featuredOrder) : m,
					0,
				);
				nextState = target.featuredOrder === null;
				const vehicles = prev.vehicles.map((v) =>
					v.id === id
						? {
								...v,
								featuredOrder: nextState ? maxOrder + 1 : null,
								updatedAt: nowIso,
							}
						: v,
				);
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(vehicles),
					auditLog: appendAudit(
						prev.auditLog,
						"featured_changed",
						`${nextState ? "Featured" : "Unfeatured"} ${target.fullTitle} on homepage`,
						{ id: target.id, title: target.fullTitle },
					),
				};
			});
			return nextState;
		},
		[commit],
	);

	const bulkToggleFeatured = useCallback(
		(ids: number[], featured: boolean) => {
			if (!ids.length) return;
			const idSet = new Set(ids);
			const nowIso = new Date().toISOString();
			commit((prev) => {
				let cursor = prev.vehicles.reduce(
					(m, v) =>
						v.featuredOrder !== null ? Math.max(m, v.featuredOrder) : m,
					0,
				);
				const vehicles = prev.vehicles.map((v) => {
					if (!idSet.has(v.id)) return v;
					if (v.archived || !v.published || v.status === "sold") return v;
					if (featured && v.featuredOrder === null) {
						cursor += 1;
						return { ...v, featuredOrder: cursor, updatedAt: nowIso };
					}
					if (!featured && v.featuredOrder !== null) {
						return { ...v, featuredOrder: null, updatedAt: nowIso };
					}
					return v;
				});
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(vehicles),
					auditLog: appendAudit(
						prev.auditLog,
						"featured_changed",
						`${featured ? "Featured" : "Unfeatured"} ${ids.length} selected vehicles`,
					),
				};
			});
		},
		[commit],
	);

	const reorderFeatured = useCallback(
		(orderedIds: number[]) => {
			const orderMap = new Map<number, number>();
			for (const [idx, id] of orderedIds.entries()) {
				orderMap.set(id, idx + 1);
			}
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const vehicles = prev.vehicles.map((v) => {
					const nextOrder = orderMap.get(v.id) ?? null;
					if (v.featuredOrder === nextOrder) return v;
					return { ...v, featuredOrder: nextOrder, updatedAt: nowIso };
				});
				return {
					...prev,
					vehicles,
					auditLog: appendAudit(
						prev.auditLog,
						"featured_changed",
						`Reordered ${orderedIds.length} homepage featured vehicles`,
					),
				};
			});
		},
		[commit],
	);

	const archiveVehicles = useCallback(
		(ids: number[]) => {
			if (!ids.length) return;
			const idSet = new Set(ids);
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const vehicles = prev.vehicles.map((v) =>
					idSet.has(v.id)
						? { ...v, archived: true, featuredOrder: null, updatedAt: nowIso }
						: v,
				);
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(vehicles),
					auditLog: appendAudit(
						prev.auditLog,
						"vehicle_archived",
						`Archived ${ids.length} ${ids.length === 1 ? "vehicle" : "vehicles"}`,
					),
				};
			});
		},
		[commit],
	);

	const restoreVehicles = useCallback(
		(ids: number[]) => {
			if (!ids.length) return;
			const idSet = new Set(ids);
			const nowIso = new Date().toISOString();
			commit((prev) => {
				const vehicles = prev.vehicles.map((v) =>
					idSet.has(v.id) ? { ...v, archived: false, updatedAt: nowIso } : v,
				);
				return {
					...prev,
					vehicles,
					auditLog: appendAudit(
						prev.auditLog,
						"vehicle_restored",
						`Restored ${ids.length} ${ids.length === 1 ? "vehicle" : "vehicles"} from archive`,
					),
				};
			});
		},
		[commit],
	);

	const deleteVehiclePermanently = useCallback(
		(id: number) => {
			commit((prev) => {
				const target = prev.vehicles.find((v) => v.id === id);
				if (!target) return prev;
				return {
					...prev,
					vehicles: normaliseFeaturedOrders(
						prev.vehicles.filter((v) => v.id !== id),
					),
					auditLog: appendAudit(
						prev.auditLog,
						"vehicle_deleted",
						`Permanently deleted ${target.fullTitle} (${target.stock})`,
						{ id: target.id, title: target.fullTitle },
					),
				};
			});
		},
		[commit],
	);

	const duplicateVehicle = useCallback(
		(id: number): AdminVehicle | null => {
			const source = state.vehicles.find((v) => v.id === id);
			if (!source) return null;
			return createVehicle({
				vin: "",
				stock: generateNextStock(state.vehicles),
				year: source.year,
				make: source.make,
				model: source.model,
				trim: source.trim,
				price: source.price,
				previousPrice: null,
				callForPrice: source.callForPrice,
				showPaymentEstimate: source.showPaymentEstimate,
				mileage: source.mileage,
				body: source.body,
				category: source.category,
				drivetrain: source.drivetrain,
				transmission: source.transmission,
				gearbox: source.gearbox,
				fuel: source.fuel,
				engine: source.engine,
				economy: source.economy,
				exteriorColor: source.exteriorColor,
				interiorColor: source.interiorColor,
				titleStatus: source.titleStatus,
				status: "coming_soon",
				featuredOrder: null,
				published: false,
				highlights: [...source.highlights],
				description: source.description,
				disclosures: [...source.disclosures],
				customDisclosure: source.customDisclosure,
				features: structuredClone(source.features),
				media: source.media.map((m, i) => ({
					...m,
					id: makeId(`dup${i}`),
				})),
				acquisitionCost: source.acquisitionCost,
				acquisitionSource: source.acquisitionSource,
				internalNotes: source.internalNotes,
			});
		},
		[state.vehicles, createVehicle],
	);

	const logEvent = useCallback(
		(
			action: AuditAction,
			summary: string,
			vehicle?: { id: number; title: string },
		) => {
			commit((prev) => ({
				...prev,
				auditLog: appendAudit(prev.auditLog, action, summary, vehicle),
			}));
		},
		[commit],
	);

	const exportCsv = useCallback(
		(scope: CsvScope, preset: CsvPreset) => {
			const { csv, rowCount } = buildInventoryCsv(
				state.vehicles,
				scope,
				preset,
			);
			const filename = `auto-royal-inventory-${scope}-${timestampSlug()}.csv`;
			triggerBrowserDownload(csv, filename, "text/csv;charset=utf-8");

			const rec: BackupRecord = {
				id: makeId("bak"),
				timestamp: new Date().toISOString(),
				type: "csv_export",
				scope: `${scope.toUpperCase()} (${preset})`,
				recordCount: rowCount,
				actor: currentActor(),
				filename,
			};
			commit((prev) => ({
				...prev,
				backupHistory: [rec, ...prev.backupHistory].slice(0, 50),
				auditLog: appendAudit(
					prev.auditLog,
					"inventory_exported",
					`Exported ${rowCount} vehicles to ${filename}`,
				),
			}));
			return { filename, rowCount };
		},
		[state.vehicles, commit],
	);

	const exportSelectedCsv = useCallback(
		(ids: number[]) => {
			const idSet = new Set(ids);
			const selected = state.vehicles.filter((v) => idSet.has(v.id));
			const { csv, rowCount } = buildInventoryCsv(selected, "all", "standard");
			const filename = `auto-royal-selected-${timestampSlug()}.csv`;
			triggerBrowserDownload(csv, filename, "text/csv;charset=utf-8");

			const rec: BackupRecord = {
				id: makeId("bak"),
				timestamp: new Date().toISOString(),
				type: "csv_export",
				scope: `Selected (${rowCount})`,
				recordCount: rowCount,
				actor: currentActor(),
				filename,
			};
			commit((prev) => ({
				...prev,
				backupHistory: [rec, ...prev.backupHistory].slice(0, 50),
				auditLog: appendAudit(
					prev.auditLog,
					"inventory_exported",
					`Exported ${rowCount} selected vehicles to CSV`,
				),
			}));
			return { filename, rowCount };
		},
		[state.vehicles, commit],
	);

	const createFullBackup = useCallback(() => {
		const nowIso = new Date().toISOString();
		const filename = `auto-royal-backup-${timestampSlug()}.json`;
		const payload: FullBackupPayload = {
			schemaVersion: 1,
			exportedAt: nowIso,
			exportedBy: currentActor(),
			dealership: "Auto Royal LLC",
			vehicles: state.vehicles,
			auditLog: state.auditLog,
			backupHistory: state.backupHistory,
		};
		triggerBrowserDownload(
			serializeBackup(payload),
			filename,
			"application/json;charset=utf-8",
		);
		const rec: BackupRecord = {
			id: makeId("bak"),
			timestamp: nowIso,
			type: "json_backup",
			scope: "Full Inventory & Audit Archive",
			recordCount: state.vehicles.length,
			actor: currentActor(),
			filename,
		};
		commit((prev) => ({
			...prev,
			backupHistory: [rec, ...prev.backupHistory].slice(0, 50),
			auditLog: appendAudit(
				prev.auditLog,
				"backup_created",
				`Downloaded full JSON backup (${state.vehicles.length} vehicles)`,
			),
		}));
		return { filename, recordCount: state.vehicles.length };
	}, [state, commit]);

	const restoreFromBackupJson = useCallback(
		(
			rawJson: string,
		): { ok: true; recordCount: number } | { ok: false; error: string } => {
			const parsed = parseBackupJson(rawJson);
			if (!parsed.ok) return parsed;
			const nowIso = new Date().toISOString();
			const rec: BackupRecord = {
				id: makeId("bak"),
				timestamp: nowIso,
				type: "json_restore",
				scope: "Restored from JSON Backup",
				recordCount: parsed.data.vehicles.length,
				actor: currentActor(),
				filename: `restored-${timestampSlug()}.json`,
			};
			commit(() => ({
				version: 1,
				vehicles: normaliseFeaturedOrders(parsed.data.vehicles),
				auditLog: appendAudit(
					parsed.data.auditLog,
					"backup_restored",
					`Restored ${parsed.data.vehicles.length} vehicles from backup`,
				),
				backupHistory: [rec, ...parsed.data.backupHistory].slice(0, 50),
			}));
			return { ok: true, recordCount: parsed.data.vehicles.length };
		},
		[commit],
	);

	const resetToSeedData = useCallback(() => {
		const fresh = createInitialAdminState();
		commit(() => fresh);
	}, [commit]);

	const nextStockNumber = useMemo(
		() => generateNextStock(state.vehicles),
		[state.vehicles],
	);

	const value = useMemo<AdminInventoryContextValue>(
		() => ({
			hydrated,
			vehicles: state.vehicles,
			auditLog: state.auditLog,
			backupHistory: state.backupHistory,
			nextStockNumber,
			getById,
			findByVin,
			createVehicle,
			updateVehicle,
			updatePrice,
			updateStatus,
			bulkUpdateStatus,
			toggleFeatured,
			reorderFeatured,
			bulkToggleFeatured,
			archiveVehicles,
			restoreVehicles,
			deleteVehiclePermanently,
			duplicateVehicle,
			logEvent,
			exportCsv,
			exportSelectedCsv,
			createFullBackup,
			restoreFromBackupJson,
			resetToSeedData,
		}),
		[
			hydrated,
			state,
			nextStockNumber,
			getById,
			findByVin,
			createVehicle,
			updateVehicle,
			updatePrice,
			updateStatus,
			bulkUpdateStatus,
			toggleFeatured,
			reorderFeatured,
			bulkToggleFeatured,
			archiveVehicles,
			restoreVehicles,
			deleteVehiclePermanently,
			duplicateVehicle,
			logEvent,
			exportCsv,
			exportSelectedCsv,
			createFullBackup,
			restoreFromBackupJson,
			resetToSeedData,
		],
	);

	return (
		<AdminInventoryContext.Provider value={value}>
			{children}
		</AdminInventoryContext.Provider>
	);
}

export function useAdminInventory(): AdminInventoryContextValue {
	const ctx = useContext(AdminInventoryContext);
	if (!ctx) {
		throw new Error(
			"useAdminInventory must be used within AdminInventoryProvider",
		);
	}
	return ctx;
}
