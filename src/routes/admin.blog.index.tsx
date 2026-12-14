import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import {
	CalendarClock,
	Check,
	ExternalLink,
	EyeOff,
	FileText,
	MoreHorizontal,
	Pencil,
	Plus,
	Search,
	Send,
	Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { LocationsTableSkeleton } from "#/components/admin/admin-skeletons";
import { NoBlogAccess } from "#/components/admin/blog/blog-editor-page";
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
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Input } from "#/components/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { hasPermission } from "#/lib/admin/permissions";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import { blogDisplayStatus, formatBlogDate } from "#/lib/blog/posts";
import {
	adminDeleteBlogPostFn,
	adminListBlogPostsFn,
	adminSetBlogPostStatusFn,
} from "#/server/blog.functions";
import type { AdminBlogPostListItem, BlogDisplayStatus } from "#/types/blog";

export const Route = createFileRoute("/admin/blog/")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Blog — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminBlogPage,
});

const CACHE_KEY = "admin:blog";

type Filter = "all" | BlogDisplayStatus;

function StatusBadge({ status }: { status: BlogDisplayStatus }) {
	if (status === "published")
		return (
			<Badge className="gap-1 bg-emerald-600 text-white">
				<Check className="size-3" /> Published
			</Badge>
		);
	if (status === "scheduled")
		return (
			<Badge className="gap-1 bg-amber-500 text-white">
				<CalendarClock className="size-3" /> Scheduled
			</Badge>
		);
	return <Badge variant="outline">Draft</Badge>;
}

