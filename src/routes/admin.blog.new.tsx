import { createFileRoute } from "@tanstack/react-router";
import { BlogEditorPage } from "#/components/admin/blog/blog-editor-page";

export const Route = createFileRoute("/admin/blog/new")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "New Post — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: () => <BlogEditorPage />,
});
