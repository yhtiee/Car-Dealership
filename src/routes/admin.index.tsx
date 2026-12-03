import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/")({
	staticData: { isAdmin: true },
	beforeLoad: () => {
		throw redirect({ to: "/admin/inventory" });
	},
});
