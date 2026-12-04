/** PUT a file to a one-time signed Storage URL, reporting progress (0–100). */
export function uploadFileWithProgress(
	signedUrl: string,
	file: Blob,
	onProgress: (percent: number) => void,
): Promise<void> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", signedUrl, true);
		xhr.setRequestHeader(
			"Content-Type",
			file.type || "application/octet-stream",
		);
		xhr.upload.onprogress = (evt) => {
			if (evt.lengthComputable && evt.total > 0) {
				onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
			}
		};
		xhr.onload = () => {
			if (xhr.status >= 200 && xhr.status < 300) {
				onProgress(100);
				resolve();
			} else {
				reject(new Error(`Upload failed (${xhr.status})`));
			}
		};
		xhr.onerror = () => reject(new Error("Network error during upload"));
		xhr.send(file);
	});
}
