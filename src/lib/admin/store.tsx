import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import type { VehicleEventType } from "#/lib/admin/analytics";
import {
	type CsvPreset,
	type CsvScope,
	triggerBrowserDownload,
} from "#/lib/admin/export";
import {
	bulkToggleVehicleFeaturedFn,
	bulkUpdateVehicleStatusFn,
	createAdminVehicleFn,
	createFullBackupFn,
	deleteVehiclePermanentlyFn,
	duplicateVehicleFn,
	exportInventoryCsvFn,
	getAdminBootstrapFn,
	reorderFeaturedVehiclesFn,
	restoreBackupJsonFn,
	setVehiclesArchivedFn,
	setVehiclesPublishedFn,
	toggleVehicleFeaturedFn,
	updateAdminVehicleFn,
	updateVehiclePriceFn,
	updateVehicleStatusFn,
} from "#/server/admin-inventory.functions";
import type {
	AdminVehicle,
	AuditLogEntry,
	BackupRecord,
	VehicleDraftInput,
} from "#/types/admin";
import type { VehicleStatus } from "#/types/vehicle";

export interface VehicleEventRow {
	vehicleId: number;
	eventType: VehicleEventType;
	createdAt: string;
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
	refreshing: boolean;
	vehicles: AdminVehicle[];
	auditLog: AuditLogEntry[];
	backupHistory: BackupRecord[];
	events: VehicleEventRow[];
	nextStockNumber: string;
	refresh: () => Promise<void>;
	getById: (id: number) => AdminVehicle | undefined;
	findByVin: (vin: string, excludeId?: number) => AdminVehicle | undefined;
	createVehicle: (
		input: VehicleDraftInput,
	) => Promise<{ id: number; stock: string; fullTitle: string }>;
	updateVehicle: (
		id: number,
		input: Partial<VehicleDraftInput>,
	) => Promise<void>;
	updatePrice: (
		id: number,
		nextPrice: number,
		options?: {
			keepPreviousAsWas?: boolean;
			callForPrice?: boolean;
			note?: string;
		},
	) => Promise<void>;
	updateStatus: (
		id: number,
		status: VehicleStatus,
		options?: { soldDate?: string; soldPrice?: number | null },
	) => Promise<void>;
	bulkUpdateStatus: (ids: number[], status: VehicleStatus) => Promise<void>;
	toggleFeatured: (id: number) => Promise<boolean>;
	reorderFeatured: (orderedIds: number[]) => Promise<void>;
	bulkToggleFeatured: (ids: number[], featured: boolean) => Promise<void>;
	setVehiclesPublished: (ids: number[], published: boolean) => Promise<void>;
	archiveVehicles: (ids: number[]) => Promise<void>;
	restoreVehicles: (ids: number[]) => Promise<void>;
	deleteVehiclePermanently: (id: number, stepUpToken?: string) => Promise<void>;
	duplicateVehicle: (
		id: number,
	) => Promise<{ id: number; stock: string } | null>;
	exportCsv: (
		scope: CsvScope,
		preset: CsvPreset,
	) => Promise<{ filename: string; rowCount: number }>;
	exportSelectedCsv: (
		ids: number[],
	) => Promise<{ filename: string; rowCount: number }>;
	createFullBackup: (
		stepUpToken?: string,
	) => Promise<{ filename: string; recordCount: number }>;
	restoreFromBackupJson: (
		rawJson: string,
		stepUpToken?: string,
	) => Promise<
		{ ok: true; recordCount: number } | { ok: false; error: string }
	>;
}

const AdminInventoryContext = createContext<AdminInventoryContextValue | null>(
	null,
);

