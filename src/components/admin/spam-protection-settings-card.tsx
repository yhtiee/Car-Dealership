import { Link } from "@tanstack/react-router";
import { Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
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
import {
	DEFAULT_SPAM_SETTINGS,
	type DealerSpamSettings,
	SPAM_RETENTION_OPTIONS,
} from "#/lib/spam";
import { getSpamMetricsFn } from "#/server/admin-leads.functions";
import {
	getAdminSpamSettingsFn,
	updateAdminSpamSettingsFn,
} from "#/server/dealer-settings.functions";

export function SpamProtectionSettingsCard() {
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState<DealerSpamSettings>(DEFAULT_SPAM_SETTINGS);
	const [enabled, setEnabled] = useState(DEFAULT_SPAM_SETTINGS.enabled);
	const [flagDisposableEmails, setFlagDisposableEmails] = useState(
		DEFAULT_SPAM_SETTINGS.flagDisposableEmails,
	);
	const [retentionDays, setRetentionDays] = useState(
		String(DEFAULT_SPAM_SETTINGS.retentionDays),
	);
	const [metrics, setMetrics] = useState<{
		totalLast30d: number;
		spamLast30d: number;
		spamSharePct: number;
	} | null>(null);

	useEffect(() => {
		let cancelled = false;
		void Promise.all([
			getAdminSpamSettingsFn().catch(() => null),
			getSpamMetricsFn().catch(() => null),
		])
			.then(([cfg, m]) => {
				if (cancelled) return;
				if (cfg) {
					setSaved(cfg);
					setEnabled(cfg.enabled);
					setFlagDisposableEmails(cfg.flagDisposableEmails);
					setRetentionDays(String(cfg.retentionDays));
				}
				if (m) setMetrics(m);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const isDirty =
		enabled !== saved.enabled ||
		flagDisposableEmails !== saved.flagDisposableEmails ||
		Number(retentionDays) !== saved.retentionDays;

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		try {
			const next = await updateAdminSpamSettingsFn({
				data: {
					enabled,
					flagDisposableEmails,
					retentionDays: Number(retentionDays) || 30,
				},
			});
			setSaved(next);
			setEnabled(next.enabled);
			setFlagDisposableEmails(next.flagDisposableEmails);
			setRetentionDays(String(next.retentionDays));
			toast.success("Spam protection settings saved");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save spam settings",
			);
		} finally {
			setSaving(false);
		}
	};

	return (
		<Card className="gap-0 py-0 shadow-none">
			<CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
				<div>
					<CardTitle className="flex items-center gap-2 text-base">
						{saved.enabled ? (
							<ShieldCheck className="size-4 text-success" />
						) : (
							<ShieldAlert className="size-4 text-warning" />
						)}
						Website Spam Protection
					</CardTitle>
					<CardDescription className="mt-1 text-sm">
						Cloudflare Turnstile, honeypot traps, per-IP rate limits, and
						heuristic scoring keep junk out of your inbox without losing real
						leads.
					</CardDescription>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Badge
						variant="outline"
						className={
							saved.turnstileConfigured
								? "border-success/30 bg-success/10 text-success"
								: "border-warning/30 bg-warning/10 text-warning"
						}
					>
						Turnstile: {saved.turnstileConfigured ? "Active" : "Not configured"}
					</Badge>
					{metrics && (
						<Badge variant="secondary" className="tabular-nums">
							30d spam: {metrics.spamLast30d} ({metrics.spamSharePct}%)
						</Badge>
					)}
				</div>
			</CardHeader>

			<CardContent className="p-5">
				{loading ? (
					<div className="space-y-3">
						<Skeleton className="h-14 w-full" />
						<Skeleton className="h-14 w-full" />
					</div>
				) : (
					<form onSubmit={handleSave} className="space-y-4">
						<div className="grid gap-4 lg:grid-cols-2">
							<div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 p-4">
								<div className="space-y-1">
									<Label
										htmlFor="spam-enabled"
										className="cursor-pointer text-sm font-semibold"
									>
										Automatic spam quarantine
									</Label>
									<p className="text-sm text-muted-foreground">
										Hold suspected bot submissions in{" "}
										<Link
											to="/admin/crm/spam"
											className="font-medium text-brand underline-offset-4 hover:underline"
										>
											CRM → Spam
										</Link>{" "}
										and suppress email alerts and CRM exports.
									</p>
								</div>
								<Switch
									id="spam-enabled"
									checked={enabled}
									onCheckedChange={setEnabled}
								/>
							</div>

							<div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 p-4">
								<div className="space-y-1">
									<Label
										htmlFor="spam-disposable"
										className="cursor-pointer text-sm font-semibold"
									>
										Flag disposable email domains
									</Label>
									<p className="text-sm text-muted-foreground">
										Add spam score weight when a form uses a known throwaway
										mail host (e.g. Mailinator, Guerrilla Mail).
									</p>
								</div>
								<Switch
									id="spam-disposable"
									checked={flagDisposableEmails}
									onCheckedChange={setFlagDisposableEmails}
									disabled={!enabled}
								/>
							</div>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label htmlFor="spam-retention" className="text-sm">
									Spam cleanup window
								</Label>
								<Select value={retentionDays} onValueChange={setRetentionDays}>
									<SelectTrigger id="spam-retention" className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{SPAM_RETENTION_OPTIONS.map((days) => (
											<SelectItem key={days} value={String(days)}>
												{days} days
												{days === 30 ? " (default)" : ""}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<p className="text-xs text-muted-foreground">
									Used by the one-click purge action in CRM → Spam.
								</p>
							</div>

							{!saved.turnstileConfigured && (
								<div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">
									<p className="font-medium text-foreground">
										Turnstile keys not set
									</p>
									<p className="mt-1">
										Set{" "}
										<code className="rounded bg-muted px-1 py-0.5">
											VITE_TURNSTILE_SITE_KEY
										</code>{" "}
										and{" "}
										<code className="rounded bg-muted px-1 py-0.5">
											TURNSTILE_SECRET_KEY
										</code>{" "}
										in your hosting environment to activate invisible CAPTCHA on
										all public forms. Honeypot, rate limits, and content checks
										remain active.
									</p>
								</div>
							)}
						</div>

						<div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
							<Link
								to="/admin/crm/spam"
								className="text-xs font-medium text-brand underline-offset-4 hover:underline"
							>
								Review Spam folder →
							</Link>
							<Button type="submit" size="admin" disabled={!isDirty || saving}>
								{saving && <Loader2 className="size-3.5 animate-spin" />}
								Save spam settings
							</Button>
						</div>
					</form>
				)}
			</CardContent>
		</Card>
	);
}
