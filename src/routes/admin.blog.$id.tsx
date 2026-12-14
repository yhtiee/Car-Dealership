import { createFileRoute } from "@tanstack/react-router";
import { BlogEditorPage } from "#/components/admin/blog/blog-editor-page";

export const Route = createFileRoute("/admin/blog/$id")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Edit Post — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: EditBlogPostPage,
});

function EditBlogPostPage() {
	const { id } = Route.useParams();
	return <BlogEditorPage id={id} />;
}
