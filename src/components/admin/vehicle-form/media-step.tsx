import { cn } from "cn";
import {
	ArrowLeft,
	ArrowRight,
	Camera,
	Film,
	ImagePlus,
	Link2,
	Star,
	Trash2,
	Upload,
	Video,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useResolvedMediaUrl } from "#/components/admin/vehicle-thumb";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Progress } from "#/components/ui/progress";
import { readImageDimensions } from "#/lib/admin/media-db";
import { type PhotoKey, photoUrl } from "#/lib/images";
import {
	createMediaUploadUrlFn,
	deleteMediaObjectFn,
} from "#/server/admin-media.functions";
import type { AdminMediaItem, VehicleDraftInput } from "#/types/admin";

function uploadFileWithProgress(
	signedUrl: string,
	file: File,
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

interface UploadingFile {
	id: string;
	name: string;
	kind: "photo" | "video";
	progress: number;
}

const SAMPLE_DEMO_PHOTO_KEYS: PhotoKey[] = [
	"rav4",
	"camry",
	"tacoma",
	"ramInterior",
	"gauge",
];

function formatBytes(bytes?: number): string {
	if (!bytes) return "";
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PhotoTile({
	item,
	index,
	total,
	onSetCover,
	onMove,
	onRemove,
	onDragStart,
	onDragOver,
	onDrop,
}: {
	item: AdminMediaItem;
	index: number;
	total: number;
	onSetCover: () => void;
	onMove: (delta: -1 | 1) => void;
	onRemove: () => void;
	onDragStart: () => void;
	onDragOver: (e: React.DragEvent) => void;
	onDrop: () => void;
}) {
	const src = useResolvedMediaUrl(item);
	const isCover = index === 0;
	const isPortrait =
		item.width && item.height ? item.width / item.height < 1.15 : false;

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Drag-and-drop photo reorder tile; keyboard arrows are provided in the toolbar below
		<div
			draggable
			onDragStart={onDragStart}
			onDragOver={onDragOver}
			onDrop={onDrop}
			className={cn(
				"group flex flex-col overflow-hidden rounded-lg border bg-card transition-colors",
				isCover && "border-primary/60",
			)}
		>
			<div className="relative aspect-[3/2] bg-muted">
				{src ? (
					<img src={src} alt={item.name} className="size-full object-cover" />
				) : (
					<div className="grid size-full place-items-center text-muted-foreground">
						<Camera className="size-5" />
					</div>
				)}
				{isCover && (
					<span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
						<Star className="size-3 fill-current" />
						Cover
					</span>
				)}
				{isPortrait && (
					<span
						className="absolute right-2 bottom-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-warning"
						title="Landscape 3:2 photos fit storefront frames best without letterboxing"
					>
						Portrait
					</span>
				)}
			</div>

			<div className="flex items-center justify-between gap-1 border-t px-2 py-1.5">
				<div className="flex items-center gap-0.5">
					<Button
						type="button"
						variant="ghost"
						size="admin-icon"
						className="size-7"
						disabled={index === 0}
						onClick={() => onMove(-1)}
						aria-label="Move photo left"
					>
						<ArrowLeft className="size-3.5" />
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="admin-icon"
						className="size-7"
						disabled={index === total - 1}
						onClick={() => onMove(1)}
						aria-label="Move photo right"
					>
						<ArrowRight className="size-3.5" />
					</Button>
				</div>

				<div className="flex items-center gap-0.5">
					{!isCover && (
						<Button
							type="button"
							variant="ghost"
							size="admin-sm"
							className="h-7 px-2 text-[11px]"
							onClick={onSetCover}
						>
							Set cover
						</Button>
					)}
					<Button
						type="button"
						variant="ghost"
						size="admin-icon"
						className="size-7 text-muted-foreground hover:text-destructive"
						onClick={onRemove}
						aria-label="Remove photo"
					>
						<Trash2 className="size-3.5" />
					</Button>
				</div>
			</div>
		</div>
	);
}

function VideoCard({
	item,
	onRemove,
}: {
	item: AdminMediaItem;
	onRemove: () => void;
}) {
	const src = useResolvedMediaUrl(item);

	return (
		<div className="flex flex-col overflow-hidden rounded-lg border bg-card">
			{item.externalVideoUrl ? (
				<div className="flex items-center justify-between gap-3 p-3.5">
					<div className="flex min-w-0 items-center gap-2.5">
						<span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-brand">
							<Link2 className="size-4" />
						</span>
						<div className="min-w-0">
							<p className="truncate text-xs font-semibold">{item.name}</p>
							<a
								href={item.externalVideoUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="block truncate text-[11px] text-muted-foreground underline-offset-2 hover:underline"
							>
								{item.externalVideoUrl}
							</a>
						</div>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="admin-icon"
						className="text-muted-foreground hover:text-destructive"
						onClick={onRemove}
						aria-label="Remove video link"
					>
						<Trash2 className="size-4" />
					</Button>
				</div>
			) : (
				<>
					<div className="relative aspect-video bg-black">
						{src ? (
							<video
								src={src}
								controls
								playsInline
								className="size-full object-contain"
							>
								<track kind="captions" />
							</video>
						) : (
							<div className="grid size-full place-items-center text-muted-foreground">
								<Film className="size-6" />
							</div>
						)}
					</div>
					<div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs">
						<span className="truncate text-muted-foreground">
							{item.name}
							{item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ""}
						</span>
						<Button
							type="button"
							variant="ghost"
							size="admin-icon"
							className="size-7 text-muted-foreground hover:text-destructive"
							onClick={onRemove}
							aria-label="Remove video"
						>
							<Trash2 className="size-3.5" />
						</Button>
					</div>
				</>
			)}
		</div>
	);
}

export function MediaStep({
	draft,
	onChange,
}: {
	draft: VehicleDraftInput;
	onChange: (patch: Partial<VehicleDraftInput>) => void;
}) {
	const photoInputRef = useRef<HTMLInputElement | null>(null);
	const videoInputRef = useRef<HTMLInputElement | null>(null);
	const [dragOver, setDragOver] = useState(false);
	const [dragIndex, setDragIndex] = useState<number | null>(null);
	const [uploads, setUploads] = useState<UploadingFile[]>([]);
	const [videoUrlInput, setVideoUrlInput] = useState("");

	const photos = draft.media.filter((m) => m.kind === "photo");
	const videos = draft.media.filter((m) => m.kind === "video");

	const updateMediaList = (
		nextPhotos: AdminMediaItem[],
		nextVideos: AdminMediaItem[],
	) => {
		onChange({ media: [...nextPhotos, ...nextVideos] });
	};

	const ingestFiles = async (fileList: FileList | File[]) => {
		const files = Array.from(fileList);
		if (!files.length) return;

		const remainingPhotoSlots = Math.max(0, 60 - photos.length);
		let addedPhotos: AdminMediaItem[] = [];
		let addedVideos: AdminMediaItem[] = [];

		for (const file of files) {
			const isVideo = file.type.startsWith("video/");
			const isImage = file.type.startsWith("image/");
			if (!isVideo && !isImage) {
				toast.error(`Skipped unsupported file: ${file.name}`);
				continue;
			}
			if (isImage && addedPhotos.length >= remainingPhotoSlots) {
				toast.error("Maximum of 60 photos per vehicle reached");
				continue;
			}

			const uid = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
			const kind = isVideo ? "video" : "photo";

			setUploads((prev) => [
				...prev,
				{ id: uid, name: file.name, kind, progress: 5 },
			]);

			try {
				const dims = isImage ? await readImageDimensions(file) : null;
				const { signedUrl, path, publicUrl } = await createMediaUploadUrlFn({
					data: {
						folder: draft.stock || "drafts",
						filename: file.name,
						mimeType: file.type || (isVideo ? "video/mp4" : "image/jpeg"),
						sizeBytes: file.size,
					},
				});

				await uploadFileWithProgress(signedUrl, file, (pct) => {
					setUploads((prev) =>
						prev.map((u) => (u.id === uid ? { ...u, progress: pct } : u)),
					);
				});

				const item: AdminMediaItem = {
					id: uid,
					kind,
					storagePath: path,
					url: publicUrl,
					name: file.name,
					mimeType: file.type,
					sizeBytes: file.size,
					width: dims?.width,
					height: dims?.height,
					addedAt: new Date().toISOString(),
				};

				if (isImage) addedPhotos = [...addedPhotos, item];
				else addedVideos = [...addedVideos, item];
			} catch (err) {
				toast.error(
					err instanceof Error
						? `${file.name}: ${err.message}`
						: `Failed to upload ${file.name}`,
				);
			} finally {
				setUploads((prev) => prev.filter((u) => u.id !== uid));
			}
		}

		if (addedPhotos.length || addedVideos.length) {
			updateMediaList([...photos, ...addedPhotos], [...videos, ...addedVideos]);
			toast.success(
				`Added ${addedPhotos.length ? `${addedPhotos.length} photo(s)` : ""}${addedPhotos.length && addedVideos.length ? " and " : ""}${addedVideos.length ? `${addedVideos.length} video(s)` : ""}`,
			);
		}
	};

	const handleAddSamplePhotos = () => {
		const existingKeys = new Set(photos.map((p) => p.photoKey));
		const fresh: AdminMediaItem[] = SAMPLE_DEMO_PHOTO_KEYS.filter(
			(k) => !existingKeys.has(k),
		)
			.slice(0, 3)
			.map((key, idx) => ({
				id: `demo_${Date.now().toString(36)}_${idx}`,
				kind: "photo",
				photoKey: key,
				url: photoUrl(key, 1200),
				name: `${key}.jpg`,
				width: 1200,
				height: 800,
				addedAt: new Date().toISOString(),
			}));
		if (!fresh.length) {
			toast.info("Sample dealership photos already added");
			return;
		}
		updateMediaList([...photos, ...fresh], videos);
		toast.success(`Added ${fresh.length} sample 3:2 photos`);
	};

	const movePhoto = (index: number, delta: -1 | 1) => {
		const target = index + delta;
		if (target < 0 || target >= photos.length) return;
		const next = [...photos];
		const [item] = next.splice(index, 1);
		next.splice(target, 0, item);
		updateMediaList(next, videos);
	};

	const setCoverPhoto = (index: number) => {
		if (index <= 0 || index >= photos.length) return;
		const next = [...photos];
		const [item] = next.splice(index, 1);
		next.unshift(item);
		updateMediaList(next, videos);
		toast.success("Updated cover photo");
	};

	const removePhoto = (item: AdminMediaItem) => {
		if (item.storagePath) {
			deleteMediaObjectFn({ data: { storagePath: item.storagePath } }).catch(
				() => undefined,
			);
		}
		updateMediaList(
			photos.filter((p) => p.id !== item.id),
			videos,
		);
	};

	const removeVideo = (item: AdminMediaItem) => {
		if (item.storagePath) {
			deleteMediaObjectFn({ data: { storagePath: item.storagePath } }).catch(
				() => undefined,
			);
		}
		updateMediaList(
			photos,
			videos.filter((v) => v.id !== item.id),
		);
	};

	const handleAddVideoUrl = (e: React.FormEvent) => {
		e.preventDefault();
		const trimmed = videoUrlInput.trim();
		if (!trimmed) return;
		try {
			const parsed = new URL(trimmed);
			if (!["http:", "https:"].includes(parsed.protocol)) {
				throw new Error("Invalid protocol");
			}
		} catch {
			toast.error("Enter a valid YouTube, Vimeo, or video URL");
			return;
		}
		const item: AdminMediaItem = {
			id: `vurl_${Date.now().toString(36)}`,
			kind: "video",
			externalVideoUrl: trimmed,
			name: trimmed.includes("youtu")
				? "YouTube Walkaround"
				: trimmed.includes("vimeo")
					? "Vimeo Walkaround"
					: "External Video",
			addedAt: new Date().toISOString(),
		};
		updateMediaList(photos, [...videos, item]);
		setVideoUrlInput("");
		toast.success("Added video link");
	};

	return (
		<div className="space-y-5">
			{/* Photos Card */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
					<div>
						<CardTitle className="text-base">
							Photographs ({photos.length} / 60)
						</CardTitle>
						<CardDescription>
							Drag to reorder or use arrows on mobile. First photo is the
							listing cover. Landscape 3:2 photos work best.
						</CardDescription>
					</div>
					<Button
						type="button"
						variant="outline"
						size="admin-sm"
						onClick={handleAddSamplePhotos}
					>
						<ImagePlus className="size-3.5" />
						Add sample photos
					</Button>
				</CardHeader>

				<CardContent className="space-y-4 p-5">
					{/* Dropzone / Mobile camera picker */}
					{/* biome-ignore lint/a11y/noStaticElementInteractions: Drag-and-drop zone paired with an explicit accessible upload button inside */}
					<div
						onDragOver={(e) => {
							e.preventDefault();
							setDragOver(true);
						}}
						onDragLeave={() => setDragOver(false)}
						onDrop={(e) => {
							e.preventDefault();
							setDragOver(false);
							if (e.dataTransfer.files?.length) {
								ingestFiles(e.dataTransfer.files);
							}
						}}
						className={cn(
							"flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-7 text-center transition-colors",
							dragOver
								? "border-primary bg-brand-soft"
								: "border-border-strong bg-muted/25",
						)}
					>
						<Upload className="mb-2 size-5 text-muted-foreground" />
						<p className="text-sm font-medium">
							Drop photos here, or upload from phone or computer
						</p>
						<p className="mt-1 text-xs text-muted-foreground">
							JPG, PNG, WebP, HEIC · Select multiple files at once
						</p>
						<div className="mt-3.5 flex flex-wrap justify-center gap-2">
							<Button
								type="button"
								size="admin"
								onClick={() => photoInputRef.current?.click()}
							>
								<Camera className="size-4" />
								Select or take photos
							</Button>
						</div>
						<input
							ref={photoInputRef}
							type="file"
							accept="image/*"
							multiple
							className="hidden"
							onChange={(e) => {
								if (e.target.files?.length) {
									ingestFiles(e.target.files);
									e.target.value = "";
								}
							}}
						/>
					</div>

					{/* Active upload progress */}
					{uploads.filter((u) => u.kind === "photo").length > 0 && (
						<div className="space-y-2 rounded-md border bg-muted/30 p-3">
							{uploads
								.filter((u) => u.kind === "photo")
								.map((u) => (
									<div key={u.id} className="space-y-1">
										<div className="flex justify-between text-xs">
											<span className="truncate">{u.name}</span>
											<span className="tabular-nums text-muted-foreground">
												{u.progress}%
											</span>
										</div>
										<Progress value={u.progress} className="h-1.5" />
									</div>
								))}
						</div>
					)}

					{/* Photo Grid */}
					{photos.length > 0 && (
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
							{photos.map((item, idx) => (
								<PhotoTile
									key={item.id}
									item={item}
									index={idx}
									total={photos.length}
									onSetCover={() => setCoverPhoto(idx)}
									onMove={(delta) => movePhoto(idx, delta)}
									onRemove={() => removePhoto(item)}
									onDragStart={() => setDragIndex(idx)}
									onDragOver={(e) => e.preventDefault()}
									onDrop={() => {
										if (dragIndex === null || dragIndex === idx) return;
										const next = [...photos];
										const [moved] = next.splice(dragIndex, 1);
										next.splice(idx, 0, moved);
										updateMediaList(next, videos);
										setDragIndex(null);
									}}
								/>
							))}
						</div>
					)}
				</CardContent>
			</Card>

			{/* Videos Card */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">
						Walkaround videos ({videos.length})
					</CardTitle>
					<CardDescription>
						Upload MP4 / MOV walkaround clips from your phone or paste a YouTube
						/ Vimeo link.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4 p-5">
					<div className="flex flex-col gap-2.5 sm:flex-row">
						<Button
							type="button"
							variant="outline"
							size="admin"
							onClick={() => videoInputRef.current?.click()}
							className="shrink-0"
						>
							<Video className="size-4" />
							Upload video file
						</Button>
						<input
							ref={videoInputRef}
							type="file"
							accept="video/*"
							multiple
							className="hidden"
							onChange={(e) => {
								if (e.target.files?.length) {
									ingestFiles(e.target.files);
									e.target.value = "";
								}
							}}
						/>

						<form onSubmit={handleAddVideoUrl} className="flex flex-1 gap-2">
							<Input
								value={videoUrlInput}
								onChange={(e) => setVideoUrlInput(e.target.value)}
								placeholder="Or paste YouTube / Vimeo URL…"
							/>
							<Button type="submit" variant="outline" size="admin">
								Add link
							</Button>
						</form>
					</div>

					{uploads.filter((u) => u.kind === "video").length > 0 && (
						<div className="space-y-2 rounded-md border bg-muted/30 p-3">
							{uploads
								.filter((u) => u.kind === "video")
								.map((u) => (
									<div key={u.id} className="space-y-1">
										<div className="flex justify-between text-xs">
											<span className="truncate">{u.name}</span>
											<span className="tabular-nums text-muted-foreground">
												{u.progress}%
											</span>
										</div>
										<Progress value={u.progress} className="h-1.5" />
									</div>
								))}
						</div>
					)}

					{videos.length > 0 && (
						<div className="grid gap-3 sm:grid-cols-2">
							{videos.map((v) => (
								<VideoCard
									key={v.id}
									item={v}
									onRemove={() => removeVideo(v)}
								/>
							))}
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
