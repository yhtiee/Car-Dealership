import { cn } from "cn";
import {
	Copy,
	ImageIcon,
	ImagePlus,
	Loader2,
	MoreHorizontal,
	Pencil,
	PlusSquare,
	Star,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	adminDeleteBlogMediaFn,
	adminUpdateBlogMediaFn,
} from "#/server/blog.functions";
import type { AdminBlogMedia } from "#/types/blog";

export function MediaPanel({
	media,
	postId,
	usedUrls,
	coverUrl,
	uploading,
	onUploadClick,
	onInsert,
	onSetCover,
	onMediaChange,
}: {
	media: AdminBlogMedia[];
	postId: string | null;
	/** Image URLs used in the current (unsaved) body. */
	usedUrls: Set<string>;
	coverUrl: string;
	uploading: number;
	onUploadClick: () => void;
	onInsert: (m: AdminBlogMedia) => void;
	onSetCover: (m: AdminBlogMedia) => void;
	onMediaChange: (next: AdminBlogMedia[]) => void;
}) {
	const [tab, setTab] = useState<"post" | "library">("post");
	const [editing, setEditing] = useState<AdminBlogMedia | null>(null);
	const [altDraft, setAltDraft] = useState("");
	const [deleting, setDeleting] = useState<{
		media: AdminBlogMedia;
		inUse: boolean;
	} | null>(null);
	const [busy, setBusy] = useState(false);

	const forPost = media.filter(
		(m) =>
			(postId && m.postId === postId) ||
			usedUrls.has(m.publicUrl) ||
			m.publicUrl === coverUrl,
	);
	const shown = tab === "post" ? forPost : media;

	const saveAlt = async () => {
		if (!editing) return;
		setBusy(true);
		try {
			const updated = await adminUpdateBlogMediaFn({
				data: { id: editing.id, altText: altDraft },
			});
			onMediaChange(media.map((m) => (m.id === updated.id ? updated : m)));
			toast.success("Alt text saved");
			setEditing(null);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save alt text",
			);
		} finally {
			setBusy(false);
		}
	};

	const remove = async (m: AdminBlogMedia, force: boolean) => {
		setBusy(true);
		try {
			const res = await adminDeleteBlogMediaFn({ data: { id: m.id, force } });
			if (!res.ok && res.inUse) {
				setDeleting({ media: m, inUse: true });
				return;
			}
			onMediaChange(media.filter((x) => x.id !== m.id));
			toast.success("Image deleted");
			setDeleting(null);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not delete image",
			);
		} finally {
			setBusy(false);
		}
	};

	const inCurrentPost = (m: AdminBlogMedia) =>
		usedUrls.has(m.publicUrl) || m.publicUrl === coverUrl;

	return (
		<div className="space-y-3">
			<div className="flex items-center justify-between gap-2">
				<div className="inline-flex rounded-md border p-0.5 text-xs">
					{(
						[
							["post", `This post (${forPost.length})`],
							["library", `Library (${media.length})`],
						] as const
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => setTab(key)}
							className={cn(
								"rounded px-2 py-1 font-medium transition-colors",
								tab === key
									? "bg-primary text-primary-foreground"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{label}
						</button>
					))}
				</div>
				<Button
					type="button"
					size="admin-sm"
					variant="outline"
					onClick={onUploadClick}
					disabled={uploading > 0}
				>
					{uploading > 0 ? (
						<Loader2 className="size-3.5 animate-spin" />
					) : (
						<ImagePlus className="size-3.5" />
					)}
					Upload
				</Button>
			</div>

			{shown.length === 0 ? (
				<div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
					<ImageIcon className="size-5 opacity-60" />
					{tab === "post"
						? "No images in this post yet. Upload, paste or drop one into the text."
						: "No blog images uploaded yet."}
				</div>
			) : (
				<ul className="grid grid-cols-3 gap-2">
					{shown.map((m) => (
						<li key={m.id} className="group relative">
							<button
								type="button"
								onClick={() => onInsert(m)}
								title="Insert into article"
								className={cn(
									"block aspect-square w-full overflow-hidden rounded-md border bg-muted",
									m.publicUrl === coverUrl && "ring-2 ring-primary",
								)}
							>
								<img
									src={m.publicUrl}
									alt={m.altText}
									loading="lazy"
									className="size-full object-cover"
								/>
							</button>
							{!m.altText && (
								<span className="pointer-events-none absolute bottom-1 left-1 rounded bg-amber-500 px-1 text-[10px] font-semibold text-white">
									No alt
								</span>
							)}
							{m.publicUrl === coverUrl && (
								<span className="pointer-events-none absolute top-1 left-1 rounded bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
									Cover
								</span>
							)}
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<button
										type="button"
										aria-label="Image actions"
										className="absolute top-1 right-1 rounded bg-background/90 p-0.5 opacity-0 shadow transition-opacity group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100"
									>
										<MoreHorizontal className="size-4" />
									</button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuItem onSelect={() => onInsert(m)}>
										<PlusSquare className="size-4" /> Insert into article
									</DropdownMenuItem>
									<DropdownMenuItem onSelect={() => onSetCover(m)}>
										<Star className="size-4" /> Use as cover
									</DropdownMenuItem>
									<DropdownMenuItem
										onSelect={() => {
											setEditing(m);
											setAltDraft(m.altText);
										}}
									>
										<Pencil className="size-4" /> Edit alt text
									</DropdownMenuItem>
									<DropdownMenuItem
										onSelect={() => {
											void navigator.clipboard
												.writeText(m.publicUrl)
												.then(() => toast.success("Image URL copied"));
										}}
									>
										<Copy className="size-4" /> Copy URL
									</DropdownMenuItem>
									<DropdownMenuSeparator />
									<DropdownMenuItem
										variant="destructive"
										onSelect={() =>
											setDeleting({ media: m, inUse: inCurrentPost(m) })
										}
									>
										<Trash2 className="size-4" /> Delete
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</li>
					))}
				</ul>
			)}

			<Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Image alt text</DialogTitle>
						<DialogDescription>
							Describe the photo for screen readers and search engines, e.g.
							“Silver 2018 Toyota RAV4 parked at the Everett lot”.
						</DialogDescription>
					</DialogHeader>
					{editing && (
						<img
							src={editing.publicUrl}
							alt=""
							className="max-h-48 w-full rounded-md object-contain"
						/>
					)}
					<div className="space-y-1.5">
						<Label htmlFor="media-alt">Alt text</Label>
						<Input
							id="media-alt"
							value={altDraft}
							maxLength={200}
							onChange={(e) => setAltDraft(e.target.value)}
						/>
						<p className="text-xs text-muted-foreground">
							This is the default alt text when you insert the image. Images
							already in the article keep the text between the [ ] brackets.
						</p>
					</div>
					<DialogFooter>
						<Button
							variant="outline"
							size="admin"
							onClick={() => setEditing(null)}
						>
							Cancel
						</Button>
						<Button size="admin" onClick={saveAlt} disabled={busy}>
							Save
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={!!deleting}
				onOpenChange={(o) => !o && setDeleting(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete this image?</AlertDialogTitle>
						<AlertDialogDescription>
							{deleting?.inUse
								? "This image is still used in a post (in the text or as a cover). Deleting it will leave a broken image there. Remove it from the post first, or delete it anyway."
								: "The image will be removed from storage. This cannot be undone."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={busy}
							onClick={(e) => {
								e.preventDefault();
								if (deleting) void remove(deleting.media, deleting.inUse);
							}}
						>
							{deleting?.inUse ? "Delete anyway" : "Delete"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
