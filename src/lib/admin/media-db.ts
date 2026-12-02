/**
 * Lightweight IndexedDB blob store for locally uploaded vehicle photos and videos
 * in demo mode. Falls back gracefully to in-memory object URLs when IndexedDB is unavailable.
 */

const DB_NAME = "auto-royal-admin-media";
const STORE_NAME = "blobs";
const DB_VERSION = 1;

const memoryBlobs = new Map<string, Blob>();
const objectUrlCache = new Map<string, string>();

function hasIndexedDb(): boolean {
	return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME);
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<string> {
	memoryBlobs.set(id, blob);
	const objectUrl = URL.createObjectURL(blob);
	objectUrlCache.set(id, objectUrl);

	if (hasIndexedDb()) {
		try {
			const db = await openDb();
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction(STORE_NAME, "readwrite");
				tx.objectStore(STORE_NAME).put(blob, id);
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
			db.close();
		} catch {
			// Fall back silently to in-memory blob map for current session.
		}
	}
	return objectUrl;
}

export async function getMediaBlobUrl(id: string): Promise<string | null> {
	const cached = objectUrlCache.get(id);
	if (cached) return cached;

	const mem = memoryBlobs.get(id);
	if (mem) {
		const url = URL.createObjectURL(mem);
		objectUrlCache.set(id, url);
		return url;
	}

	if (!hasIndexedDb()) return null;

	try {
		const db = await openDb();
		const blob = await new Promise<Blob | undefined>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, "readonly");
			const req = tx.objectStore(STORE_NAME).get(id);
			req.onsuccess = () => resolve(req.result as Blob | undefined);
			req.onerror = () => reject(req.error);
		});
		db.close();
		if (!blob) return null;
		memoryBlobs.set(id, blob);
		const url = URL.createObjectURL(blob);
		objectUrlCache.set(id, url);
		return url;
	} catch {
		return null;
	}
}

export async function deleteMediaBlob(id: string): Promise<void> {
	memoryBlobs.delete(id);
	const cached = objectUrlCache.get(id);
	if (cached) {
		URL.revokeObjectURL(cached);
		objectUrlCache.delete(id);
	}
	if (!hasIndexedDb()) return;
	try {
		const db = await openDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, "readwrite");
			tx.objectStore(STORE_NAME).delete(id);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	} catch {
		// Ignore storage cleanup errors
	}
}

/** Measure an uploaded image's natural dimensions for aspect ratio guidance (3:2 recommended). */
export function readImageDimensions(
	file: File,
): Promise<{ width: number; height: number } | null> {
	return new Promise((resolve) => {
		if (!file.type.startsWith("image/") || typeof Image === "undefined") {
			resolve(null);
			return;
		}
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve({ width: img.naturalWidth, height: img.naturalHeight });
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			resolve(null);
		};
		img.src = url;
	});
}

/** Generate a compact JPEG data URL thumbnail (used so custom cover photos survive reloads on `/` too). */
export function createCoverDataUrl(
	file: File,
	maxWidth = 960,
): Promise<string | null> {
	return new Promise((resolve) => {
		if (!file.type.startsWith("image/") || typeof document === "undefined") {
			resolve(null);
			return;
		}
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			try {
				const scale = Math.min(1, maxWidth / img.naturalWidth);
				const w = Math.max(1, Math.round(img.naturalWidth * scale));
				const h = Math.max(1, Math.round(img.naturalHeight * scale));
				const canvas = document.createElement("canvas");
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext("2d");
				if (!ctx) {
					resolve(null);
					return;
				}
				ctx.drawImage(img, 0, 0, w, h);
				resolve(canvas.toDataURL("image/jpeg", 0.8));
			} catch {
				resolve(null);
			}
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			resolve(null);
		};
		img.src = url;
	});
}