function AdminBlogPage() {
	const { profile } = useAdminAuth();
	const canManage = hasPermission(profile, "blog.manage");
	const navigate = useNavigate();
	const [posts, setPosts] = useState<AdminBlogPostListItem[] | null>(() =>
		getCachedAdminData<AdminBlogPostListItem[]>(CACHE_KEY),
	);
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	const [deleting, setDeleting] = useState<AdminBlogPostListItem | null>(null);
	const [busy, setBusy] = useState(false);

	const load = useCallback(async (force: boolean) => {
		try {
			setPosts(
				await fetchCachedAdminData(CACHE_KEY, () => adminListBlogPostsFn(), {
					force,
				}),
			);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not load posts");
		}
	}, []);

	useEffect(() => {
		if (canManage) void load(false);
	}, [load, canManage]);

	const withStatus = useMemo(
		() =>
			(posts ?? []).map((p) => ({
				...p,
				display: blogDisplayStatus(p.status, p.publishedAt),
			})),
		[posts],
	);

	const counts = useMemo(() => {
		const c = { all: withStatus.length, published: 0, scheduled: 0, draft: 0 };
		for (const p of withStatus) c[p.display]++;
		return c;
	}, [withStatus]);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return withStatus.filter(
			(p) =>
				(filter === "all" || p.display === filter) &&
				(!q ||
					[p.title, p.slug, p.category, p.targetKeyword, ...p.tags]
						.join(" ")
						.toLowerCase()
						.includes(q)),
		);
	}, [withStatus, query, filter]);

	const setStatus = async (
		p: AdminBlogPostListItem,
		status: "draft" | "published",
	) => {
		try {
			await adminSetBlogPostStatusFn({ data: { id: p.id, status } });
			toast.success(
				status === "published" ? "Post published" : "Post unpublished",
			);
			invalidateAdminCache(CACHE_KEY);
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not update the post",
			);
		}
	};

	const remove = async () => {
		if (!deleting) return;
		setBusy(true);
		try {
			const res = await adminDeleteBlogPostFn({ data: { id: deleting.id } });
			toast.success(
				res.deletedImages
					? `Post and ${res.deletedImages} image(s) deleted`
					: "Post deleted",
			);
			setDeleting(null);
			invalidateAdminCache(CACHE_KEY);
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not delete the post",
			);
		} finally {
			setBusy(false);
		}
	};

	if (profile && !canManage) return <NoBlogAccess />;

	const openPost = (id: string) =>
		void navigate({ to: "/admin/blog/$id", params: { id } });

	const actions = (p: (typeof withStatus)[number]) => (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="admin-icon"
					aria-label={`Actions for ${p.title}`}
					onClick={(e) => e.stopPropagation()}
				>
					<MoreHorizontal className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
				<DropdownMenuItem onSelect={() => openPost(p.id)}>
					<Pencil className="size-4" /> Edit
				</DropdownMenuItem>
				{p.display === "published" && (
					<DropdownMenuItem asChild>
						<a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer">
							<ExternalLink className="size-4" /> View on site
						</a>
					</DropdownMenuItem>
				)}
				{p.status === "published" ? (
					<DropdownMenuItem onSelect={() => void setStatus(p, "draft")}>
						<EyeOff className="size-4" /> Unpublish
					</DropdownMenuItem>
				) : (
					<DropdownMenuItem onSelect={() => void setStatus(p, "published")}>
						<Send className="size-4" /> Publish
					</DropdownMenuItem>
				)}
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onSelect={() => setDeleting(p)}>
					<Trash2 className="size-4" /> Delete
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);

	const dateLabel = (p: (typeof withStatus)[number]) =>
		p.display === "draft"
			? `Edited ${formatBlogDate(p.updatedAt)}`
			: p.publishedAt
				? `${p.display === "scheduled" ? "Goes live" : "Published"} ${formatBlogDate(p.publishedAt)}`
				: "";

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Blog</h1>
					<p className="mt-0.5 text-sm text-muted-foreground">
						Write buying guides and local articles that bring shoppers from
						Google.
					</p>
				</div>
				<Button asChild size="admin">
					<Link to="/admin/blog/new">
						<Plus className="size-4" /> New post
					</Link>
				</Button>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<div className="relative flex-1 sm:max-w-xs">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search title, keyword, tag..."
						className="pl-9"
					/>
				</div>
				<div className="inline-flex rounded-md border p-0.5 text-sm">
					{(
						[
							["all", "All"],
							["published", "Published"],
							["scheduled", "Scheduled"],
							["draft", "Drafts"],
						] as const
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => setFilter(key)}
							className={cn(
								"rounded px-2.5 py-1 font-medium transition-colors",
								filter === key
									? "bg-primary text-primary-foreground"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{label}
							<span className="ml-1 tabular-nums opacity-70">
								{counts[key]}
							</span>
						</button>
					))}
				</div>
			</div>

			{!posts ? (
				<LocationsTableSkeleton />
			) : posts.length === 0 ? (
				<div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
					<FileText className="size-8 text-muted-foreground" />
					<div>
						<p className="font-medium">No blog posts yet</p>
						<p className="text-sm text-muted-foreground">
							Your first article is one click away.
						</p>
					</div>
					<Button asChild size="admin">
						<Link to="/admin/blog/new">
							<Plus className="size-4" /> Write a post
						</Link>
					</Button>
				</div>
			) : (
				<>
					{/* Desktop table */}
					<div className="hidden overflow-hidden rounded-xl border bg-card md:block">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Post</TableHead>
									<TableHead>Category</TableHead>
									<TableHead>Target keyword</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Date</TableHead>
									<TableHead className="w-10" />
								</TableRow>
							</TableHeader>
							<TableBody>
								{filtered.length === 0 ? (
									<TableRow>
										<TableCell
											colSpan={6}
											className="py-10 text-center text-sm text-muted-foreground"
										>
											No posts match.
										</TableCell>
									</TableRow>
								) : (
									filtered.map((p) => (
										<TableRow
											key={p.id}
											className="cursor-pointer"
											onClick={() => openPost(p.id)}
										>
											<TableCell className="max-w-md">
												<div className="flex items-center gap-3">
													{p.coverImageUrl ? (
														<img
															src={p.coverImageUrl}
															alt=""
															className="size-10 shrink-0 rounded-md object-cover"
														/>
													) : (
														<div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-primary/20 to-primary/5">
															<FileText className="size-4 text-primary" />
														</div>
													)}
													<div className="min-w-0">
														<div className="truncate font-medium">
															{p.title}
														</div>
														<div className="truncate text-xs text-muted-foreground">
															/blog/{p.slug} · {p.readingMinutes} min read
														</div>
													</div>
												</div>
											</TableCell>
											<TableCell className="text-sm text-muted-foreground">
												{p.category || "—"}
											</TableCell>
											<TableCell className="max-w-48 truncate text-sm text-muted-foreground">
												{p.targetKeyword || "—"}
											</TableCell>
											<TableCell>
												<StatusBadge status={p.display} />
											</TableCell>
											<TableCell className="whitespace-nowrap text-sm text-muted-foreground">
												{dateLabel(p)}
											</TableCell>
											<TableCell onClick={(e) => e.stopPropagation()}>
												{actions(p)}
											</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>

					{/* Mobile cards */}
					<ul className="space-y-2 md:hidden">
						{filtered.map((p) => (
							<li key={p.id}>
								<div className="flex items-start gap-3 rounded-xl border bg-card p-3">
									<button
										type="button"
										className="min-w-0 flex-1 text-left"
										onClick={() => openPost(p.id)}
									>
										<div className="mb-1 flex items-center gap-2">
											<StatusBadge status={p.display} />
											{p.category && (
												<span className="truncate text-xs text-muted-foreground">
													{p.category}
												</span>
											)}
										</div>
										<div className="font-medium leading-snug">{p.title}</div>
										<div className="mt-1 text-xs text-muted-foreground">
											{dateLabel(p)}
										</div>
									</button>
									{actions(p)}
								</div>
							</li>
						))}
						{filtered.length === 0 && (
							<li className="py-10 text-center text-sm text-muted-foreground">
								No posts match.
							</li>
						)}
					</ul>
				</>
			)}

			<AlertDialog
				open={!!deleting}
				onOpenChange={(o) => !o && setDeleting(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle>
						<AlertDialogDescription>
							The post and its images will be removed permanently (images that
							other posts also use are kept). If it is published, its page will
							stop working. To hide it instead, unpublish it.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={busy}
							onClick={(e) => {
								e.preventDefault();
								void remove();
							}}
						>
							Delete post
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
