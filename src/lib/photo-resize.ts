/**
 * Shrink a phone photo before upload: max 1920px on the long side, JPEG ~0.82.
 * A 4–8 MB camera photo becomes ~300–600 KB, so uploads are quick on mobile data.
 * EXIF rotation is applied so photos aren't sideways.
 */
const MAX_EDGE = 1920;
const QUALITY = 0.82;

export class UnreadablePhotoError extends Error {
	constructor() {
		super("We couldn't read that photo. Please try a JPG or PNG.");
	}
}

export async function shrinkPhoto(file: File): Promise<Blob> {
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
	} catch {
		// e.g. HEIC on a desktop browser that can't decode it.
		if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
			return file;
		}
		throw new UnreadablePhotoError();
	}
	const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
	const width = Math.round(bitmap.width * scale);
	const height = Math.round(bitmap.height * scale);
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		bitmap.close();
		throw new UnreadablePhotoError();
	}
	ctx.drawImage(bitmap, 0, 0, width, height);
	bitmap.close();
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, "image/jpeg", QUALITY),
	);
	if (!blob) throw new UnreadablePhotoError();
	return blob;
}
