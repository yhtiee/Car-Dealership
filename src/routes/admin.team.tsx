import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import {
	Building2,
	Check,
	Copy,
	Loader2,
	Mail,
	Pencil,
	Phone,
	Plus,
	Search,
	ShieldCheck,
	UserCheck,
	UserMinus,
	Users,
	XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { TeamTableSkeleton } from "#/components/admin/admin-skeletons";
import { StepUpMfaDialog } from "#/components/admin/step-up-mfa-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Checkbox } from "#/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Separator } from "#/components/ui/separator";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { Switch } from "#/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { useAdminAuth } from "#/lib/admin/auth-context";
import {
	ADMIN_ROLES,
	type AdminRole,
	hasPermission,
	ROLE_DESCRIPTIONS,
	ROLE_LABELS,
	resolvePermissions,
} from "#/lib/admin/permissions";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import type { DealerLocation } from "#/lib/locations";
import {
	adminInviteStaffFn,
	adminListTeamFn,
	adminRevokeInviteFn,
	adminSetStaffStatusFn,
	adminUpdateStaffFn,
	type PendingInviteSummary,
	type StaffMemberSummary,
} from "#/server/admin-team.functions";

export const Route = createFileRoute("/admin/team")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Team — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminTeamPage,
});

interface InviteForm {
	name: string;
	email: string;
	role: AdminRole;
	title: string;
	allLocations: boolean;
	locationIds: string[];
}

interface EditStaffForm {
	userId: string;
	name: string;
	email: string;
	role: AdminRole;
	title: string;
	phone: string;
	allLocations: boolean;
	locationIds: string[];
}

