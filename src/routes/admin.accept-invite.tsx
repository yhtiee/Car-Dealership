import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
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
import { useAdminAuth } from "#/lib/admin/auth-context";
import { MIN_PASSWORD_LENGTH } from "#/lib/admin/password-policy";
import {
	acceptStaffInviteFn,
	getStaffInviteFn,
} from "#/server/admin-team.functions";

export const Route = createFileRoute("/admin/accept-invite")({
	staticData: { isAdmin: true },
	validateSearch: z.object({
		token: z.string().optional().catch(undefined),
	}),
	head: () => ({
		meta: [
			{ title: "Accept Invitation — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AcceptInvitePage,
});

function AcceptInvitePage() {
	const { token } = Route.useSearch();
	const navigate = useNavigate();
	const { refreshSession } = useAdminAuth();

	const [loading, setLoading] = useState(true);
	const [invite, setInvite] = useState<{
		name: string;
		email: string;
		roleLabel: string;
	} | null>(null);
	const [name, setName] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);

	useEffect(() => {
		if (!token) {
			setLoading(false);
			return;
		}
		getStaffInviteFn({ data: { token } })
			.then((res) => {
				if (res.valid) {
					setInvite({
						name: res.name,
						email: res.email,
						roleLabel: res.roleLabel,
					});
					setName(res.name);
				}
			})
			.catch(() => {})
			.finally(() => setLoading(false));
	}, [token]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!token) return;
		setError(null);
		if (password !== confirm) {
			setError("Passwords do not match.");
			return;
		}
		setSubmitting(true);
		try {
			const res = await acceptStaffInviteFn({
				data: { token, name, password },
			});
			if (!res.ok) {
				setError(res.error ?? "Could not accept invitation.");
				return;
			}
			await refreshSession();
			toast.success("Welcome to Auto Royal Admin!");
			void navigate({ to: "/admin/inventory" });
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Could not complete registration.",
			);
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="flex min-h-screen items-center justify-center bg-background p-4">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<ShieldCheck className="size-5 text-brand" />
						Auto Royal Admin Invitation
					</CardTitle>
					<CardDescription>
						{loading
							? "Checking your invitation link..."
							: invite
								? `Set your password to join as ${invite.roleLabel}.`
								: "This invitation link is invalid, already used, or has expired."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					{loading ? (
						<div className="flex justify-center py-8">
							<Loader2 className="size-6 animate-spin text-muted-foreground" />
						</div>
					) : !invite ? (
						<Button asChild variant="outline" className="w-full">
							<Link to="/admin/login">Back to Admin Sign-in</Link>
						</Button>
					) : (
						<form onSubmit={handleSubmit} className="space-y-4">
							<div className="space-y-1.5">
								<Label>Email</Label>
								<Input readOnly value={invite.email} className="bg-muted/50" />
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="acc-name">Your name</Label>
								<Input
									id="acc-name"
									required
									value={name}
									onChange={(e) => setName(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="acc-pw">
									Create password (min {MIN_PASSWORD_LENGTH} characters)
								</Label>
								<Input
									id="acc-pw"
									type="password"
									required
									autoComplete="new-password"
									value={password}
									onChange={(e) => setPassword(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="acc-pw2">Confirm password</Label>
								<Input
									id="acc-pw2"
									type="password"
									required
									autoComplete="new-password"
									value={confirm}
									onChange={(e) => setConfirm(e.target.value)}
								/>
							</div>
							{error && <p className="text-sm text-destructive">{error}</p>}
							<Button type="submit" className="w-full" disabled={submitting}>
								{submitting && (
									<Loader2 className="mr-1.5 size-4 animate-spin" />
								)}
								Activate account & sign in
							</Button>
						</form>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
