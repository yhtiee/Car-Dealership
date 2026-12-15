import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";
import { Breadcrumbs } from "#/components/layout/page-header";
import { inputCls } from "#/components/leads/lead-form";
import { Button } from "#/components/ui/button";
import { useDealer } from "#/lib/dealer";
import { seo } from "#/lib/seo";
import { optOutOfMarketingFn } from "#/server/privacy.functions";

export const Route = createFileRoute("/unsubscribe")({
	head: () => ({
		...seo({
			title: "Unsubscribe from Marketing",
			description:
				"Stop marketing emails and texts from Auto Royal Auto Sales.",
			path: "/unsubscribe",
		}),
		meta: [{ name: "robots", content: "noindex" }],
	}),
	component: UnsubscribePage,
});

function UnsubscribePage() {
	const dealer = useDealer();
	const [email, setEmail] = useState("");
	const [phone, setPhone] = useState("");
	const [website, setWebsite] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [done, setDone] = useState(false);

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");
		if (!email.trim() && phone.replace(/\D/g, "").length < 10) {
			setError("Enter your email address or a 10-digit phone number.");
			return;
		}
		setBusy(true);
		try {
			await optOutOfMarketingFn({ data: { email, phone, website } });
			setDone(true);
		} catch {
			setError(
				`Something went wrong. Please try again, or email ${dealer.email}.`,
			);
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="container-page pt-[calc(var(--hdr-h)+28px)] pb-24 lg:pt-[calc(var(--hdr-h)+44px)]">
			<Breadcrumbs
				items={[{ label: "Home", to: "/" }, { label: "Unsubscribe" }]}
			/>
			<div className="mt-6 max-w-[560px]">
				<h1 className="font-semibold leading-[1.02] tracking-[-0.04em] text-[clamp(34px,4vw,56px)]">
					Unsubscribe from marketing
				</h1>
				{done ? (
					<output className="mt-8 flex gap-3 rounded-lg border bg-card p-5">
						<Check className="mt-0.5 size-5 flex-none text-success" />
						<p className="text-text-2">
							Done. We won&apos;t send you marketing emails or texts. We may
							still reply about an inquiry or purchase you start with us. To
							stop texts at any time, reply STOP.
						</p>
					</output>
				) : (
					<form onSubmit={submit} noValidate className="mt-8 grid gap-5">
						<p className="text-text-2">
							Enter the email address and/or phone number you gave us.
							We&apos;ll stop all marketing emails and texts to them.
						</p>
						<div className="grid gap-1.5">
							<label htmlFor="un-email" className="text-[15px] font-medium">
								Email
							</label>
							<input
								id="un-email"
								type="email"
								autoComplete="email"
								className={inputCls}
								value={email}
								onChange={(e) => setEmail(e.target.value)}
							/>
						</div>
						<div className="grid gap-1.5">
							<label htmlFor="un-phone" className="text-[15px] font-medium">
								Mobile number
							</label>
							<input
								id="un-phone"
								type="tel"
								autoComplete="tel"
								className={inputCls}
								value={phone}
								onChange={(e) => setPhone(e.target.value)}
							/>
						</div>
						<input
							type="text"
							name="website"
							tabIndex={-1}
							autoComplete="off"
							aria-hidden
							className="hidden"
							value={website}
							onChange={(e) => setWebsite(e.target.value)}
						/>
						{error && (
							<p className="text-sm text-destructive" role="alert">
								{error}
							</p>
						)}
						<Button type="submit" disabled={busy} className="w-full sm:w-auto">
							{busy ? "Unsubscribing…" : "Unsubscribe"}
						</Button>
						<p className="text-sm text-muted-foreground">
							You can also reply STOP to any text, or email{" "}
							<a href={`mailto:${dealer.email}`} className="underline">
								{dealer.email}
							</a>
							. See our <Link to="/privacy-policy">Privacy Policy</Link>.
						</p>
					</form>
				)}
			</div>
		</section>
	);
}
