import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ArrowLeft,
	Eye,
	EyeOff,
	KeyRound,
	Lock,
	Mail,
	Moon,
	ShieldCheck,
	Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Checkbox } from "#/components/ui/checkbox";
import { Input } from "#/components/ui/input";
import {
	InputOTP,
	InputOTPGroup,
	InputOTPSeparator,
	InputOTPSlot,
} from "#/components/ui/input-otp";
import { Label } from "#/components/ui/label";
import {
	createOtpChallenge,
	formatOtpForDisplay,
	getAdminSession,
	getLockoutState,
	getOwnerProfile,
	type PendingOtpChallenge,
	saveAdminSession,
	verifyCredentials,
	verifyOtpCode,
} from "#/lib/admin/auth";
import { useAdminInventory } from "#/lib/admin/store";
import { useTheme } from "#/lib/theme";

export const Route = createFileRoute("/admin/login")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Sign in — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminLoginPage,
});

function AdminLoginPage() {
	const navigate = useNavigate();
	const { theme, toggle } = useTheme();
	const { logEvent } = useAdminInventory();

	const [step, setStep] = useState<"credentials" | "otp">("credentials");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [trustedDevice, setTrustedDevice] = useState(true);
	const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
	const [firstBackupCode, setFirstBackupCode] = useState("AR-8492-11");
	const [error, setError] = useState<string | null>(null);
	const [lockRemaining, setLockRemaining] = useState(0);

	const [challenge, setChallenge] = useState<PendingOtpChallenge | null>(null);
	const [otpCode, setOtpCode] = useState("");
	const [useBackup, setUseBackup] = useState(false);
	const [resendCooldown, setResendCooldown] = useState(0);

	// Hydrate profile defaults & redirect if already authenticated
	useEffect(() => {
		if (getAdminSession()) {
			navigate({ to: "/admin/inventory", replace: true });
			return;
		}
		const profile = getOwnerProfile();
		setEmail(profile.email);
		setTwoFactorEnabled(profile.twoFactorEnabled);
		setFirstBackupCode(profile.backupCodes[0] ?? "AR-8492-11");

		const lock = getLockoutState();
		if (lock.locked) setLockRemaining(lock.remainingSeconds);
	}, [navigate]);

	useEffect(() => {
		if (lockRemaining <= 0) return;
		const id = window.setInterval(() => {
			const lock = getLockoutState();
			setLockRemaining(lock.remainingSeconds);
			if (!lock.locked) setError(null);
		}, 1000);
		return () => window.clearInterval(id);
	}, [lockRemaining]);

	useEffect(() => {
		if (resendCooldown <= 0) return;
		const id = window.setInterval(() => {
			setResendCooldown((c) => Math.max(0, c - 1));
		}, 1000);
		return () => window.clearInterval(id);
	}, [resendCooldown]);

	const handleCredentialsSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		setError(null);
		const result = verifyCredentials(email, password);
		if (!result.ok) {
			setError(result.error);
			const lock = getLockoutState();
			if (lock.locked) setLockRemaining(lock.remainingSeconds);
			return;
		}

		const profile = getOwnerProfile();
		if (!profile.twoFactorEnabled) {
			saveAdminSession(email, trustedDevice);
			logEvent("login", "Signed in (Email 2FA disabled)");
			toast.success("Signed in to Auto Royal Admin");
			navigate({ to: "/admin/inventory", replace: true });
			return;
		}

		const deliveryEmail = profile.twoFactorEmail || email;
		const nextChallenge = createOtpChallenge(
			deliveryEmail,
			trustedDevice,
			"login",
		);
		setChallenge(nextChallenge);
		setOtpCode("");
		setUseBackup(false);
		setResendCooldown(60);
		setStep("otp");
		toast.info("Security code sent", {
			description: `Demo email to ${nextChallenge.email}: ${formatOtpForDisplay(nextChallenge.code)}`,
		});
	};

	const handleVerifyOtp = (submitted = otpCode) => {
		if (!challenge) return;
		setError(null);
		const res = verifyOtpCode(challenge, submitted);
		if (!res.ok) {
			setError(res.error);
			return;
		}
		saveAdminSession(email || challenge.email, challenge.trustedDevice);
		logEvent(
			"login",
			`Signed in via Email 2FA${res.usedBackupCode ? " (backup code)" : ""}`,
		);
		toast.success("Signed in to Auto Royal Admin");
		navigate({ to: "/admin/inventory", replace: true });
	};

	const handleResend = () => {
		if (!challenge) return;
		const next = createOtpChallenge(
			challenge.email,
			challenge.trustedDevice,
			"login",
		);
		setChallenge(next);
		setOtpCode("");
		setError(null);
		setResendCooldown(60);
		toast.info("New security code sent", {
			description: `Demo email to ${next.email}: ${formatOtpForDisplay(next.code)}`,
		});
	};

	return (
		<div className="flex min-h-svh flex-col bg-background font-sans text-foreground">
			{/* Top minimal bar */}
			<div className="flex h-15 items-center justify-between px-4 sm:px-6">
				<Link
					to="/"
					className="inline-flex items-center gap-2 text-sm font-medium text-text-2 transition-colors hover:text-foreground"
				>
					<ArrowLeft className="size-4" />
					Back to Auto Royal
				</Link>
				<Button
					type="button"
					variant="ghost"
					size="admin-icon"
					onClick={toggle}
					aria-label="Toggle theme"
				>
					{theme === "dark" ? (
						<Sun className="size-4" />
					) : (
						<Moon className="size-4" />
					)}
				</Button>
			</div>

			{/* Centered login card */}
			<main className="grid flex-1 place-items-center px-4 pb-12">
				<div className="w-full max-w-[420px] space-y-6">
					<div className="flex flex-col items-center text-center">
						<img
							src="/brand/logo-on-dark.png"
							alt="Auto Royal"
							className="mb-3 h-8 w-auto light:hidden"
						/>
						<img
							src="/brand/logo-on-light.png"
							alt="Auto Royal"
							className="mb-3 hidden h-8 w-auto light:block"
						/>
						<p className="text-sm text-muted-foreground">
							Inventory Management Admin
						</p>
					</div>

					<Card className="gap-0 py-0 shadow-none">
						{step === "credentials" ? (
							<>
								<CardHeader className="border-b px-6 py-5">
									<CardTitle className="text-base">Sign in</CardTitle>
									<CardDescription className="text-sm">
										{twoFactorEnabled
											? "Enter your credentials. A 6-digit email verification code follows."
											: "Enter your owner email and password to continue."}
									</CardDescription>
								</CardHeader>
								<CardContent className="p-6">
									<form
										onSubmit={handleCredentialsSubmit}
										className="space-y-4"
										noValidate
									>
										<div className="space-y-1.5">
											<Label htmlFor="admin-email" className="text-sm">
												Email
											</Label>
											<Input
												id="admin-email"
												type="email"
												autoComplete="email"
												value={email}
												onChange={(e) => {
													setEmail(e.target.value);
													setError(null);
												}}
												placeholder="owner@autoroyal.example"
												disabled={lockRemaining > 0}
												required
											/>
										</div>

										<div className="space-y-1.5">
											<Label htmlFor="admin-password" className="text-sm">
												Password
											</Label>
											<div className="relative">
												<Input
													id="admin-password"
													type={showPassword ? "text" : "password"}
													autoComplete="current-password"
													value={password}
													onChange={(e) => {
														setPassword(e.target.value);
														setError(null);
													}}
													placeholder="Enter your password"
													className="pr-10"
													disabled={lockRemaining > 0}
													required
												/>
												<button
													type="button"
													onClick={() => setShowPassword((s) => !s)}
													className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted-foreground hover:text-foreground"
													aria-label={
														showPassword ? "Hide password" : "Show password"
													}
												>
													{showPassword ? (
														<EyeOff className="size-4" />
													) : (
														<Eye className="size-4" />
													)}
												</button>
											</div>
										</div>

										<div className="flex items-center gap-2 pt-0.5">
											<Checkbox
												id="trust-device"
												checked={trustedDevice}
												onCheckedChange={(v) => setTrustedDevice(v === true)}
											/>
											<Label
												htmlFor="trust-device"
												className="cursor-pointer text-sm font-normal text-text-2"
											>
												Trust this device for 30 days
											</Label>
										</div>

										{error && (
											<div
												role="alert"
												className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
											>
												{error}
											</div>
										)}

										<Button
											type="submit"
											size="admin-lg"
											className="w-full"
											disabled={lockRemaining > 0}
										>
											<Lock className="size-4" />
											{lockRemaining > 0
												? `Locked (${lockRemaining}s)`
												: twoFactorEnabled
													? "Continue to Email 2FA"
													: "Sign in"}
										</Button>
									</form>

									{/* Subtle demo credentials helper */}
									<div className="mt-5 flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2.5 text-xs">
										<span className="text-muted-foreground">
											Simulated demo mode
										</span>
										<button
											type="button"
											onClick={() => {
												const current = getOwnerProfile();
												setEmail(current.email);
												setPassword(current.password);
												setError(null);
											}}
											className="font-medium text-brand hover:underline"
										>
											Fill demo credentials
										</button>
									</div>
								</CardContent>
							</>
						) : (
							<>
								<CardHeader className="border-b px-6 py-5">
									<div className="mb-1 flex items-center gap-1.5 text-brand">
										<ShieldCheck className="size-4" />
										<span className="text-xs font-semibold uppercase tracking-wider">
											Step 2 of 2 · Email 2FA
										</span>
									</div>
									<CardTitle className="text-base">Check your email</CardTitle>
									<CardDescription className="text-sm">
										We sent a 6-digit verification code to{" "}
										<span className="font-medium text-foreground">
											{challenge?.email}
										</span>
										.
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-5 p-6">
									{challenge && (
										<div className="flex items-center justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2.5 text-sm">
											<div className="flex items-center gap-2 text-text-2">
												<Mail className="size-4 shrink-0 text-brand" />
												<span>
													Demo code:{" "}
													<strong className="font-semibold tracking-wider tabular-nums text-foreground">
														{formatOtpForDisplay(challenge.code)}
													</strong>
												</span>
											</div>
											<Button
												type="button"
												variant="ghost"
												size="admin-sm"
												className="h-7 px-2 text-xs text-brand hover:text-brand"
												onClick={() => {
													setUseBackup(false);
													setOtpCode(challenge.code);
													setError(null);
												}}
											>
												Fill code
											</Button>
										</div>
									)}

									<form
										onSubmit={(e) => {
											e.preventDefault();
											handleVerifyOtp();
										}}
										className="space-y-4"
									>
										{useBackup ? (
											<div className="space-y-2">
												<Label htmlFor="backup-code" className="text-sm">
													One-time backup code
												</Label>
												<Input
													id="backup-code"
													value={otpCode}
													onChange={(e) => {
														setOtpCode(e.target.value);
														setError(null);
													}}
													placeholder={firstBackupCode}
													className="uppercase tracking-wider tabular-nums"
												/>
												<p className="text-xs text-muted-foreground">
													Active backup code example:{" "}
													<strong className="font-medium text-foreground">
														{firstBackupCode}
													</strong>
												</p>
											</div>
										) : (
											<div className="flex flex-col items-center gap-2 py-1">
												<InputOTP
													maxLength={6}
													value={otpCode}
													onChange={(val) => {
														setOtpCode(val);
														setError(null);
														if (val.length === 6) {
															handleVerifyOtp(val);
														}
													}}
												>
													<InputOTPGroup>
														<InputOTPSlot index={0} />
														<InputOTPSlot index={1} />
														<InputOTPSlot index={2} />
													</InputOTPGroup>
													<InputOTPSeparator />
													<InputOTPGroup>
														<InputOTPSlot index={3} />
														<InputOTPSlot index={4} />
														<InputOTPSlot index={5} />
													</InputOTPGroup>
												</InputOTP>
											</div>
										)}

										{error && (
											<div
												role="alert"
												className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-center text-sm font-medium text-destructive"
											>
												{error}
											</div>
										)}

										<Button
											type="submit"
											size="admin-lg"
											className="w-full"
											disabled={
												useBackup
													? otpCode.trim().length < 6
													: otpCode.length !== 6
											}
										>
											<KeyRound className="size-4" />
											Verify & sign in
										</Button>
									</form>

									<div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm text-muted-foreground">
										<button
											type="button"
											onClick={() => {
												setStep("credentials");
												setError(null);
											}}
											className="hover:text-foreground hover:underline"
										>
											← Back
										</button>
										<div className="flex items-center gap-4">
											<button
												type="button"
												onClick={() => {
													setUseBackup((b) => !b);
													setOtpCode("");
													setError(null);
												}}
												className="hover:text-foreground hover:underline"
											>
												{useBackup ? "Use email code" : "Use backup code"}
											</button>
											<button
												type="button"
												disabled={resendCooldown > 0}
												onClick={handleResend}
												className="hover:text-foreground hover:underline disabled:opacity-50"
											>
												{resendCooldown > 0
													? `Resend (${resendCooldown}s)`
													: "Resend"}
											</button>
										</div>
									</div>
								</CardContent>
							</>
						)}
					</Card>

					<p className="text-center text-xs text-muted-foreground">
						Protected area · Authorized Auto Royal personnel only
					</p>
				</div>
			</main>
		</div>
	);
}
