import {
	createFileRoute,
	Outlet,
	useLocation,
	useNavigate,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { AdminShell } from "#/components/admin/admin-shell";
import { AdminSessionSplash } from "#/components/admin/admin-skeletons";
import { TooltipProvider } from "#/components/ui/tooltip";
import { AdminAuthProvider, useAdminAuth } from "#/lib/admin/auth-context";
import { AdminInventoryProvider } from "#/lib/admin/store";

export const Route = createFileRoute("/admin")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Admin — Auto Royal" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminRootWrapper,
});

function AdminRootWrapper() {
	return (
		<AdminAuthProvider>
			<AdminLayoutGate />
		</AdminAuthProvider>
	);
}

function AdminLayoutGate() {
	const location = useLocation();
	const navigate = useNavigate();
	const isPublicAdminRoute =
		location.pathname === "/admin/login" ||
		location.pathname === "/admin/accept-invite";
	// Only fetch the heavy inventory/events/audit bootstrap on routes that actually use it.
	const needsInventoryStore =
		location.pathname === "/admin" ||
		location.pathname === "/admin/" ||
		location.pathname.startsWith("/admin/inventory") ||
		location.pathname.startsWith("/admin/analytics") ||
		location.pathname.startsWith("/admin/featured") ||
		location.pathname.startsWith("/admin/backup") ||
		location.pathname.startsWith("/admin/crm") ||
		location.pathname.startsWith("/admin/leads");
	const { checked, authenticated, session } = useAdminAuth();

	useEffect(() => {
		if (checked && !authenticated && !isPublicAdminRoute) {
			navigate({ to: "/admin/login", replace: true });
		}
	}, [checked, authenticated, isPublicAdminRoute, navigate]);

	return (
		<AdminInventoryProvider
			enabled={authenticated && !isPublicAdminRoute && needsInventoryStore}
		>
			<TooltipProvider delayDuration={250}>
				{isPublicAdminRoute ? (
					<Outlet />
				) : !checked || !session ? (
					<AdminSessionSplash />
				) : (
					<AdminShell session={session}>
						<Outlet />
					</AdminShell>
				)}
			</TooltipProvider>
		</AdminInventoryProvider>
	);
}
