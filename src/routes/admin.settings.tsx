import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	Copy,
	Eye,
	EyeOff,
	KeyRound,
	Loader2,
	Mail,
	RefreshCw,
	ShieldAlert,
	ShieldCheck,
	User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { SettingsSkeleton } from "#/components/admin/admin-skeletons";
import { HistoryReportSettingsCard } from "#/components/admin/history-report-settings-card";
import { SpamProtectionSettingsCard } from "#/components/admin/spam-protection-settings-card";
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
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Switch } from "#/components/ui/switch";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { MIN_PASSWORD_LENGTH } from "#/lib/admin/password-policy";
import {
	adminChangePasswordFn,
	adminRegenerateBackupCodesFn,
	adminSetTwoFactorFn,
	adminUpdateOwnerProfileFn,
} from "#/server/admin-auth.functions";

export const Route = createFileRoute("/admin/settings")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Settings — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminSettingsPage,
});

function AdminSettingsPage() {
	const { profile, refreshSession } = useAdminAuth();

	const [name, setName] = useState(profile?.name ?? "");
	const [email, setEmail] = useState(profile?.email ?? "");
	const [twoFactorEmail, setTwoFactorEmail] = useState(
		profile?.twoFactorEmail ?? "",
	);
	const [timeoutMinutes, setTimeoutMinutes] = useState(
		String(profile?.sessionTimeoutMinutes ?? 30),
	);
	const [emailPassword, setEmailPassword] = useState("");
	const [savingProfile, setSavingProfile] = useState(false);
	const [savingPrefs, setSavingPrefs] = useState(false);

	// Password form
	const [currentPw, setCurrentPw] = useState("");
	const [newPw, setNewPw] = useState("");
	const [confirmPw, setConfirmPw] = useState("");
	const [showCurrentPw, setShowCurrentPw] = useState(false);
	const [showNewPw, setShowNewPw] = useState(false);
	const [savingPw, setSavingPw] = useState(false);
	const [pwError, setPwError] = useState<string | null>(null);

	// 2FA & one-time backup codes (returned once after regeneration)
	const [freshBackupCodes, setFreshBackupCodes] = useState<string[] | null>(
		null,
	);
	const [mfaAction, setMfaAction] = useState<
		null | "enable" | "disable" | "regenerate"
	>(null);

	useEffect(() => {
		if (!profile) return;
		setName(profile.name);
		setEmail(profile.email);
		setTwoFactorEmail(profile.twoFactorEmail);
		setTimeoutMinutes(String(profile.sessionTimeoutMinutes));
	}, [profile]);

	if (!profile) {
		return <SettingsSkeleton />;
	}

	const emailChanged = email.trim().toLowerCase() !== profile.email;
	const profileDirty = name.trim() !== profile.name || emailChanged;

	const twoFactorSettingsDirty =
		(!profile.twoFactorEnabled &&
			twoFactorEmail.trim().toLowerCase() !== profile.twoFactorEmail) ||
		Number(timeoutMinutes) !== profile.sessionTimeoutMinutes;

	const handleSaveProfile = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleanName = name.trim();
		const cleanEmail = email.trim().toLowerCase();
		if (!cleanName) {
			toast.error("Enter the owner name");
			return;
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
			toast.error("Enter a valid email address");
			return;
		}
		if (emailChanged && !emailPassword) {
			toast.error("Enter your current password to change the sign-in email");
			return;
		}
		setSavingProfile(true);
		try {
			const res = await adminUpdateOwnerProfileFn({
				data: {
					name: cleanName,
					email: cleanEmail,
					currentPassword: emailChanged ? emailPassword : undefined,
				},
			});
			if (!res.ok) {
				toast.error(res.error);
				return;
			}
			setEmailPassword("");
			await refreshSession();
			toast.success(
				emailChanged
					? "Sign-in email changed. Other devices have been signed out."
					: "Owner details saved",
			);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not update owner details",
			);
		} finally {
			setSavingProfile(false);
		}
	};

	const handleChangePassword = async (e: React.FormEvent) => {
		e.preventDefault();
		setPwError(null);
		if (newPw !== confirmPw) {
			setPwError("New password and confirmation do not match.");
			return;
		}
		setSavingPw(true);
		try {
			const res = await adminChangePasswordFn({
				data: { currentPassword: currentPw, newPassword: newPw },
			});
			if (!res.ok) {
				setPwError(res.error);
				return;
			}
			setCurrentPw("");
			setNewPw("");
			setConfirmPw("");
			toast.success(
				"Password updated. Any other signed-in devices have been signed out.",
			);
		} catch (err) {
			setPwError(
				err instanceof Error ? err.message : "Could not update password.",
			);
		} finally {
			setSavingPw(false);
		}
	};

	const handleSaveSecurityPrefs = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleanMfaEmail = twoFactorEmail.trim().toLowerCase();
		if (
			!profile.twoFactorEnabled &&
			!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanMfaEmail)
		) {
			toast.error("Enter a valid 2FA delivery email");
			return;
		}
		setSavingPrefs(true);
		try {
			const res = await adminUpdateOwnerProfileFn({
				data: {
					twoFactorEmail: profile.twoFactorEnabled ? undefined : cleanMfaEmail,
					sessionTimeoutMinutes: Number(timeoutMinutes) || 30,
				},
			});
			if (!res.ok) {
				toast.error(res.error);
				return;
			}
			await refreshSession();
			toast.success("Security preferences saved");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save preferences",
			);
		} finally {
			setSavingPrefs(false);
		}
	};

	const handleRegenerateDirect = async (stepUpToken?: string) => {
		try {
			const res = await adminRegenerateBackupCodesFn({
				data: { stepUpToken },
			});
			if (!res.ok) {
				toast.error(res.error);
				return;
			}
			setFreshBackupCodes(res.codes);
			await refreshSession();
			toast.success("Generated 5 new backup codes — copy them now");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not regenerate codes",
			);
		}
	};

	const handleCopyBackupCodes = () => {
		if (!freshBackupCodes) return;
		navigator.clipboard?.writeText(freshBackupCodes.join("\n")).then(
			() => toast.success("Backup codes copied to clipboard"),
			() => toast.info("Copy failed — select codes manually"),
		);
	};

	const hasMinLen = newPw.length >= MIN_PASSWORD_LENGTH;
	const hasLetterAndNum = /[A-Za-z]/.test(newPw) && /\d/.test(newPw);

	return (
		<div className="space-y-6">
			{/* Top row: Owner Details + Password */}
			<div className="grid gap-5 lg:grid-cols-2">
				{/* 1. Owner Profile */}
				<Card className="flex flex-col gap-0 py-0 shadow-none">
					<CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
						<div>
							<CardTitle className="flex items-center gap-2 text-base">
								<User className="size-4 text-brand" />
								Owner details
							</CardTitle>
							<CardDescription className="mt-1 text-sm">
								Displayed in the admin sidebar, audit logs, and export records.
							</CardDescription>
						</div>
						<Badge variant="secondary" className="rounded-md text-xs">
							Role: Owner
						</Badge>
					</CardHeader>
					<CardContent className="flex flex-1 flex-col p-5">
						<form
							onSubmit={handleSaveProfile}
							className="flex flex-1 flex-col justify-between gap-4"
						>
							<div className="space-y-4">
								<div className="space-y-1.5">
									<Label htmlFor="owner-name" className="text-sm">
										Full name
									</Label>
									<Input
										id="owner-name"
										value={name}
										onChange={(e) => setName(e.target.value)}
										placeholder="e.g. Ismail"
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="owner-email" className="text-sm">
										Email address
									</Label>
									<Input
										id="owner-email"
										type="email"
										value={email}
										onChange={(e) => setEmail(e.target.value)}
										placeholder="admin@autoroyal.com"
									/>
								</div>
								{emailChanged && (
									<div className="space-y-1.5">
										<Label htmlFor="owner-email-password" className="text-sm">
											Current password (required to change sign-in email)
										</Label>
										<Input
											id="owner-email-password"
											type="password"
											autoComplete="current-password"
											value={emailPassword}
											onChange={(e) => setEmailPassword(e.target.value)}
										/>
									</div>
								)}
							</div>

							<div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
								<p className="text-xs text-muted-foreground tabular-nums">
									Updated {new Date(profile.updatedAt).toLocaleDateString()}
								</p>
								<Button
									type="submit"
									size="admin"
									disabled={!profileDirty || savingProfile}
								>
									{savingProfile && (
										<Loader2 className="size-3.5 animate-spin" />
									)}
									Save owner details
								</Button>
							</div>
						</form>
					</CardContent>
				</Card>

				{/* 2. Password Update */}
				<Card className="flex flex-col gap-0 py-0 shadow-none">
					<CardHeader className="border-b px-5 py-4">
						<CardTitle className="flex items-center gap-2 text-base">
							<KeyRound className="size-4 text-brand" />
							Password
						</CardTitle>
						<CardDescription className="mt-1 text-sm">
							Use at least {MIN_PASSWORD_LENGTH} characters including a letter
							and a number.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-1 flex-col p-5">
						<form
							onSubmit={handleChangePassword}
							className="flex flex-1 flex-col justify-between gap-4"
						>
							<div className="space-y-4">
								<div className="space-y-1.5">
									<Label htmlFor="pw-current" className="text-sm">
										Current password
									</Label>
									<div className="relative">
										<Input
											id="pw-current"
											type={showCurrentPw ? "text" : "password"}
											value={currentPw}
											onChange={(e) => {
												setCurrentPw(e.target.value);
												setPwError(null);
											}}
											placeholder="Enter current password"
											className="pr-10"
											required
										/>
										<button
											type="button"
											onClick={() => setShowCurrentPw((s) => !s)}
											className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted-foreground hover:text-foreground"
											aria-label={
												showCurrentPw ? "Hide password" : "Show password"
											}
										>
											{showCurrentPw ? (
												<EyeOff className="size-4" />
											) : (
												<Eye className="size-4" />
											)}
										</button>
									</div>
								</div>

								<div className="grid gap-4 sm:grid-cols-2">
									<div className="space-y-1.5">
										<Label htmlFor="pw-new" className="text-sm">
											New password
										</Label>
										<div className="relative">
											<Input
												id="pw-new"
												type={showNewPw ? "text" : "password"}
												value={newPw}
												onChange={(e) => {
													setNewPw(e.target.value);
													setPwError(null);
												}}
												placeholder="Min 12 characters"
												className="pr-10"
												required
											/>
											<button
												type="button"
												onClick={() => setShowNewPw((s) => !s)}
												className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted-foreground hover:text-foreground"
												aria-label={
													showNewPw ? "Hide password" : "Show password"
												}
											>
												{showNewPw ? (
													<EyeOff className="size-4" />
												) : (
													<Eye className="size-4" />
												)}
											</button>
										</div>
									</div>

									<div className="space-y-1.5">
										<Label htmlFor="pw-confirm" className="text-sm">
											Confirm password
										</Label>
										<Input
											id="pw-confirm"
											type={showNewPw ? "text" : "password"}
											value={confirmPw}
											onChange={(e) => {
												setConfirmPw(e.target.value);
												setPwError(null);
											}}
											placeholder="Re-enter password"
											required
										/>
									</div>
								</div>

								{newPw.length > 0 && (
									<div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
										<span
											className={
												hasMinLen ? "text-success" : "text-muted-foreground"
											}
										>
											{hasMinLen ? "✓" : "○"} {MIN_PASSWORD_LENGTH}+ characters
										</span>
										<span
											className={
												hasLetterAndNum
													? "text-success"
													: "text-muted-foreground"
											}
										>
											{hasLetterAndNum ? "✓" : "○"} Letter & number
										</span>
										<span
											className={
												confirmPw.length > 0 && newPw === confirmPw
													? "text-success"
													: "text-muted-foreground"
											}
										>
											{confirmPw.length > 0 && newPw === confirmPw ? "✓" : "○"}{" "}
											Match
										</span>
									</div>
								)}

								{pwError && (
									<div
										role="alert"
										className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
									>
										{pwError}
									</div>
								)}
							</div>

							<div className="flex justify-end border-t pt-4">
								<Button
									type="submit"
									size="admin"
									disabled={!currentPw || !newPw || !confirmPw || savingPw}
								>
									{savingPw && <Loader2 className="size-3.5 animate-spin" />}
									Update password
								</Button>
							</div>
						</form>
					</CardContent>
				</Card>
			</div>

			{/* 3. Two-Factor Authentication (Email 2FA via Resend) */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
					<div>
						<CardTitle className="flex items-center gap-2 text-base">
							{profile.twoFactorEnabled ? (
								<ShieldCheck className="size-4 text-success" />
							) : (
								<ShieldAlert className="size-4 text-warning" />
							)}
							Two-Factor Authentication (Email 2FA)
						</CardTitle>
						<CardDescription className="mt-1 text-sm">
							Require a 6-digit email verification code delivered via Resend
							whenever signing in or performing sensitive actions.
						</CardDescription>
					</div>
					<span
						className={
							profile.twoFactorEnabled
								? "inline-flex items-center gap-1.5 rounded-md border border-success/30 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success"
								: "inline-flex items-center gap-1.5 rounded-md border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning"
						}
					>
						<span className="size-1.5 rounded-full bg-current" />
						{profile.twoFactorEnabled ? "Enabled" : "Disabled"}
					</span>
				</CardHeader>

				<CardContent className="grid gap-6 p-5 lg:grid-cols-2">
					{/* Left column */}
					<div className="space-y-4">
						<div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 p-4">
							<div className="space-y-1">
								<Label
									htmlFor="toggle-2fa"
									className="cursor-pointer text-sm font-semibold"
								>
									Require Email 2FA at sign-in
								</Label>
								<p className="text-sm text-muted-foreground">
									{profile.twoFactorEnabled
										? `Active — codes are emailed to ${profile.twoFactorEmail}.`
										: "Off by default — turn on to require a 6-digit email code at login."}
								</p>
							</div>
							<Switch
								id="toggle-2fa"
								checked={profile.twoFactorEnabled}
								onCheckedChange={(checked) => {
									setMfaAction(checked ? "enable" : "disable");
								}}
							/>
						</div>

						<form onSubmit={handleSaveSecurityPrefs} className="space-y-4">
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="mfa-email" className="text-sm">
										2FA verification email
									</Label>
									<div className="relative">
										<Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
										<Input
											id="mfa-email"
											type="email"
											value={twoFactorEmail}
											onChange={(e) => setTwoFactorEmail(e.target.value)}
											className="pl-9"
											disabled={profile.twoFactorEnabled}
										/>
									</div>
									{profile.twoFactorEnabled && (
										<p className="text-xs text-muted-foreground">
											To change it, turn 2FA off, then on again with the new
											address.
										</p>
									)}
								</div>

								<div className="space-y-1.5">
									<Label htmlFor="session-timeout" className="text-sm">
										Session timeout
									</Label>
									<Select
										value={timeoutMinutes}
										onValueChange={setTimeoutMinutes}
									>
										<SelectTrigger id="session-timeout" className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="15">15 minutes</SelectItem>
											<SelectItem value="30">30 minutes (default)</SelectItem>
											<SelectItem value="60">60 minutes</SelectItem>
										</SelectContent>
									</Select>
								</div>
							</div>

							{twoFactorSettingsDirty && (
								<div className="flex justify-end">
									<Button type="submit" size="admin" disabled={savingPrefs}>
										{savingPrefs && (
											<Loader2 className="size-3.5 animate-spin" />
										)}
										Save security preferences
									</Button>
								</div>
							)}
						</form>
					</div>

					{/* Right column: Recovery Backup Codes (hashed in Postgres) */}
					<div className="flex flex-col justify-between space-y-4 rounded-lg border bg-muted/20 p-4">
						<div className="space-y-3">
							<div>
								<h3 className="text-sm font-semibold">
									One-time recovery backup codes
								</h3>
								<p className="mt-0.5 text-sm text-muted-foreground">
									{profile.backupCodesRemaining} unused recovery{" "}
									{profile.backupCodesRemaining === 1 ? "code" : "codes"} stored
									securely (hashed in database). Regenerate to view and save a
									fresh set.
								</p>
							</div>

							{freshBackupCodes ? (
								<div className="space-y-2">
									<p className="text-xs font-medium text-brand">
										Save these codes now — they are only shown once:
									</p>
									<div className="grid grid-cols-2 gap-2">
										{freshBackupCodes.map((code) => (
											<div
												key={code}
												className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-sm font-medium tracking-wider tabular-nums"
											>
												<span>{code}</span>
												<CheckCircle2 className="size-3.5 text-success" />
											</div>
										))}
									</div>
								</div>
							) : (
								<div className="grid grid-cols-2 gap-2">
									{Array.from(
										{ length: Math.min(profile.backupCodesRemaining, 5) },
										(_, i) => `slot-${i}`,
									).map((slotKey) => (
										<div
											key={slotKey}
											className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-sm font-medium tracking-wider tabular-nums text-muted-foreground"
										>
											<span>AR-••••-••</span>
											<CheckCircle2 className="size-3.5 opacity-40" />
										</div>
									))}
								</div>
							)}
						</div>

						<div className="flex flex-wrap items-center gap-2 border-t pt-3">
							{freshBackupCodes && (
								<Button
									type="button"
									variant="outline"
									size="admin-sm"
									onClick={handleCopyBackupCodes}
								>
									<Copy className="size-3.5" />
									Copy all
								</Button>
							)}
							<Button
								type="button"
								variant="outline"
								size="admin-sm"
								onClick={() => {
									if (profile.twoFactorEnabled) {
										setMfaAction("regenerate");
									} else {
										handleRegenerateDirect();
									}
								}}
							>
								<RefreshCw className="size-3.5" />
								Generate new codes
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>

			{/* Vehicle History Report Provider (CARFAX & Approved Providers) */}
			<HistoryReportSettingsCard />

			{/* Website Spam Protection (PRD §12.3) */}
			<SpamProtectionSettingsCard />

			{/* Step-up Email 2FA confirmation dialog */}
			<StepUpMfaDialog
				open={mfaAction !== null}
				onOpenChange={(open) => {
					if (!open) setMfaAction(null);
				}}
				targetEmail={
					mfaAction === "enable"
						? twoFactorEmail.trim().toLowerCase()
						: undefined
				}
				title={
					mfaAction === "disable"
						? "Disable Email 2FA?"
						: mfaAction === "enable"
							? "Verify email to enable 2FA"
							: "Regenerate recovery backup codes"
				}
				description={
					mfaAction === "disable"
						? "Confirm your identity via email code before turning off Two-Factor Authentication."
						: mfaAction === "enable"
							? `Confirm you can receive security codes at ${twoFactorEmail} to activate Email 2FA.`
							: "Old backup codes will stop working immediately after regeneration."
				}
				confirmLabel={
					mfaAction === "disable"
						? "Verify & disable 2FA"
						: mfaAction === "enable"
							? "Verify & enable 2FA"
							: "Verify & regenerate"
				}
				onVerified={async (stepUpToken) => {
					try {
						if (mfaAction === "disable" || mfaAction === "enable") {
							const res = await adminSetTwoFactorFn({
								data: {
									enabled: mfaAction === "enable",
									stepUpToken,
								},
							});
							if (!res.ok) {
								toast.error(res.error);
								return;
							}
							await refreshSession();
							if (mfaAction === "enable") {
								toast.success("Email 2FA enabled");
							} else {
								toast.warning("Email 2FA disabled");
							}
						} else if (mfaAction === "regenerate") {
							await handleRegenerateDirect(stepUpToken);
						}
					} catch (err) {
						toast.error(
							err instanceof Error ? err.message : "Could not update 2FA",
						);
					} finally {
						setMfaAction(null);
					}
				}}
			/>
		</div>
	);
}
