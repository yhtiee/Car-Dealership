import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { BlogEditorSkeleton } from "#/components/admin/admin-skeletons";
import { Button } from "#/components/ui/button";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { hasPermission } from "#/lib/admin/permissions";
import { adminBlogEditorFn } from "#/server/blog.functions";
import { PostEditor } from "./post-editor";

type EditorData = Awaited<ReturnType<typeof adminBlogEditorFn>>;

export function NoBlogAccess() {
	return (
		<div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
			<ShieldAlert className="size-8 text-muted-foreground" />
			<h1 className="text-lg font-semibold">No access to the blog</h1>
			<p className="text-sm text-muted-foreground">
				Ask the owner to give your account the Blog permission.
			</p>
		</div>
	);
}

/** Loads the editor data (post + images) and renders the post editor. */
export function BlogEditorPage({ id }: { id?: string }) {
	const { profile } = useAdminAuth();
	const canManage = hasPermission(profile, "blog.manage");
	const [data, setData] = useState<EditorData | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!canManage) return;
		let cancelled = false;
		setData(null);
		setError(null);
		adminBlogEditorFn({ data: { id } })
			.then((d) => {
				if (!cancelled) setData(d);
			})
			.catch((err) => {
				if (!cancelled)
					setError(
						err instanceof Error ? err.message : "Could not load the post",
					);
			});
		return () => {
			cancelled = true;
		};
	}, [id, canManage]);

	if (profile && !canManage) return <NoBlogAccess />;
	if (error) {
		return (
			<div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
				<p className="text-sm text-muted-foreground">{error}</p>
				<Button asChild variant="outline" size="admin">
					<Link to="/admin/blog">Back to posts</Link>
				</Button>
			</div>
		);
	}
	if (!data) return <BlogEditorSkeleton />;
	return (
		<PostEditor
			key={data.post?.id ?? "new"}
			post={data.post}
			media={data.media}
			imageOrigins={data.imageOrigins}
		/>
	);
}
