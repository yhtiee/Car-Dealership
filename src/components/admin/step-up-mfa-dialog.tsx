import { Mail, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import {
	InputOTP,
	InputOTPGroup,
	InputOTPSeparator,
	InputOTPSlot,
} from "#/components/ui/input-otp";
import {
	createOtpChallenge,
	formatOtpForDisplay,
	getAdminSession,
	getOwnerProfile,
	type PendingOtpChallenge,
	verifyOtpCode,
} from "#/lib/admin/auth";

export function StepUpMfaDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel = "Verify & continue",
	onVerified,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: string;
	confirmLabel?: string;
	onVerified: () => void;
}) {
	const [challenge, setChallenge] = useState<PendingOtpChallenge | null>(null);
	const [code, setCode] = useState("");
	const [useBackup, setUseBackup] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [cooldown, setCooldown] = useState(0);

	useEffect(() => {
		if (!open) {
			setCode("");
			setError(null);
			setUseBackup(false);
			return;
		}
		const profile = getOwnerProfile();
		const email =
			profile.twoFactorEmail || getAdminSession()?.email || profile.email;
		setChallenge(createOtpChallenge(email, false, "step_up"));
		setCooldown(30);
	}, [open]);

	useEffect(() => {
		if (cooldown <= 0) return;
		const id = window.setInterval(() => {
			setCooldown((c) => Math.max(0, c - 1));
		}, 1000);
		return () => window.clearInterval(id);
	}, [cooldown]);

	const handleResend = () => {
		const profile = getOwnerProfile();
		const email =
			profile.twoFactorEmail || getAdminSession()?.email || profile.email;
		setChallenge(createOtpChallenge(email, false, "step_up"));
		setCode("");
		setError(null);
		setCooldown(30);
	};

	const handleVerify = (submitted = code) => {
		if (!challenge) return;
		const res = verifyOtpCode(challenge, submitted);
		if (!res.ok) {
			setError(res.error);
			return;
		}
		onOpenChange(false);
		onVerified();
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<div className="mb-1 flex items-center gap-2 text-brand">
						<ShieldCheck className="size-4" />
						<span className="text-xs font-semibold uppercase tracking-wider">
							Email 2FA confirmation
						</span>
					</div>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>

				{challenge && (
					<div className="space-y-4 py-1">
						<div className="flex items-center justify-between gap-3 rounded-md border bg-muted/50 px-3 py-2.5 text-xs">
							<div className="flex items-center gap-2 text-muted-foreground">
								<Mail className="size-3.5 shrink-0 text-brand" />
								<span>
									Demo email to{" "}
									<strong className="font-medium text-foreground">
										{challenge.email}
									</strong>
									:{" "}
									<strong className="font-semibold tracking-wider tabular-nums text-foreground">
										{formatOtpForDisplay(challenge.code)}
									</strong>
								</span>
							</div>
							<Button
								type="button"
								variant="ghost"
								size="admin-sm"
								className="h-7 shrink-0 px-2 text-xs text-brand hover:text-brand"
								onClick={() => {
									setUseBackup(false);
									setCode(challenge.code);
									setError(null);
								}}
							>
								Fill
							</Button>
						</div>

						{useBackup ? (
							<div className="space-y-2">
								<label
									htmlFor="stepup-backup-code"
									className="text-xs font-medium text-muted-foreground"
								>
									One-time backup code
								</label>
								<Input
									id="stepup-backup-code"
									value={code}
									onChange={(e) => {
										setCode(e.target.value);
										setError(null);
									}}
									placeholder="AR-8492-11"
									className="uppercase tracking-wider tabular-nums"
								/>
							</div>
						) : (
							<div className="flex flex-col items-center gap-2 py-2">
								<InputOTP
									maxLength={6}
									value={code}
									onChange={(val) => {
										setCode(val);
										setError(null);
										if (val.length === 6) handleVerify(val);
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
								<p className="text-xs text-muted-foreground">
									Enter the 6-digit security code sent to your email.
								</p>
							</div>
						)}

						{error && (
							<p className="text-center text-xs font-medium text-destructive">
								{error}
							</p>
						)}

						<div className="flex items-center justify-between text-xs text-muted-foreground">
							<button
								type="button"
								className="underline-offset-4 hover:text-foreground hover:underline"
								onClick={() => {
									setUseBackup((b) => !b);
									setCode("");
									setError(null);
								}}
							>
								{useBackup ? "Use 6-digit email code" : "Use backup code"}
							</button>
							<button
								type="button"
								disabled={cooldown > 0}
								className="underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
								onClick={handleResend}
							>
								{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
							</button>
						</div>
					</div>
				)}

				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						size="admin"
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						size="admin"
						onClick={() => handleVerify()}
						disabled={useBackup ? code.trim().length < 6 : code.length !== 6}
					>
						{confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