export function AdminInventoryProvider({
	enabled = true,
	children,
}: {
	enabled?: boolean;
	children: ReactNode;
}) {
	const [hydrated, setHydrated] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
	const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
	const [backupHistory, setBackupHistory] = useState<BackupRecord[]>([]);
	const [events, setEvents] = useState<VehicleEventRow[]>([]);

	const refresh = useCallback(async () => {
		if (!enabled) return;
		setRefreshing(true);
		try {
			const data = await getAdminBootstrapFn();
			setVehicles(data.vehicles);
			setAuditLog(data.auditLog);
			setBackupHistory(data.backupHistory);
			setEvents(data.events);
			setHydrated(true);
		} catch (err) {
			console.error("[admin] Failed to load inventory from Supabase:", err);
		} finally {
			setRefreshing(false);
		}
	}, [enabled]);

	useEffect(() => {
		if (!enabled) {
			setHydrated(false);
			return;
		}
		refresh();
	}, [enabled, refresh]);

	const getById = useCallback(
		(id: number) => vehicles.find((v) => v.id === id),
		[vehicles],
	);

	const findByVin = useCallback(
		(vin: string, excludeId?: number) => {
			const clean = vin.trim().toUpperCase();
			if (!clean) return undefined;
			return vehicles.find(
				(v) => v.id !== excludeId && v.vin.toUpperCase() === clean,
			);
		},
		[vehicles],
	);

	const createVehicle = useCallback(
		async (input: VehicleDraftInput) => {
			const created = await createAdminVehicleFn({ data: input });
			await refresh();
			return created;
		},
		[refresh],
	);

	const updateVehicle = useCallback(
		async (id: number, input: Partial<VehicleDraftInput>) => {
			await updateAdminVehicleFn({ data: { id, input } });
			await refresh();
		},
		[refresh],
	);

	const updatePrice = useCallback(
		async (
			id: number,
			nextPrice: number,
			options?: {
				keepPreviousAsWas?: boolean;
				callForPrice?: boolean;
				note?: string;
			},
		) => {
			await updateVehiclePriceFn({
				data: {
					id,
					nextPrice,
					keepPreviousAsWas: options?.keepPreviousAsWas,
					callForPrice: options?.callForPrice,
					note: options?.note,
				},
			});
			await refresh();
		},
		[refresh],
	);

	const updateStatus = useCallback(
		async (
			id: number,
			status: VehicleStatus,
			options?: { soldDate?: string; soldPrice?: number | null },
		) => {
			await updateVehicleStatusFn({
				data: {
					id,
					status,
					soldDate: options?.soldDate,
					soldPrice: options?.soldPrice,
				},
			});
			await refresh();
		},
		[refresh],
	);

	const bulkUpdateStatus = useCallback(
		async (ids: number[], status: VehicleStatus) => {
			if (!ids.length) return;
			await bulkUpdateVehicleStatusFn({ data: { ids, status } });
			await refresh();
		},
		[refresh],
	);

	const toggleFeatured = useCallback(
		async (id: number) => {
			const res = await toggleVehicleFeaturedFn({ data: { id } });
			await refresh();
			return res.featured;
		},
		[refresh],
	);

	const bulkToggleFeatured = useCallback(
		async (ids: number[], featured: boolean) => {
			if (!ids.length) return;
			await bulkToggleVehicleFeaturedFn({ data: { ids, featured } });
			await refresh();
		},
		[refresh],
	);

	const reorderFeatured = useCallback(
		async (orderedIds: number[]) => {
			await reorderFeaturedVehiclesFn({ data: { orderedIds } });
			await refresh();
		},
		[refresh],
	);

	const setVehiclesPublished = useCallback(
		async (ids: number[], published: boolean) => {
			if (!ids.length) return;
			await setVehiclesPublishedFn({ data: { ids, published } });
			await refresh();
		},
		[refresh],
	);

	const archiveVehicles = useCallback(
		async (ids: number[]) => {
			if (!ids.length) return;
			await setVehiclesArchivedFn({ data: { ids, archived: true } });
			await refresh();
		},
		[refresh],
	);

	const restoreVehicles = useCallback(
		async (ids: number[]) => {
			if (!ids.length) return;
			await setVehiclesArchivedFn({ data: { ids, archived: false } });
			await refresh();
		},
		[refresh],
	);

	const deleteVehiclePermanently = useCallback(
		async (id: number, stepUpToken?: string) => {
			await deleteVehiclePermanentlyFn({ data: { id, stepUpToken } });
			await refresh();
		},
		[refresh],
	);

	const duplicateVehicle = useCallback(
		async (id: number) => {
			const copy = await duplicateVehicleFn({ data: { id } });
			await refresh();
			return copy;
		},
		[refresh],
	);

	const exportCsv = useCallback(
		async (scope: CsvScope, preset: CsvPreset) => {
			const res = await exportInventoryCsvFn({ data: { scope, preset } });
			triggerBrowserDownload(res.csv, res.filename, "text/csv;charset=utf-8");
			await refresh();
			return { filename: res.filename, rowCount: res.rowCount };
		},
		[refresh],
	);

	const exportSelectedCsv = useCallback(
		async (ids: number[]) => {
			const res = await exportInventoryCsvFn({
				data: { scope: "all", preset: "standard", selectedIds: ids },
			});
			triggerBrowserDownload(res.csv, res.filename, "text/csv;charset=utf-8");
			await refresh();
			return { filename: res.filename, rowCount: res.rowCount };
		},
		[refresh],
	);

	const createFullBackup = useCallback(
		async (stepUpToken?: string) => {
			const res = await createFullBackupFn({ data: { stepUpToken } });
			triggerBrowserDownload(
				res.content,
				res.filename,
				"application/json;charset=utf-8",
			);
			await refresh();
			return { filename: res.filename, recordCount: res.recordCount };
		},
		[refresh],
	);

	const restoreFromBackupJson = useCallback(
		async (rawJson: string, stepUpToken?: string) => {
			const res = await restoreBackupJsonFn({ data: { rawJson, stepUpToken } });
			if (res.ok) await refresh();
			return res;
		},
		[refresh],
	);

	const nextStockNumber = useMemo(
		() => generateNextStock(vehicles),
		[vehicles],
	);

	const value = useMemo<AdminInventoryContextValue>(
		() => ({
			hydrated,
			refreshing,
			vehicles,
			auditLog,
			backupHistory,
			events,
			nextStockNumber,
			refresh,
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
			setVehiclesPublished,
			archiveVehicles,
			restoreVehicles,
			deleteVehiclePermanently,
			duplicateVehicle,
			exportCsv,
			exportSelectedCsv,
			createFullBackup,
			restoreFromBackupJson,
		}),
		[
			hydrated,
			refreshing,
			vehicles,
			auditLog,
			backupHistory,
			events,
			nextStockNumber,
			refresh,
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
			setVehiclesPublished,
			archiveVehicles,
			restoreVehicles,
			deleteVehiclePermanently,
			duplicateVehicle,
			exportCsv,
			exportSelectedCsv,
			createFullBackup,
			restoreFromBackupJson,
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