function AdminTeamPage() {
	const { profile } = useAdminAuth();
	const canManage = hasPermission(profile, "team.manage");

	const cachedTeam =
		getCachedAdminData<Awaited<ReturnType<typeof adminListTeamFn>>>(
			"admin:team",
		);
	const [members, setMembers] = useState<StaffMemberSummary[] | null>(
		cachedTeam?.members ?? null,
	);
	const [invitations, setInvitations] = useState<PendingInviteSummary[]>(
		cachedTeam?.invitations ?? [],
	);
	const [locations, setLocations] = useState<DealerLocation[]>(
		cachedTeam?.locations ?? [],
	);
	const [query, setQuery] = useState("");
	const [roleFilter, setRoleFilter] = useState<string>("all");
	const [selectedId, setSelectedId] = useState<string | null>(null);

	const [inviteOpen, setInviteOpen] = useState(false);
	const [inviteForm, setInviteForm] = useState<InviteForm>({
		name: "",
		email: "",
		role: "sales",
		title: "",
		allLocations: true,
		locationIds: [],
	});
	const [editing, setEditing] = useState<EditStaffForm | null>(null);
	const [saving, setSaving] = useState(false);
	const [freshInviteLink, setFreshInviteLink] = useState<string | null>(null);
	const [copiedLink, setCopiedLink] = useState(false);

	const [stepUpPending, setStepUpPending] = useState<{
		label: string;
		run: (stepUpToken?: string) => Promise<void>;
	} | null>(null);

	const load = useCallback(
		async (force = false) => {
			if (!canManage) return;
			try {
				const res = await fetchCachedAdminData(
					"admin:team",
					() => adminListTeamFn(),
					{ force },
				);
				setMembers(res.members);
				setInvitations(res.invitations);
				setLocations(res.locations);
			} catch (err) {
				toast.error(err instanceof Error ? err.message : "Could not load team");
			}
		},
		[canManage],
	);

	useEffect(() => {
		void load(false);
	}, [load]);

	const filtered = useMemo(() => {
		if (!members) return [];
		const q = query.trim().toLowerCase();
		return members.filter((m) => {
			if (roleFilter !== "all" && m.role !== roleFilter) return false;
			if (!q) return true;
			return [m.name, m.email, m.title, ROLE_LABELS[m.role]]
				.join(" ")
				.toLowerCase()
				.includes(q);
		});
	}, [members, query, roleFilter]);

	const selected = useMemo(
		() => members?.find((m) => m.id === selectedId) ?? null,
		[members, selectedId],
	);

	const runWithOptionalStepUp = (
		label: string,
		run: (stepUpToken?: string) => Promise<void>,
	) => {
		if (profile?.twoFactorEnabled) {
			setStepUpPending({ label, run });
		} else {
			void run(undefined);
		}
	};

	const executeInvite = async (stepUpToken?: string) => {
		setSaving(true);
		try {
			const res = await adminInviteStaffFn({
				data: { ...inviteForm, stepUpToken },
			});
			const fullUrl = `${window.location.origin}${res.acceptPath}`;
			setFreshInviteLink(fullUrl);
			setCopiedLink(false);
			setInviteOpen(false);
			setInviteForm({
				name: "",
				email: "",
				role: "sales",
				title: "",
				allLocations: true,
				locationIds: [],
			});
			toast.success(
				res.emailSent
					? "Invitation email sent"
					: "Invitation created (copy link below to share)",
			);
			invalidateAdminCache("admin:team");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not send invitation",
			);
		} finally {
			setSaving(false);
		}
	};

	const executeUpdateStaff = async (stepUpToken?: string) => {
		if (!editing) return;
		setSaving(true);
		try {
			await adminUpdateStaffFn({
				data: {
					userId: editing.userId,
					name: editing.name,
					role: editing.role,
					title: editing.title,
					phone: editing.phone,
					allLocations: editing.allLocations,
					locationIds: editing.locationIds,
					stepUpToken,
				},
			});
			toast.success("Staff member updated");
			setEditing(null);
			invalidateAdminCache("admin:team");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not update staff member",
			);
		} finally {
			setSaving(false);
		}
	};

	const executeToggleStatus = async (
		m: StaffMemberSummary,
		stepUpToken?: string,
	) => {
		const nextStatus = m.status === "active" ? "suspended" : "active";
		try {
			await adminSetStaffStatusFn({
				data: { userId: m.id, status: nextStatus, stepUpToken },
			});
			toast.success(
				nextStatus === "suspended"
					? `${m.name} deactivated and signed out`
					: `${m.name} reactivated`,
			);
			invalidateAdminCache("admin:team");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not update status",
			);
		}
	};

	const handleRevokeInvite = async (id: string) => {
		try {
			await adminRevokeInviteFn({ data: { id } });
			toast.success("Invitation revoked");
			invalidateAdminCache("admin:team");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not revoke invitation",
			);
		}
	};

	if (!canManage) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Team management</CardTitle>
					<CardDescription>
						Only Owner accounts can invite staff or edit role permissions.
					</CardDescription>
				</CardHeader>
			</Card>
		);
	}

	const locNameById = new Map(locations.map((l) => [l.id, l.name]));
	const locationSummary = (m: StaffMemberSummary) =>
		m.allLocations
			? "All locations"
			: m.locationIds.map((id) => locNameById.get(id) ?? "Lot").join(", ") ||
				"None";

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Team</h1>
					<p className="mt-0.5 text-sm text-muted-foreground">
						Click any staff row to inspect permissions, location access and
						status.
					</p>
				</div>
				<Button size="admin" onClick={() => setInviteOpen(true)}>
					<Plus className="size-4" />
					Invite staff
				</Button>
			</div>

			{freshInviteLink && (
				<Card className="border-brand/40 bg-brand/5">
					<CardHeader className="pb-2">
						<CardTitle className="text-base">
							One-time invitation link (valid 48 hours)
						</CardTitle>
						<CardDescription>
							We emailed this link to the new team member. You can also copy it
							directly now — it will not be shown again.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-wrap items-center gap-2">
						<Input
							readOnly
							value={freshInviteLink}
							className="flex-1 font-mono text-xs"
						/>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								void navigator.clipboard.writeText(freshInviteLink);
								setCopiedLink(true);
								toast.success("Invite link copied");
							}}
						>
							{copiedLink ? (
								<Check className="mr-1.5 size-4" />
							) : (
								<Copy className="mr-1.5 size-4" />
							)}
							Copy
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => setFreshInviteLink(null)}
						>
							Dismiss
						</Button>
					</CardContent>
				</Card>
			)}

			<div className="flex flex-wrap items-center gap-2">
				<div className="relative flex-1 sm:max-w-xs">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search name, email, title..."
						className="pl-9"
					/>
				</div>
				<Select value={roleFilter} onValueChange={setRoleFilter}>
					<SelectTrigger className="w-44">
						<SelectValue placeholder="All roles" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All roles</SelectItem>
						{ADMIN_ROLES.map((r) => (
							<SelectItem key={r} value={r}>
								{ROLE_LABELS[r]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{!members ? (
				<TeamTableSkeleton />
			) : (
				<>
					{/* Desktop Table */}
					<div className="hidden overflow-hidden rounded-xl border bg-card md:block">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Staff Member</TableHead>
									<TableHead>Role</TableHead>
									<TableHead>Locations</TableHead>
									<TableHead>Security</TableHead>
									<TableHead>Last Sign-In</TableHead>
									<TableHead>Status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{filtered.length === 0 ? (
									<TableRow>
										<TableCell
											colSpan={6}
											className="py-10 text-center text-sm text-muted-foreground"
										>
											No staff members match your filters.
										</TableCell>
									</TableRow>
								) : (
									filtered.map((m) => (
										<TableRow
											key={m.id}
											className={cn(
												"cursor-pointer",
												m.status === "suspended" && "opacity-60",
											)}
											onClick={() => setSelectedId(m.id)}
										>
											<TableCell>
												<div className="flex items-center gap-2 font-medium">
													<span>{m.name}</span>
													{m.id === profile?.id && (
														<Badge variant="outline" className="text-[11px]">
															You
														</Badge>
													)}
												</div>
												<div className="text-xs text-muted-foreground">
													{m.email}
													{m.title ? ` · ${m.title}` : ""}
												</div>
											</TableCell>
											<TableCell>
												<Badge
													variant={m.role === "owner" ? "default" : "secondary"}
												>
													{ROLE_LABELS[m.role]}
												</Badge>
											</TableCell>
											<TableCell className="max-w-52 truncate text-sm text-muted-foreground">
												{locationSummary(m)}
											</TableCell>
											<TableCell>
												{m.twoFactorEnabled ? (
													<Badge
														variant="outline"
														className="gap-1 text-emerald-700 dark:text-emerald-400"
													>
														<ShieldCheck className="size-3" /> 2FA on
													</Badge>
												) : (
													<span className="text-xs text-muted-foreground">
														Password only
													</span>
												)}
											</TableCell>
											<TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
												{m.lastLoginAt
													? new Date(m.lastLoginAt).toLocaleDateString()
													: "Never"}
											</TableCell>
											<TableCell>
												{m.status === "active" ? (
													<Badge
														variant="secondary"
														className="text-emerald-700 dark:text-emerald-400"
													>
														Active
													</Badge>
												) : (
													<Badge variant="destructive">Deactivated</Badge>
												)}
											</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>

					{/* Mobile compact list */}
					<div className="divide-y overflow-hidden rounded-xl border bg-card md:hidden">
						{filtered.map((m) => (
							<button
								key={m.id}
								type="button"
								onClick={() => setSelectedId(m.id)}
								className={cn(
									"flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40",
									m.status === "suspended" && "opacity-60",
								)}
							>
								<div className="min-w-0">
									<div className="flex items-center gap-2">
										<span className="truncate text-sm font-medium">
											{m.name}
										</span>
										<Badge
											variant={m.role === "owner" ? "default" : "secondary"}
											className="text-[10px]"
										>
											{ROLE_LABELS[m.role]}
										</Badge>
									</div>
									<p className="mt-0.5 truncate text-xs text-muted-foreground">
										{m.email}
									</p>
								</div>
								<Badge
									variant={m.status === "active" ? "outline" : "destructive"}
									className="shrink-0 text-[11px]"
								>
									{m.status === "active" ? "Active" : "Off"}
								</Badge>
							</button>
						))}
					</div>
				</>
			)}

			{invitations.length > 0 && (
				<div className="space-y-2 pt-2">
					<h2 className="text-sm font-semibold">
						Pending invitations ({invitations.length})
					</h2>
					<div className="overflow-hidden rounded-xl border bg-card">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Invitee</TableHead>
									<TableHead>Role</TableHead>
									<TableHead>Expires</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{invitations.map((inv) => (
									<TableRow key={inv.id}>
										<TableCell>
											<div className="font-medium">{inv.name}</div>
											<div className="text-xs text-muted-foreground">
												{inv.email}
											</div>
										</TableCell>
										<TableCell>
											<Badge variant="outline">{ROLE_LABELS[inv.role]}</Badge>
										</TableCell>
										<TableCell className="text-xs text-muted-foreground tabular-nums">
											{new Date(inv.expiresAt).toLocaleString()}
										</TableCell>
										<TableCell className="text-right">
											<Button
												variant="ghost"
												size="sm"
												className="text-destructive hover:text-destructive"
												onClick={() => void handleRevokeInvite(inv.id)}
											>
												<XCircle className="mr-1 size-3.5" />
												Revoke
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				</div>
			)}

			{/* Slide-over Side Panel (matches CRM LeadSheet) */}
			<Sheet
				open={selected !== null}
				onOpenChange={(open) => !open && setSelectedId(null)}
			>
				<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
					{selected && (
						<div className="space-y-5 px-4 pb-8">
							<SheetHeader className="px-0">
								<div className="flex flex-wrap items-center gap-2">
									<SheetTitle className="flex items-center gap-2">
										<Users className="size-4 text-brand" />
										{selected.name}
									</SheetTitle>
									{selected.id === profile?.id && (
										<Badge variant="outline">You</Badge>
									)}
								</div>
								<SheetDescription>
									{selected.email}
									{selected.title ? ` · ${selected.title}` : ""}
								</SheetDescription>
								<div className="flex flex-wrap gap-1.5 pt-1">
									<Badge
										variant={
											selected.role === "owner" ? "default" : "secondary"
										}
									>
										{ROLE_LABELS[selected.role]}
									</Badge>
									{selected.status === "suspended" ? (
										<Badge variant="destructive">Deactivated</Badge>
									) : (
										<Badge
											variant="secondary"
											className="text-emerald-700 dark:text-emerald-400"
										>
											Active
										</Badge>
									)}
									{selected.twoFactorEnabled && (
										<Badge
											variant="outline"
											className="gap-1 text-emerald-700 dark:text-emerald-400"
										>
											<ShieldCheck className="size-3" /> 2FA enabled
										</Badge>
									)}
								</div>
							</SheetHeader>

							<div className="flex flex-wrap gap-2">
								<Button
									size="admin-sm"
									onClick={() =>
										setEditing({
											userId: selected.id,
											name: selected.name,
											email: selected.email,
											role: selected.role,
											title: selected.title,
											phone: selected.phone,
											allLocations: selected.allLocations,
											locationIds: selected.locationIds,
										})
									}
								>
									<Pencil className="size-3.5" />
									Edit role & access
								</Button>
								{selected.id !== profile?.id && (
									<Button
										size="admin-sm"
										variant="outline"
										className={
											selected.status === "active"
												? "text-destructive hover:text-destructive"
												: undefined
										}
										onClick={() =>
											runWithOptionalStepUp(
												selected.status === "active"
													? `Deactivate ${selected.name}`
													: `Reactivate ${selected.name}`,
												(token) => executeToggleStatus(selected, token),
											)
										}
									>
										{selected.status === "active" ? (
											<>
												<UserMinus className="size-3.5" />
												Deactivate
											</>
										) : (
											<>
												<UserCheck className="size-3.5" />
												Reactivate
											</>
										)}
									</Button>
								)}
							</div>

							<Separator />

							<div className="space-y-2.5 text-sm">
								<h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									Account & Location Scope
								</h3>
								<div className="flex items-center gap-2 text-muted-foreground">
									<Building2 className="size-4 shrink-0" />
									<span>{locationSummary(selected)}</span>
								</div>
								{selected.phone && (
									<div className="flex items-center gap-2 text-muted-foreground">
										<Phone className="size-4 shrink-0" />
										<span>{selected.phone}</span>
									</div>
								)}
								<p className="text-xs text-muted-foreground">
									Joined {new Date(selected.createdAt).toLocaleDateString()} ·{" "}
									{selected.lastLoginAt
										? `Last sign-in ${new Date(selected.lastLoginAt).toLocaleString()}`
										: "Never signed in"}
								</p>
							</div>

							<Separator />

							<div className="space-y-2 text-xs">
								<h3 className="font-semibold uppercase tracking-wider text-muted-foreground">
									Effective Permissions ({ROLE_LABELS[selected.role]})
								</h3>
								<p className="text-muted-foreground">
									{ROLE_DESCRIPTIONS[selected.role]}
								</p>
								<div className="flex flex-wrap gap-1.5 pt-1">
									{resolvePermissions(
										selected.role,
										selected.permissionOverrides,
									).map((perm) => (
										<Badge
											key={perm}
											variant="outline"
											className="font-mono text-[11px]"
										>
											{perm}
										</Badge>
									))}
								</div>
							</div>
						</div>
					)}
				</SheetContent>
			</Sheet>

			{/* Invite Staff Dialog */}
			<Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
				<DialogContent className="max-w-lg">
					<form
						onSubmit={(e) => {
							e.preventDefault();
							runWithOptionalStepUp(
								`Invite ${inviteForm.email}`,
								executeInvite,
							);
						}}
						className="space-y-4"
					>
						<DialogHeader>
							<DialogTitle>Invite staff member</DialogTitle>
							<DialogDescription>
								Send a single-use link to set up an account with role-limited
								access.
							</DialogDescription>
						</DialogHeader>
						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label htmlFor="inv-name">Full name *</Label>
								<Input
									id="inv-name"
									required
									value={inviteForm.name}
									onChange={(e) =>
										setInviteForm((p) => ({ ...p, name: e.target.value }))
									}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="inv-email">Work email *</Label>
								<Input
									id="inv-email"
									type="email"
									required
									value={inviteForm.email}
									onChange={(e) =>
										setInviteForm((p) => ({ ...p, email: e.target.value }))
									}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="inv-role">Role</Label>
								<Select
									value={inviteForm.role}
									onValueChange={(v) =>
										setInviteForm((p) => ({ ...p, role: v as AdminRole }))
									}
								>
									<SelectTrigger id="inv-role">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{ADMIN_ROLES.map((r) => (
											<SelectItem key={r} value={r}>
												{ROLE_LABELS[r]}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="inv-title">Job title (optional)</Label>
								<Input
									id="inv-title"
									placeholder="Sales Advisor"
									value={inviteForm.title}
									onChange={(e) =>
										setInviteForm((p) => ({ ...p, title: e.target.value }))
									}
								/>
							</div>
						</div>
						<p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
							{ROLE_DESCRIPTIONS[inviteForm.role]}
						</p>

						{inviteForm.role !== "owner" && locations.length > 1 && (
							<div className="space-y-2 rounded-lg border p-3">
								<div className="flex items-center justify-between">
									<Label htmlFor="inv-all-loc" className="text-sm font-normal">
										Access all dealership locations
									</Label>
									<Switch
										id="inv-all-loc"
										checked={inviteForm.allLocations}
										onCheckedChange={(v) =>
											setInviteForm((p) => ({ ...p, allLocations: v }))
										}
									/>
								</div>
								{!inviteForm.allLocations && (
									<div className="grid gap-2 pt-2">
										{locations.map((loc) => {
											const checked = inviteForm.locationIds.includes(loc.id);
											const cbId = `inv-loc-${loc.id}`;
											return (
												<div
													key={loc.id}
													className="flex items-center gap-2 text-sm"
												>
													<Checkbox
														id={cbId}
														checked={checked}
														onCheckedChange={(c) =>
															setInviteForm((p) => ({
																...p,
																locationIds: c
																	? [...p.locationIds, loc.id]
																	: p.locationIds.filter((x) => x !== loc.id),
															}))
														}
													/>
													<Label htmlFor={cbId} className="font-normal">
														{loc.name} ({loc.code})
													</Label>
												</div>
											);
										})}
									</div>
								)}
							</div>
						)}

						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => setInviteOpen(false)}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={saving}>
								{saving ? (
									<Loader2 className="mr-1.5 size-4 animate-spin" />
								) : (
									<Mail className="mr-1.5 size-4" />
								)}
								Send invitation
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Edit Staff Dialog */}
			<Dialog
				open={Boolean(editing)}
				onOpenChange={(open) => !open && setEditing(null)}
			>
				<DialogContent className="max-w-lg">
					{editing && (
						<form
							onSubmit={(e) => {
								e.preventDefault();
								runWithOptionalStepUp(
									`Update ${editing.name}`,
									executeUpdateStaff,
								);
							}}
							className="space-y-4"
						>
							<DialogHeader>
								<DialogTitle>Edit {editing.name}</DialogTitle>
								<DialogDescription>{editing.email}</DialogDescription>
							</DialogHeader>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="ed-name">Full name</Label>
									<Input
										id="ed-name"
										required
										value={editing.name}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, name: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="ed-role">Role</Label>
									<Select
										value={editing.role}
										onValueChange={(v) =>
											setEditing((p) =>
												p ? { ...p, role: v as AdminRole } : null,
											)
										}
									>
										<SelectTrigger id="ed-role">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{ADMIN_ROLES.map((r) => (
												<SelectItem key={r} value={r}>
													{ROLE_LABELS[r]}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="ed-title">Job title</Label>
									<Input
										id="ed-title"
										value={editing.title}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, title: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="ed-phone">Phone</Label>
									<Input
										id="ed-phone"
										value={editing.phone}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, phone: e.target.value } : null,
											)
										}
									/>
								</div>
							</div>
							<p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
								{ROLE_DESCRIPTIONS[editing.role]}
							</p>

							{editing.role !== "owner" && locations.length > 1 && (
								<div className="space-y-2 rounded-lg border p-3">
									<div className="flex items-center justify-between">
										<Label htmlFor="ed-all-loc" className="text-sm font-normal">
											Access all dealership locations
										</Label>
										<Switch
											id="ed-all-loc"
											checked={editing.allLocations}
											onCheckedChange={(v) =>
												setEditing((p) =>
													p ? { ...p, allLocations: v } : null,
												)
											}
										/>
									</div>
									{!editing.allLocations && (
										<div className="grid gap-2 pt-2">
											{locations.map((loc) => {
												const checked = editing.locationIds.includes(loc.id);
												const cbId = `ed-loc-${loc.id}`;
												return (
													<div
														key={loc.id}
														className="flex items-center gap-2 text-sm"
													>
														<Checkbox
															id={cbId}
															checked={checked}
															onCheckedChange={(c) =>
																setEditing((p) =>
																	p
																		? {
																				...p,
																				locationIds: c
																					? [...p.locationIds, loc.id]
																					: p.locationIds.filter(
																							(x) => x !== loc.id,
																						),
																			}
																		: null,
																)
															}
														/>
														<Label htmlFor={cbId} className="font-normal">
															{loc.name} ({loc.code})
														</Label>
													</div>
												);
											})}
										</div>
									)}
								</div>
							)}

							<DialogFooter>
								<Button
									type="button"
									variant="outline"
									onClick={() => setEditing(null)}
								>
									Cancel
								</Button>
								<Button type="submit" disabled={saving}>
									{saving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
									Save changes
								</Button>
							</DialogFooter>
						</form>
					)}
				</DialogContent>
			</Dialog>

			<StepUpMfaDialog
				open={Boolean(stepUpPending)}
				onOpenChange={(open) => !open && setStepUpPending(null)}
				title={stepUpPending?.label ?? "Confirm team change"}
				description="Enter the 6-digit verification code sent to your 2FA email to continue."
				onVerified={(token) => {
					const pending = stepUpPending;
					setStepUpPending(null);
					if (pending) void pending.run(token);
				}}
			/>
		</div>
	);
}
