import { createFileRoute } from "@tanstack/react-router";
import {
	Building2,
	Check,
	Copy,
	Loader2,
	Mail,
	Pencil,
	Plus,
	ShieldCheck,
	UserCheck,
	UserMinus,
	Users,
	XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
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
import { Skeleton } from "#/components/ui/skeleton";
import { Switch } from "#/components/ui/switch";
import { useAdminAuth } from "#/lib/admin/auth-context";
import {
	ADMIN_ROLES,
	type AdminRole,
	hasPermission,
	ROLE_DESCRIPTIONS,
	ROLE_LABELS,
} from "#/lib/admin/permissions";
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

	const [members, setMembers] = useState<StaffMemberSummary[] | null>(null);
	const [invitations, setInvitations] = useState<PendingInviteSummary[]>([]);
	const [locations, setLocations] = useState<DealerLocation[]>([]);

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

	// Step-up MFA action queue when 2FA is enabled on the owner account
	const [stepUpPending, setStepUpPending] = useState<{
		label: string;
		run: (stepUpToken?: string) => Promise<void>;
	} | null>(null);

	const load = useCallback(async () => {
		if (!canManage) return;
		try {
			const res = await adminListTeamFn();
			setMembers(res.members);
			setInvitations(res.invitations);
			setLocations(res.locations);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not load team");
		}
	}, [canManage]);

	useEffect(() => {
		void load();
	}, [load]);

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
				data: {
					...inviteForm,
					stepUpToken,
				},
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
			await load();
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
			await load();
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
			await load();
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
			await load();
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

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Team</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Invite dealership staff, assign least-privilege roles and scope
						location access.
					</p>
				</div>
				<Button onClick={() => setInviteOpen(true)}>
					<Plus className="mr-1.5 size-4" />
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

			{!members ? (
				<div className="grid gap-4 md:grid-cols-2">
					<Skeleton className="h-44 rounded-xl" />
					<Skeleton className="h-44 rounded-xl" />
				</div>
			) : (
				<div className="grid gap-4 md:grid-cols-2">
					{members.map((m) => (
						<Card
							key={m.id}
							className={m.status === "suspended" ? "opacity-65" : undefined}
						>
							<CardHeader className="pb-3">
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0">
										<CardTitle className="flex flex-wrap items-center gap-2 text-base">
											<Users className="size-4 shrink-0 text-muted-foreground" />
											<span className="truncate">{m.name}</span>
											{m.id === profile?.id && (
												<Badge variant="outline" className="text-[11px]">
													You
												</Badge>
											)}
										</CardTitle>
										<CardDescription className="mt-0.5 truncate">
											{m.email}
											{m.title ? ` · ${m.title}` : ""}
										</CardDescription>
									</div>
									<Button
										variant="outline"
										size="sm"
										onClick={() =>
											setEditing({
												userId: m.id,
												name: m.name,
												email: m.email,
												role: m.role,
												title: m.title,
												phone: m.phone,
												allLocations: m.allLocations,
												locationIds: m.locationIds,
											})
										}
									>
										<Pencil className="mr-1 size-3.5" />
										Edit
									</Button>
								</div>
							</CardHeader>
							<CardContent className="space-y-3 text-sm">
								<div className="flex flex-wrap items-center gap-1.5">
									<Badge variant={m.role === "owner" ? "default" : "secondary"}>
										{ROLE_LABELS[m.role]}
									</Badge>
									{m.status === "suspended" && (
										<Badge variant="destructive">Deactivated</Badge>
									)}
									{m.twoFactorEnabled && (
										<Badge
											variant="outline"
											className="gap-1 text-emerald-700 dark:text-emerald-400"
										>
											<ShieldCheck className="size-3" /> 2FA
										</Badge>
									)}
								</div>
								<div className="flex items-center gap-1.5 text-xs text-muted-foreground">
									<Building2 className="size-3.5 shrink-0" />
									{m.allLocations
										? "All locations"
										: m.locationIds
												.map((id) => locNameById.get(id) ?? "Lot")
												.join(", ") || "No locations assigned"}
								</div>
								<div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
									<span>
										{m.lastLoginAt
											? `Last sign-in ${new Date(m.lastLoginAt).toLocaleDateString()}`
											: "Never signed in"}
									</span>
									{m.id !== profile?.id && (
										<Button
											variant="ghost"
											size="sm"
											className={
												m.status === "active"
													? "h-7 text-xs text-destructive hover:text-destructive"
													: "h-7 text-xs"
											}
											onClick={() =>
												runWithOptionalStepUp(
													m.status === "active"
														? `Deactivate ${m.name}`
														: `Reactivate ${m.name}`,
													(token) => executeToggleStatus(m, token),
												)
											}
										>
											{m.status === "active" ? (
												<>
													<UserMinus className="mr-1 size-3.5" />
													Deactivate
												</>
											) : (
												<>
													<UserCheck className="mr-1 size-3.5" />
													Reactivate
												</>
											)}
										</Button>
									)}
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			)}

			{invitations.length > 0 && (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Pending invitations</CardTitle>
						<CardDescription>
							Links expire automatically 48 hours after they are sent.
						</CardDescription>
					</CardHeader>
					<CardContent className="divide-y">
						{invitations.map((inv) => (
							<div
								key={inv.id}
								className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
							>
								<div className="min-w-0 text-sm">
									<p className="font-medium">
										{inv.name}{" "}
										<span className="font-normal text-muted-foreground">
											({inv.email})
										</span>
									</p>
									<p className="text-xs text-muted-foreground">
										{ROLE_LABELS[inv.role]} · Expires{" "}
										{new Date(inv.expiresAt).toLocaleString()}
									</p>
								</div>
								<Button
									variant="ghost"
									size="sm"
									className="text-destructive hover:text-destructive"
									onClick={() => void handleRevokeInvite(inv.id)}
								>
									<XCircle className="mr-1 size-3.5" />
									Revoke
								</Button>
							</div>
						))}
					</CardContent>
				</Card>
			)}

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
