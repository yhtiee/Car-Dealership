import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import type { AdminRole, Permission } from "#/lib/admin/permissions";
import { getAdminSessionFn } from "#/server/admin-auth.functions";
import type { AdminSession } from "#/types/admin";

export interface AdminOwnerProfilePublic {
	id: string;
	name: string;
	email: string;
	role: AdminRole;
	title: string;
	phone: string;
	allLocations: boolean;
	locationIds: string[];
	permissions: Permission[];
	twoFactorEnabled: boolean;
	twoFactorEmail: string;
	sessionTimeoutMinutes: number;
	backupCodesRemaining: number;
	updatedAt: string;
}

interface AdminAuthContextValue {
	checked: boolean;
	authenticated: boolean;
	session: AdminSession | null;
	profile: AdminOwnerProfilePublic | null;
	refreshSession: () => Promise<boolean>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
	const [checked, setChecked] = useState(false);
	const [authenticated, setAuthenticated] = useState(false);
	const [session, setSession] = useState<AdminSession | null>(null);
	const [profile, setProfile] = useState<AdminOwnerProfilePublic | null>(null);

	const refreshSession = useCallback(async () => {
		try {
			const res = await getAdminSessionFn();
			setAuthenticated(res.authenticated);
			setSession(res.session);
			setProfile(res.profile);
			setChecked(true);
			return res.authenticated;
		} catch {
			setAuthenticated(false);
			setSession(null);
			setProfile(null);
			setChecked(true);
			return false;
		}
	}, []);

	useEffect(() => {
		refreshSession();
	}, [refreshSession]);

	const value = useMemo(
		() => ({ checked, authenticated, session, profile, refreshSession }),
		[checked, authenticated, session, profile, refreshSession],
	);

	return (
		<AdminAuthContext.Provider value={value}>
			{children}
		</AdminAuthContext.Provider>
	);
}

export function useAdminAuth(): AdminAuthContextValue {
	const ctx = useContext(AdminAuthContext);
	if (!ctx) {
		throw new Error("useAdminAuth must be used inside AdminAuthProvider");
	}
	return ctx;
}
