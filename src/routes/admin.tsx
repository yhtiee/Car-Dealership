import {
	createFileRoute,
	Outlet,
	useLocation,
	useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "#/components/admin/admin-shell";
import { AdminSessionSplash } from "#/components/admin/admin-skeletons";
import { TooltipProvider } from "#/components/ui/tooltip";
import {
	ADMIN_PROFILE_SYNC_EVENT,
	getAdminSession,
	touchAdminSession,
} from "#/lib/admin/auth";
import { AdminInventoryProvider } from "#/lib/admin/store";
import type { AdminSession } from "#/types/admin";

export const Route = createFileRoute("/admin")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Admin — Auto Royal" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminLayout,
});

function AdminLayout() {
	const location = useLocation();
	const navigate = useNavigate();
	const isLoginRoute = location.pathname === "/admin/login";
	const [checked, setChecked] = useState(false);
	const [session, setSession] = useState<AdminSession | null>(null);

	useEffect(() => {
		const refresh = () => {
			const active = getAdminSession();
			setSession(active);
			setChecked(true);
			if (!active && !isLoginRoute) {
				navigate({ to: "/admin/login", replace: true });
			}
		};
		refresh();
		window.addEventListener(ADMIN_PROFILE_SYNC_EVENT, refresh);
		return () => window.removeEventListener(ADMIN_PROFILE_SYNC_EVENT, refresh);
	}, [isLoginRoute, navigate]);

	// Keep session fresh on user interaction
	useEffect(() => {
		if (!session || isLoginRoute) return;
		const bump = () => touchAdminSession();
		window.addEventListener("pointerdown", bump, { passive: true });
		window.addEventListener("keydown", bump, { passive: true });
		return () => {
			window.removeEventListener("pointerdown", bump);
			window.removeEventListener("keydown", bump);
		};
	}, [session, isLoginRoute]);

	return (
		<AdminInventoryProvider>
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
