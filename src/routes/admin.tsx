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
	const isLoginRoute = location.pathname === "/admin/login";
	const { checked, authenticated, session } = useAdminAuth();

	useEffect(() => {
		if (checked && !authenticated && !isLoginRoute) {
			navigate({ to: "/admin/login", replace: true });
		}
	}, [checked, authenticated, isLoginRoute, navigate]);

	return (
		<AdminInventoryProvider enabled={authenticated && !isLoginRoute}>
			<TooltipProvider delayDuration={250}>
				{isLoginRoute ? (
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
