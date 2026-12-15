import { useBlocker, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import {
	CalendarClock,
	Check,
	CircleAlert,
	ExternalLink,
	ImagePlus,
	Loader2,
	Settings2,
	Trash2,
	X,
} from "lucide-react";
import {
	type ClipboardEvent,
	type DragEvent,
	type KeyboardEvent as ReactKeyboardEvent,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import { Markdown } from "#/components/blog/markdown";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { Textarea } from "#/components/ui/textarea";
import { invalidateAdminCache } from "#/lib/admin/query-cache";
import { imageMarkdown, insertBlock } from "#/lib/blog/editor-actions";
import {
	extractHeadings,
	firstParagraphText,
	parseMarkdown,
	readingMinutes,
	referencedImageUrls,
	wordCount,
} from "#/lib/blog/markdown";
import {
	BLOG_CATEGORIES,
	BLOG_IMAGE_MIME_TYPES,
	blogDisplayStatus,
	blogSlug,
	SEO_DESCRIPTION_MAX,
	SEO_TITLE_MAX,
} from "#/lib/blog/posts";
import { useFormHistory } from "#/lib/blog/use-form-history";
import { site } from "#/lib/site";
import { adminSaveBlogPostFn } from "#/server/blog.functions";
import type { AdminBlogMedia, AdminBlogPost } from "#/types/blog";
import { uploadBlogImage } from "./blog-image-upload";
import { applyEdit, MarkdownToolbar } from "./markdown-toolbar";
import { MediaPanel } from "./media-panel";

interface FormState {
	title: string;
	slug: string;
	excerpt: string;
	contentMd: string;
	coverImageUrl: string;
	coverImageAlt: string;
	coverStoragePath: string;
	seoTitle: string;
	seoDescription: string;
	targetKeyword: string;
	category: string;
	tagsText: string;
	authorName: string;
	/** datetime-local value ("2026-12-14T09:30"), empty = publish now */
	publishAtLocal: string;
}

function toLocalInput(iso: string | null): string {
	if (!iso) return "";
	const d = new Date(iso);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toForm(post: AdminBlogPost | null): FormState {
	return {
		title: post?.title ?? "",
		slug: post?.slug ?? "",
		excerpt: post?.excerpt ?? "",
		contentMd: post?.contentMd ?? "",
		coverImageUrl: post?.coverImageUrl ?? "",
		coverImageAlt: post?.coverImageAlt ?? "",
		coverStoragePath: post?.coverStoragePath ?? "",
		seoTitle: post?.seoTitle ?? "",
		seoDescription: post?.seoDescription ?? "",
		targetKeyword: post?.targetKeyword ?? "",
		category: post?.category ?? "",
		tagsText: (post?.tags ?? []).join(", "),
		authorName: post?.authorName ?? "Auto Royal Team",
		publishAtLocal: toLocalInput(post?.publishedAt ?? null),
	};
}

function Counter({ value, max }: { value: number; max: number }) {
	return (
		<span
			className={cn(
				"text-xs tabular-nums",
				value > max ? "font-medium text-destructive" : "text-muted-foreground",
			)}
		>
			{value}/{max}
		</span>
	);
}

function Section({
	title,
	children,
	action,
}: {
	title: string;
	children: React.ReactNode;
	action?: React.ReactNode;
}) {
	return (
		<section>
			<div className="mb-3 flex min-h-8 items-center justify-between gap-2">
				<h2 className="text-sm font-semibold">{title}</h2>
				{action}
			</div>
			<div className="space-y-3">{children}</div>
		</section>
	);
}

type View = "write" | "split" | "preview";
type SettingsTab = "publishing" | "cover" | "images" | "seo";

const SETTINGS_TABS: [SettingsTab, string][] = [
	["publishing", "Publishing"],
	["cover", "Cover"],
	["images", "Images"],
	["seo", "SEO"],
];

let uploadSeq = 0;

export function PostEditor({
	post: initialPost,
	media: initialMedia,
	imageOrigins,
}: {
	post: AdminBlogPost | null;
	media: AdminBlogMedia[];
	imageOrigins: string[];
}) {
	const navigate = useNavigate();
	const [post, setPost] = useState<AdminBlogPost | null>(initialPost);
	/* Every change is an undo step (typing in one field merges into one step
	   per burst); Ctrl+Z / Ctrl+Shift+Z and the toolbar buttons walk it. */
	const history = useFormHistory<FormState>(() => toForm(initialPost));
	const form = history.value;
	const setForm = history.set;
	const [saved, setSaved] = useState<string>(() =>
		JSON.stringify(toForm(initialPost)),
	);
	const [slugTouched, setSlugTouched] = useState(Boolean(initialPost));
	const [media, setMedia] = useState(initialMedia);
	const [view, setView] = useState<View>("write");
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [settingsTab, setSettingsTab] = useState<SettingsTab>("publishing");
	/** Caret to restore in the article after the drawer closes (image insert). */
	const pendingCaretRef = useRef<{ start: number; end: number } | null>(null);
	const openSettings = (tab: SettingsTab) => {
		setSettingsTab(tab);
		setSettingsOpen(true);
	};

	/* Sticky layout: the page header and the article tools stay pinned while
	   the page scrolls. Their heights change (wrapping, hint chips), so they're
	   measured into CSS variables that the sticky offsets below use. */
	const rootRef = useRef<HTMLDivElement>(null);
	const headerRef = useRef<HTMLDivElement>(null);
	const toolsRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const root = rootRef.current;
		const header = headerRef.current;
		const tools = toolsRef.current;
		if (!root || !header || !tools) return;
		const measure = () => {
			root.style.setProperty("--post-header-h", `${header.offsetHeight}px`);
			root.style.setProperty("--post-tools-h", `${tools.offsetHeight}px`);
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(header);
		ro.observe(tools);
		return () => ro.disconnect();
	}, []);

	/* The text box grows with the article instead of scrolling inside itself. */
	const growTextarea = () => {
		const ta = textareaRef.current;
		if (!ta) return;
		const y = window.scrollY;
		ta.style.height = "auto";
		ta.style.height = `${ta.scrollHeight}px`;
		// Collapsing to "auto" can clamp the page scroll; put it back.
		if (window.scrollY !== y) window.scrollTo({ top: y });
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the text or layout changes
	useLayoutEffect(growTextarea, [form.contentMd, view]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the textarea remounts when the view changes
	useEffect(() => {
		const ta = textareaRef.current;
		if (!ta) return;
		let width = ta.clientWidth;
		const ro = new ResizeObserver(() => {
			if (ta.clientWidth !== width) {
				width = ta.clientWidth;
				growTextarea();
			}
		});
		ro.observe(ta);
		return () => ro.disconnect();
	}, [view]);
	const [saving, setSaving] = useState<null | "draft" | "published">(null);
	const [uploading, setUploading] = useState(0);
	const [dragOver, setDragOver] = useState(false);
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const bodyFileRef = useRef<HTMLInputElement>(null);
	const coverFileRef = useRef<HTMLInputElement>(null);
	const skipBlockRef = useRef(false);

	const postId = post?.id ?? null;
	const dirty = JSON.stringify(form) !== saved;
	/** Typing into a field: quick keystrokes merge into one undo step. */
	const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
		setForm((f) => (f[key] === value ? f : { ...f, [key]: value }), {
			coalesce: key,
		});
	/** Toolbar and insert actions: always their own undo step. */
	const setBody = (contentMd: string) =>
		setForm((f) => (f.contentMd === contentMd ? f : { ...f, contentMd }));

	/* After undo/redo, put the caret where the article changed. */
	const caretFromRef = useRef<string | null>(null);
	const undo = () => {
		caretFromRef.current = form.contentMd;
		history.undo();
	};
	const redo = () => {
		caretFromRef.current = form.contentMd;
		history.redo();
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs after each history change
	useLayoutEffect(() => {
		const prev = caretFromRef.current;
		caretFromRef.current = null;
		const ta = textareaRef.current;
		if (prev === null || prev === form.contentMd || settingsOpen || !ta) return;
		const next = form.contentMd;
		let p = 0;
		while (p < prev.length && p < next.length && prev[p] === next[p]) p++;
		let q = 0;
		while (
			q < prev.length - p &&
			q < next.length - p &&
			prev[prev.length - 1 - q] === next[next.length - 1 - q]
		)
			q++;
		ta.focus();
		ta.setSelectionRange(p, next.length - q);
	}, [form]);

	const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
		if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
		const key = e.key.toLowerCase();
		if (key === "z") {
			e.preventDefault();
			if (e.shiftKey) redo();
			else undo();
		} else if (key === "y" && e.ctrlKey) {
			e.preventDefault();
			redo();
		}
	};

	useBlocker({
		shouldBlockFn: () => {
			if (skipBlockRef.current || !dirty) return false;
			return !window.confirm("You have unsaved changes. Leave without saving?");
		},
		enableBeforeUnload: () => dirty && !skipBlockRef.current,
	});

	/* ----------------------------- Derived data ----------------------------- */

	const blocks = useMemo(() => parseMarkdown(form.contentMd), [form.contentMd]);
	const usedUrls = useMemo(
		() => new Set(referencedImageUrls(form.contentMd)),
		[form.contentMd],
	);
	const imageMeta = useMemo(
		() =>
			Object.fromEntries(
				media.map((m) => [m.publicUrl, { width: m.width, height: m.height }]),
			),
		[media],
	);
	const words = useMemo(() => wordCount(form.contentMd), [form.contentMd]);
	const effectiveSlug = blogSlug(form.slug || form.title);
	const effectiveSeoTitle = form.seoTitle || form.title;
	const effectiveDescription = form.seoDescription || form.excerpt;
	const fullSeoTitle = effectiveSeoTitle.includes(site.name)
		? effectiveSeoTitle
		: `${effectiveSeoTitle} | ${site.name}`;

	const seoChecks = useMemo(() => {
		const k = form.targetKeyword.trim().toLowerCase();
		if (!k) return [];
		const has = (s: string) => s.toLowerCase().includes(k);
		const headings = extractHeadings(blocks)
			.map((h) => h.text)
			.join(" ");
		return [
			{ label: "Keyword in SEO title", ok: has(effectiveSeoTitle) },
			{ label: "Keyword in meta description", ok: has(effectiveDescription) },
			{
				label: "Keyword in first paragraph",
				ok: has(firstParagraphText(form.contentMd)),
			},
			{ label: "Keyword in a subheading", ok: has(headings) },
			{
				label: "Keyword in URL",
				ok: effectiveSlug.includes(blogSlug(form.targetKeyword)),
			},
		];
	}, [
		form.targetKeyword,
		form.contentMd,
		blocks,
		effectiveSeoTitle,
		effectiveDescription,
		effectiveSlug,
	]);

	const missingAlt = blocks.some((b) => b.type === "image" && !b.alt.trim());
	const displayStatus = post
		? blogDisplayStatus(
				post.status,
				form.publishAtLocal
					? new Date(form.publishAtLocal).toISOString()
					: post.publishedAt,
			)
		: "draft";
	const futurePublish =
		Boolean(form.publishAtLocal) &&
		new Date(form.publishAtLocal).getTime() > Date.now();

	/* -------------------------------- Images -------------------------------- */

	const insertImageFiles = async (files: File[]) => {
		const images = files.filter((f) => f.type.startsWith("image/"));
		if (images.length === 0) {
			toast.error("Only image files can be added.");
			return;
		}
		for (const file of images) {
			const token = `uploading-${++uploadSeq}`;
			const placeholder = `![Uploading ${file.name.replace(/[[\]]/g, "")}…](#${token})`;
			const ta = textareaRef.current;
			setForm((f) => {
				const s = ta?.selectionStart ?? f.contentMd.length;
				const e = ta?.selectionEnd ?? f.contentMd.length;
				return {
					...f,
					contentMd: insertBlock(f.contentMd, s, e, placeholder).value,
				};
			});
			setUploading((n) => n + 1);
			try {
				const m = await uploadBlogImage(file, { postId });
				setMedia((list) => [m, ...list.filter((x) => x.id !== m.id)]);
				setForm(
					(f) => ({
						...f,
						contentMd: f.contentMd.replace(
							placeholder,
							imageMarkdown(m.altText, m.publicUrl),
						),
					}),
					{ silent: true },
				);
				if (!m.altText) {
					toast.info(
						"Image added. Describe it between the [ ] brackets (alt text).",
					);
				}
			} catch (err) {
				setForm(
					(f) => ({
						...f,
						contentMd: f.contentMd
							.replace(`${placeholder}\n`, "")
							.replace(placeholder, ""),
					}),
					{ silent: true },
				);
				toast.error(err instanceof Error ? err.message : "Upload failed");
			} finally {
				setUploading((n) => n - 1);
			}
		}
	};

	const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
		const files = Array.from(e.clipboardData.files).filter((f) =>
			f.type.startsWith("image/"),
		);
		if (files.length) {
			e.preventDefault();
			void insertImageFiles(files);
		}
	};

	const onDrop = (e: DragEvent<HTMLTextAreaElement>) => {
		setDragOver(false);
		const files = Array.from(e.dataTransfer.files);
		if (files.length) {
			e.preventDefault();
			void insertImageFiles(files);
		}
	};

	const insertExisting = (m: AdminBlogMedia) => {
		const ta = textareaRef.current;
		const s = ta?.selectionStart ?? form.contentMd.length;
		const e = ta?.selectionEnd ?? form.contentMd.length;
		const edit = insertBlock(
			form.contentMd,
			s,
			e,
			imageMarkdown(m.altText, m.publicUrl),
		);
		if (settingsOpen) {
			// The drawer traps focus; restore the caret once it has closed.
			setBody(edit.value);
			pendingCaretRef.current = {
				start: edit.selectionStart,
				end: edit.selectionEnd,
			};
			setSettingsOpen(false);
			if (view === "preview") setView("write");
			return;
		}
		applyEdit(ta, edit, setBody);
	};

	const setCover = (m: AdminBlogMedia) => {
		setForm((f) => ({
			...f,
			coverImageUrl: m.publicUrl,
			coverStoragePath: m.storagePath,
			coverImageAlt: f.coverImageAlt || m.altText,
		}));
	};

	const uploadCover = async (file: File) => {
		setUploading((n) => n + 1);
		try {
			const m = await uploadBlogImage(file, {
				postId,
				altText: form.coverImageAlt || undefined,
			});
			setMedia((list) => [m, ...list]);
			setCover(m);
			toast.success("Cover image uploaded");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Upload failed");
		} finally {
			setUploading((n) => n - 1);
		}
	};

	/* --------------------------------- Save --------------------------------- */

	const save = async (status: "draft" | "published") => {
		if (uploading > 0) {
			toast.error("Wait for image uploads to finish.");
			return;
		}
		setSaving(status);
		try {
			const tags = form.tagsText
				.split(",")
				.map((t) => t.trim())
				.filter(Boolean)
				.slice(0, 12);
			const res = await adminSaveBlogPostFn({
				data: {
					id: postId ?? undefined,
					title: form.title,
					slug: form.slug,
					excerpt: form.excerpt,
					contentMd: form.contentMd,
					coverImageUrl: form.coverImageUrl,
					coverImageAlt: form.coverImageAlt,
					coverStoragePath: form.coverStoragePath,
					seoTitle: form.seoTitle,
					seoDescription: form.seoDescription,
					targetKeyword: form.targetKeyword,
					category: form.category,
					tags,
					authorName: form.authorName,
					status,
					publishedAt: form.publishAtLocal
						? new Date(form.publishAtLocal).toISOString()
						: null,
				},
			});
			const next = toForm(res.post);
			setPost(res.post);
			// Not an undo step: earlier edits stay undoable after saving.
			setForm(next, { silent: true });
			setSaved(JSON.stringify(next));
			setSlugTouched(true);
			setMedia((list) =>
				list.map((m) =>
					!m.postId &&
					(usedUrls.has(m.publicUrl) || m.publicUrl === form.coverImageUrl)
						? { ...m, postId: res.post.id }
						: m,
				),
			);
			invalidateAdminCache("admin:blog");

			const live = blogDisplayStatus(res.post.status, res.post.publishedAt);
			toast.success(
				status === "draft"
					? post?.status === "published"
						? "Unpublished and saved as a draft"
						: "Draft saved"
					: live === "scheduled"
						? "Post scheduled"
						: post?.status === "published"
							? "Post updated"
							: "Post published",
			);

			if (!postId) {
				skipBlockRef.current = true;
				await navigate({
					to: "/admin/blog/$id",
					params: { id: res.post.id },
					replace: true,
				});
				skipBlockRef.current = false;
			}
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save the post",
			);
		} finally {
			setSaving(null);
		}
	};

	/* --------------------------- Settings hints ---------------------------- */

	const failingSeo = seoChecks.filter((c) => !c.ok).length;
	const hints: { label: string; tab: SettingsTab }[] = [];
	if (!form.coverImageUrl)
		hints.push({ label: "No cover image", tab: "cover" });
	else if (!form.coverImageAlt.trim())
		hints.push({ label: "Cover alt text missing", tab: "cover" });
	if (!form.category.trim())
		hints.push({ label: "No category", tab: "publishing" });
	if (!form.excerpt.trim()) hints.push({ label: "No summary", tab: "seo" });
	if (!form.targetKeyword.trim())
		hints.push({ label: "No target keyword", tab: "seo" });
	else if (failingSeo > 0)
		hints.push({
			label: `${failingSeo} SEO ${failingSeo === 1 ? "tip" : "tips"}`,
			tab: "seo",
		});
	const tabHasHint = (tab: SettingsTab) => hints.some((h) => h.tab === tab);

	/* -------------------------------- Render -------------------------------- */

	const isPublished = post?.status === "published";
	const statusBadge = {
		draft: <Badge variant="outline">Draft</Badge>,
		scheduled: (
			<Badge className="bg-amber-500 text-white">
				<CalendarClock className="size-3" /> Scheduled
			</Badge>
		),
		published: (
			<Badge className="bg-emerald-600 text-white">
				<Check className="size-3" /> Published
			</Badge>
		),
	}[displayStatus];

	const saveButtons = (
		<>
			<Button
				variant="outline"
				size="admin"
				disabled={saving !== null}
				onClick={() => void save("draft")}
			>
				{saving === "draft" && <Loader2 className="size-4 animate-spin" />}
				{isPublished ? "Unpublish" : "Save draft"}
			</Button>
			<Button
				size="admin"
				disabled={saving !== null || !form.title.trim()}
				onClick={() => void save("published")}
			>
				{saving === "published" && <Loader2 className="size-4 animate-spin" />}
				{isPublished ? "Update" : futurePublish ? "Schedule" : "Publish"}
			</Button>
		</>
	);

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: catches Ctrl+Z from every field in the editor, drawer included
		<div ref={rootRef} className="space-y-4" onKeyDown={onKeyDown}>
			{/* Header: sticks under the admin top bar while scrolling */}
			<div
				ref={headerRef}
				className="sticky top-15 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur-sm lg:-mx-6 lg:px-6"
			>
				<div className="flex min-w-0 items-start gap-3">
					<div className="min-w-0">
						<div className="flex items-center gap-2">
							<h1 className="truncate text-2xl font-semibold tracking-tight">
								{post ? "Edit post" : "New post"}
							</h1>
							{statusBadge}
							{dirty && (
								<span className="text-xs text-muted-foreground">
									Unsaved changes
								</span>
							)}
						</div>
						<p className="mt-0.5 text-sm text-muted-foreground">
							{words.toLocaleString()} words · {readingMinutes(form.contentMd)}{" "}
							min read
						</p>
						{hints.length > 0 && (
							<div className="mt-2 flex flex-wrap gap-1.5">
								{hints.map((h) => (
									<button
										key={h.label}
										type="button"
										onClick={() => openSettings(h.tab)}
										className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
									>
										<CircleAlert className="size-3 text-amber-500" />
										{h.label}
									</button>
								))}
							</div>
						)}
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{post && displayStatus === "published" && (
						<Button asChild variant="outline" size="admin">
							<a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer">
								<ExternalLink className="size-4" /> View
							</a>
						</Button>
					)}
					<Button
						variant="outline"
						size="admin"
						aria-label="Post settings"
						onClick={() => openSettings(settingsTab)}
					>
						<Settings2 className="size-4" />
						<span className="hidden sm:inline">Settings</span>
						{hints.length > 0 && (
							<span className="rounded-sm bg-amber-500/15 px-1.5 text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-300">
								{hints.length}
							</span>
						)}
					</Button>
					{saveButtons}
				</div>
			</div>

			<div className="min-w-0 space-y-4">
				<Card className="gap-3 p-4">
					<div className="space-y-1.5">
						<Label htmlFor="post-title">Title</Label>
						<Input
							id="post-title"
							value={form.title}
							maxLength={160}
							placeholder="e.g. Best Used SUVs Under $20,000 in 2026"
							className="h-11 text-base font-medium"
							onChange={(e) => {
								const title = e.target.value;
								setForm(
									(f) => ({
										...f,
										title,
										slug: slugTouched ? f.slug : blogSlug(title),
									}),
									{ coalesce: "title" },
								);
							}}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="post-slug">URL</Label>
						<div className="flex items-center rounded-md border bg-muted/40 text-sm focus-within:ring-2 focus-within:ring-ring">
							<span className="shrink-0 pl-3 text-muted-foreground">
								/blog/
							</span>
							<input
								id="post-slug"
								value={form.slug}
								maxLength={100}
								className="h-9 min-w-0 flex-1 bg-transparent pr-3 outline-none"
								onChange={(e) => {
									setSlugTouched(true);
									set(
										"slug",
										e.target.value.toLowerCase().replace(/\s+/g, "-"),
									);
								}}
								onBlur={() => set("slug", blogSlug(form.slug || form.title))}
							/>
						</div>
						{isPublished && post && effectiveSlug !== post.slug && (
							<p className="text-xs text-amber-600">
								Changing the URL of a published post breaks links people already
								shared.
							</p>
						)}
					</div>
				</Card>

				<Card className="gap-0 overflow-clip p-0">
					{/* Article tools: pinned under the page header while writing */}
					<div
						ref={toolsRef}
						className="sticky top-[calc(3.75rem_+_var(--post-header-h,0px))] z-10 rounded-t-lg border-b bg-card"
					>
						<div className="flex items-center justify-between border-b px-3 py-2">
							<span className="text-sm font-semibold">Article</span>
							<div className="inline-flex rounded-md border p-0.5 text-xs">
								{(
									[
										["write", "Write"],
										["split", "Split"],
										["preview", "Preview"],
									] as const
								).map(([key, label]) => (
									<button
										key={key}
										type="button"
										onClick={() => setView(key)}
										className={cn(
											"rounded px-2.5 py-1 font-medium transition-colors",
											key === "split" && "hidden lg:block",
											view === key
												? "bg-primary text-primary-foreground"
												: "text-muted-foreground hover:text-foreground",
										)}
									>
										{label}
									</button>
								))}
							</div>
						</div>
						{view !== "preview" && (
							<MarkdownToolbar
								textareaRef={textareaRef}
								value={form.contentMd}
								onChange={setBody}
								onUndo={undo}
								onRedo={redo}
								canUndo={history.canUndo}
								canRedo={history.canRedo}
								onPickImage={() => bodyFileRef.current?.click()}
								onOpenLibrary={() => openSettings("images")}
							/>
						)}
					</div>
					<div className={cn("grid", view === "split" && "lg:grid-cols-2")}>
						{view !== "preview" && (
							<div
								className={cn("relative", view === "split" && "lg:border-r")}
							>
								<Textarea
									ref={textareaRef}
									value={form.contentMd}
									onChange={(e) => set("contentMd", e.target.value)}
									onPaste={onPaste}
									onDrop={onDrop}
									onDragOver={(e) => {
										if (e.dataTransfer.types.includes("Files")) {
											e.preventDefault();
											setDragOver(true);
										}
									}}
									onDragLeave={() => setDragOver(false)}
									spellCheck
									aria-label="Article body (Markdown)"
									placeholder={
										"Start writing…\n\n## A section heading\n\nA paragraph with **bold** text and a [link](/inventory).\n\n- A bullet point"
									}
									rows={1}
									className="min-h-[65vh] resize-none overflow-hidden rounded-none border-0 font-mono text-[13px] leading-relaxed shadow-none focus-visible:ring-0"
								/>
								{dragOver && (
									<div className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 text-sm font-medium text-primary">
										<ImagePlus className="mr-2 size-4" /> Drop to upload image
									</div>
								)}
							</div>
						)}
						{view !== "write" && (
							<div
								className={cn(
									"px-5 py-4",
									view === "split"
										? // Split: the preview pins beside the text and scrolls on its own.
											"hidden overflow-y-auto lg:sticky lg:top-[calc(3.75rem_+_var(--post-header-h,0px)_+_var(--post-tools-h,0px))] lg:block lg:max-h-[calc(100vh_-_3.75rem_-_var(--post-header-h,0px)_-_var(--post-tools-h,0px))] lg:self-start"
										: "min-h-[65vh]",
								)}
							>
								{form.title && (
									<h1 className="mb-6 text-3xl font-semibold tracking-tight">
										{form.title}
									</h1>
								)}
								{form.contentMd.trim() ? (
									<Markdown
										source={form.contentMd}
										imageOrigins={imageOrigins}
										imageMeta={imageMeta}
									/>
								) : (
									<p className="text-sm text-muted-foreground">
										Nothing to preview yet.
									</p>
								)}
							</div>
						)}
					</div>
					{missingAlt && (
						<div className="flex items-center gap-2 border-t bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
							<CircleAlert className="size-4 shrink-0" />
							An image has no alt text. Describe it between the brackets:
							<code className="rounded bg-background/60 px-1">
								![describe the photo](…)
							</code>
						</div>
					)}
				</Card>
			</div>

			<Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
				<SheetContent
					className="w-full gap-0 p-0 sm:max-w-md"
					onCloseAutoFocus={(e) => {
						const caret = pendingCaretRef.current;
						const ta = textareaRef.current;
						if (!caret || !ta) return;
						e.preventDefault();
						pendingCaretRef.current = null;
						ta.focus();
						ta.setSelectionRange(caret.start, caret.end);
					}}
				>
					<SheetHeader className="border-b">
						<SheetTitle>Post settings</SheetTitle>
						<SheetDescription>
							Publishing details, cover, images and search settings.
						</SheetDescription>
					</SheetHeader>
					<Tabs
						value={settingsTab}
						onValueChange={(v) => setSettingsTab(v as SettingsTab)}
						className="flex min-h-0 flex-1 flex-col gap-0"
					>
						<div className="border-b px-4 py-3">
							<TabsList className="grid w-full grid-cols-4">
								{SETTINGS_TABS.map(([key, label]) => (
									<TabsTrigger key={key} value={key} className="gap-1">
										{label}
										{tabHasHint(key) && (
											<>
												<span
													className="size-1.5 rounded-full bg-amber-500"
													aria-hidden
												/>
												<span className="sr-only">(needs attention)</span>
											</>
										)}
									</TabsTrigger>
								))}
							</TabsList>
						</div>
						<div className="min-h-0 flex-1 overflow-y-auto p-4">
							<TabsContent value="publishing" className="mt-0">
								<Section title="Publishing">
									<div className="space-y-1.5">
										<Label htmlFor="post-date">Publish date</Label>
										<div className="flex gap-2">
											<Input
												id="post-date"
												type="datetime-local"
												value={form.publishAtLocal}
												onChange={(e) => set("publishAtLocal", e.target.value)}
											/>
											{form.publishAtLocal && (
												<Button
													type="button"
													variant="ghost"
													size="admin-icon"
													aria-label="Clear date"
													onClick={() => set("publishAtLocal", "")}
												>
													<X className="size-4" />
												</Button>
											)}
										</div>
										<p className="text-xs text-muted-foreground">
											{futurePublish
												? "The post goes live automatically at this time."
												: "Leave empty to publish now. Pick a future time to schedule."}
										</p>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="post-author">Author</Label>
										<Input
											id="post-author"
											value={form.authorName}
											maxLength={80}
											onChange={(e) => set("authorName", e.target.value)}
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="post-category">Category</Label>
										<Input
											id="post-category"
											list="blog-categories"
											value={form.category}
											maxLength={60}
											placeholder="e.g. Buying Guides"
											onChange={(e) => set("category", e.target.value)}
										/>
										<datalist id="blog-categories">
											{BLOG_CATEGORIES.map((c) => (
												<option key={c} value={c} />
											))}
										</datalist>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="post-tags">Tags</Label>
										<Input
											id="post-tags"
											value={form.tagsText}
											placeholder="SUVs, budget, Everett"
											onChange={(e) => set("tagsText", e.target.value)}
										/>
										<p className="text-xs text-muted-foreground">
											Separate with commas.
										</p>
									</div>
								</Section>
							</TabsContent>
							<TabsContent value="cover" className="mt-0">
								<Section
									title="Cover image"
									action={
										form.coverImageUrl ? (
											<Button
												type="button"
												variant="ghost"
												size="admin-sm"
												onClick={() =>
													setForm((f) => ({
														...f,
														coverImageUrl: "",
														coverStoragePath: "",
														coverImageAlt: "",
													}))
												}
											>
												<Trash2 className="size-3.5" /> Remove
											</Button>
										) : null
									}
								>
									{form.coverImageUrl ? (
										<img
											src={form.coverImageUrl}
											alt={form.coverImageAlt}
											className="aspect-[1200/630] w-full rounded-md border object-cover"
										/>
									) : (
										<button
											type="button"
											onClick={() => coverFileRef.current?.click()}
											disabled={uploading > 0}
											className="flex aspect-[1200/630] w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
										>
											{uploading > 0 ? (
												<Loader2 className="size-5 animate-spin" />
											) : (
												<ImagePlus className="size-5" />
											)}
											Upload cover
											<span className="text-xs">
												1200 × 630 works best for sharing
											</span>
										</button>
									)}
									{form.coverImageUrl && (
										<div className="space-y-1.5">
											<Label htmlFor="cover-alt">Cover alt text</Label>
											<Input
												id="cover-alt"
												value={form.coverImageAlt}
												maxLength={200}
												placeholder="Describe the photo"
												aria-invalid={!form.coverImageAlt.trim()}
												onChange={(e) => set("coverImageAlt", e.target.value)}
											/>
										</div>
									)}
								</Section>
							</TabsContent>
							<TabsContent value="images" className="mt-0">
								<Section title="Images">
									<MediaPanel
										media={media}
										postId={postId}
										usedUrls={usedUrls}
										coverUrl={form.coverImageUrl}
										uploading={uploading}
										onUploadClick={() => bodyFileRef.current?.click()}
										onInsert={insertExisting}
										onSetCover={setCover}
										onMediaChange={setMedia}
									/>
								</Section>
							</TabsContent>
							<TabsContent value="seo" className="mt-0">
								<Section title="Search engine (SEO)">
									<div className="space-y-1.5">
										<Label htmlFor="post-keyword">Target keyword</Label>
										<Input
											id="post-keyword"
											value={form.targetKeyword}
											maxLength={120}
											placeholder="e.g. best used SUVs under $20,000"
											onChange={(e) => set("targetKeyword", e.target.value)}
										/>
										{seoChecks.length > 0 && (
											<ul className="space-y-1 pt-1">
												{seoChecks.map((c) => (
													<li
														key={c.label}
														className="flex items-center gap-1.5 text-xs"
													>
														{c.ok ? (
															<Check className="size-3.5 text-emerald-600" />
														) : (
															<CircleAlert className="size-3.5 text-amber-500" />
														)}
														<span
															className={c.ok ? "" : "text-muted-foreground"}
														>
															{c.label}
														</span>
													</li>
												))}
											</ul>
										)}
									</div>
									<div className="space-y-1.5">
										<div className="flex items-center justify-between">
											<Label htmlFor="post-seo-title">SEO title</Label>
											<Counter
												value={effectiveSeoTitle.length}
												max={SEO_TITLE_MAX}
											/>
										</div>
										<Input
											id="post-seo-title"
											value={form.seoTitle}
											maxLength={120}
											placeholder={form.title || "Defaults to the post title"}
											onChange={(e) => set("seoTitle", e.target.value)}
										/>
									</div>
									<div className="space-y-1.5">
										<div className="flex items-center justify-between">
											<Label htmlFor="post-excerpt">
												Summary / meta description
											</Label>
											<Counter
												value={effectiveDescription.length}
												max={SEO_DESCRIPTION_MAX}
											/>
										</div>
										<Textarea
											id="post-excerpt"
											rows={3}
											value={form.excerpt}
											maxLength={400}
											placeholder="One or two sentences shown on the blog page and in Google."
											onChange={(e) => set("excerpt", e.target.value)}
										/>
									</div>
									<details className="text-sm">
										<summary className="cursor-pointer text-xs font-medium text-muted-foreground">
											Different description for Google
										</summary>
										<Textarea
											className="mt-2"
											rows={3}
											value={form.seoDescription}
											maxLength={320}
											placeholder="Leave empty to use the summary"
											onChange={(e) => set("seoDescription", e.target.value)}
										/>
									</details>
									<div className="rounded-md border bg-background p-3">
										<p className="truncate text-xs text-muted-foreground">
											{site.url.replace(/^https?:\/\//, "")} › blog ›{" "}
											{effectiveSlug || "post-url"}
										</p>
										<p className="mt-0.5 line-clamp-1 text-[15px] text-[#1a0dab] dark:text-[#8ab4f8]">
											{fullSeoTitle || "Post title"}
										</p>
										<p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
											{effectiveDescription ||
												"Add a summary to control what Google shows here."}
										</p>
									</div>
								</Section>
							</TabsContent>
						</div>
					</Tabs>
					<SheetFooter className="flex-row justify-end border-t">
						{saveButtons}
					</SheetFooter>
				</SheetContent>
			</Sheet>

			<input
				ref={bodyFileRef}
				type="file"
				accept={BLOG_IMAGE_MIME_TYPES.join(",")}
				multiple
				hidden
				onChange={(e) => {
					const files = Array.from(e.target.files ?? []);
					e.target.value = "";
					if (files.length) void insertImageFiles(files);
				}}
			/>
			<input
				ref={coverFileRef}
				type="file"
				accept={BLOG_IMAGE_MIME_TYPES.join(",")}
				hidden
				onChange={(e) => {
					const file = e.target.files?.[0];
					e.target.value = "";
					if (file) void uploadCover(file);
				}}
			/>
		</div>
	);
}
