import { Loader2, Mail, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
	adminRequestStepUpOtpFn,
	adminVerifyStepUpOtpFn,
} from "#/server/admin-auth.functions";

export function StepUpMfaDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel = "Verify & continue",
	targetEmail,
	onVerified,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: string;
	confirmLabel?: string;
	targetEmail?: string;
	onVerified: (stepUpToken: string) => void | Promise<void>;
}) {
	const [challengeId, setChallengeId] = useState<string | null>(null);
	const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	const [verifying, setVerifying] = useState(false);
	const [code, setCode] = useState("");
	const [useBackup, setUseBackup] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [cooldown, setCooldown] = useState(0);

	const sendChallenge = useCallback(async () => {
		setSending(true);
		setError(null);
		try {
			const res = await adminRequestStepUpOtpFn({
				data: { targetEmail, actionLabel: title },
			});
			if (!res.ok) {
				setError(res.error);
				return;
			}
			setChallengeId(res.challengeId);
			setMaskedEmail(res.maskedEmail);
			setCooldown(45);
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Could not send security code.",
			);
		} finally {
			setSending(false);
		}
	}, [targetEmail, title]);

	useEffect(() => {
		if (!open) {
			setCode("");
			setError(null);
			setUseBackup(false);
			setChallengeId(null);
			setMaskedEmail(null);
			return;
		}
		sendChallenge();
	}, [open, sendChallenge]);

	useEffect(() => {
		if (cooldown <= 0) return;
		const id = window.setInterval(() => {
			setCooldown((c) => Math.max(0, c - 1));
		}, 1000);
		return () => window.clearInterval(id);
	}, [cooldown]);

	const handleVerify = async (submitted = code) => {
		if (!challengeId || verifying) return;
		setVerifying(true);
		setError(null);
		try {
			const res = await adminVerifyStepUpOtpFn({
				data: { challengeId, code: submitted },
			});
			if (!res.ok) {
				setError(res.error);
				return;
			}
			onOpenChange(false);
			await onVerified(res.stepUpToken);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Verification failed.");
		} finally {
			setVerifying(false);
		}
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

				<div className="space-y-4 py-1">
					{sending ? (
						<div className="flex items-center justify-center gap-2 rounded-md border bg-muted/40 py-6 text-sm text-muted-foreground">
							<Loader2 className="size-4 animate-spin text-brand" />
							<span>Sending verification code via email…</span>
						</div>
					) : (
						<>
							{maskedEmail && (
								<div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-text-2">
									<Mail className="size-4 shrink-0 text-brand" />
									<span>
										6-digit code sent to{" "}
										<strong className="font-medium text-foreground">
											{maskedEmail}
										</strong>
									</span>
								</div>
							)}

							{useBackup ? (
								<div className="space-y-2">
									<label
										htmlFor="stepup-backup-code"
										className="text-sm font-medium text-foreground"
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
										disabled={!challengeId || verifying}
										onChange={(val) => {
											setCode(val);
											setError(null);
											if (val.length === 6) {
												handleVerify(val);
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
									<p className="text-xs text-muted-foreground">
										Enter the 6-digit security code from your inbox.
									</p>
								</div>
							)}
						</>
					)}

					{error && (
						<p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-center text-sm font-medium text-destructive">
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
							disabled={cooldown > 0 || sending}
							className="underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
							onClick={() => {
								setCode("");
								sendChallenge();
							}}
						>
							{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
						</button>
					</div>
				</div>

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
						disabled={
							!challengeId ||
							verifying ||
							(useBackup ? code.trim().length < 6 : code.length !== 6)
						}
					>
						{verifying && <Loader2 className="size-4 animate-spin" />}
						{confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
