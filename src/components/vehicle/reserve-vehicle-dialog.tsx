import { Loader2, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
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
import { money } from "#/lib/format";
import {
	createReservationCheckoutFn,
	getVehicleReservationOfferFn,
} from "#/server/reservations.functions";
import type { Vehicle } from "#/types/vehicle";

/**
 * Self-contained "Reserve This Vehicle" CTA + checkout modal (PRD FX-07).
 * Stays hidden unless reservations are enabled, Stripe is configured, and the vehicle is available.
 */
export function ReserveVehicleAction({ vehicle }: { vehicle: Vehicle }) {
	const [offer, setOffer] = useState<{
		amountCents: number;
		holdDurationHours: number;
		refundable: boolean;
		policySummary: string;
		termsMarkdown: string;
	} | null>(null);
	/** True while we ask the server whether this car can be reserved online. */
	const [checking, setChecking] = useState(vehicle.status === "available");
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [phone, setPhone] = useState("");
	const [smsConsent, setSmsConsent] = useState(false);
	const [termsAccepted, setTermsAccepted] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	useEffect(() => {
		setOffer(null);
		if (vehicle.status !== "available") {
			setChecking(false);
			return;
		}
		setChecking(true);
		let live = true;
		getVehicleReservationOfferFn({ data: { vehicleId: vehicle.id } })
			.then((res) => {
				if (live && res.eligible) {
					setOffer({
						amountCents: res.amountCents,
						holdDurationHours: res.holdDurationHours,
						refundable: res.refundable,
						policySummary: res.policySummary,
						termsMarkdown: res.termsMarkdown,
					});
				}
			})
			.catch(() => {})
			.finally(() => {
				if (live) setChecking(false);
			});
		return () => {
			live = false;
		};
	}, [vehicle.id, vehicle.status]);

	if (checking) {
		return (
			<Button
				type="button"
				variant="outline"
				disabled
				aria-busy="true"
				className="w-full justify-center gap-2 border-dashed font-medium text-muted-foreground disabled:opacity-100"
			>
				<Loader2 className="size-4 animate-spin" />
				Checking if this car can be reserved online…
			</Button>
		);
	}

	if (!offer) return null;

	const depositLabel = money(offer.amountCents / 100);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!termsAccepted) {
			toast.error("Please accept the deposit terms to continue.");
			return;
		}
		setSubmitting(true);
		try {
			const res = await createReservationCheckoutFn({
				data: {
					vehicleId: vehicle.id,
					name,
					email,
					phone,
					smsConsent,
					termsAccepted: true,
				},
			});
			window.location.href = res.checkoutUrl;
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not start checkout.",
			);
			setSubmitting(false);
		}
	};

	return (
		<>
			<Button
				type="button"
				variant="outline"
				className="w-full justify-center gap-2 border-brand/50 font-semibold"
				onClick={() => setOpen(true)}
			>
				<Lock className="size-4 text-brand" />
				Reserve online ({depositLabel} {offer.refundable ? "refundable " : ""}
				deposit)
			</Button>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="max-w-lg">
					<form onSubmit={handleSubmit} className="space-y-4">
						<DialogHeader>
							<DialogTitle>Reserve {vehicle.title}</DialogTitle>
							<DialogDescription>
								Hold this vehicle exclusively for {offer.holdDurationHours}{" "}
								hours with a {depositLabel}{" "}
								{offer.refundable ? "fully refundable " : ""}deposit via Stripe.
							</DialogDescription>
						</DialogHeader>

						<div className="rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
							<p className="font-medium text-foreground">
								{offer.policySummary}
							</p>
							<p className="mt-1.5">{offer.termsMarkdown}</p>
						</div>

						<div className="grid gap-3">
							<div className="space-y-1.5">
								<Label htmlFor="res-name">Full name *</Label>
								<Input
									id="res-name"
									required
									value={name}
									onChange={(e) => setName(e.target.value)}
								/>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="res-email">Email *</Label>
									<Input
										id="res-email"
										type="email"
										required
										value={email}
										onChange={(e) => setEmail(e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="res-phone">Phone *</Label>
									<Input
										id="res-phone"
										type="tel"
										required
										value={phone}
										onChange={(e) => setPhone(e.target.value)}
									/>
								</div>
							</div>
						</div>

						<div className="space-y-2.5">
							<div className="flex items-start gap-2.5">
								<Checkbox
									id="res-terms"
									checked={termsAccepted}
									onCheckedChange={(c) => setTermsAccepted(Boolean(c))}
								/>
								<Label
									htmlFor="res-terms"
									className="text-xs font-normal leading-snug"
								>
									I agree to the deposit and {offer.holdDurationHours}-hour hold
									terms above.
								</Label>
							</div>
							<div className="flex items-start gap-2.5">
								<Checkbox
									id="res-sms"
									checked={smsConsent}
									onCheckedChange={(c) => setSmsConsent(Boolean(c))}
								/>
								<Label
									htmlFor="res-sms"
									className="text-xs font-normal leading-snug text-muted-foreground"
								>
									Text me reservation updates (optional; msg & data rates may
									apply, reply STOP to opt out).
								</Label>
							</div>
						</div>

						<DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center">
							<span className="mr-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
								<ShieldCheck className="size-3.5" /> Secured by Stripe
							</span>
							<Button
								type="button"
								variant="outline"
								onClick={() => setOpen(false)}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={submitting}>
								{submitting && (
									<Loader2 className="mr-1.5 size-4 animate-spin" />
								)}
								Continue to Stripe ({depositLabel})
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</>
	);
}
