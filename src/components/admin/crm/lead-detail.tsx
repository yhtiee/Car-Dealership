import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Mail, MessageSquare, Phone, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { Skeleton } from "#/components/ui/skeleton";
import { useAdminInventory } from "#/lib/admin/store";
import { money } from "#/lib/format";
import {
	addLeadActivityFn,
	getLeadPhotoUrlsFn,
} from "#/server/admin-leads.functions";
import type { AdminLead, LeadDetailSection } from "#/types/lead";
import { ActivityTimeline, LogActivity } from "./activity";
import { AppointmentSection } from "./appointment";
import { useCrm } from "./crm-context";
import { FollowUpPicker } from "./follow-up-picker";
import {
	customerCounts,
	LeadSignals,
	phoneDigits,
	typeLabel,
	when,
} from "./shared";
import { StatusControl } from "./status-control";
import { TemplateMenu } from "./template-menu";

/** The lead panel. Lives in the CRM layout, so every tab can open a lead. */
export function LeadSheet() {
	const { leads, openLeadId, openLead } = useCrm();
	const lead = leads?.find((l) => l.id === openLeadId) ?? null;
	return (
		<Sheet open={lead !== null} onOpenChange={(o) => !o && openLead(null)}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
				{lead && <LeadDetail key={lead.id} lead={lead} />}
			</SheetContent>
		</Sheet>
	);
}

function LeadDetail({ lead }: { lead: AdminLead }) {
	const { leads, activities, loadActivities, apply, openCustomer } = useCrm();
	const { vehicles } = useAdminInventory();
	const digits = phoneDigits(lead.phone);
	const utm = Object.entries(lead.utm);
	const siblings = useMemo(
		() => (leads ? (customerCounts(leads).get(lead.customerKey) ?? 1) : 1),
		[leads, lead.customerKey],
	);
	const soldVehicle =
		lead.soldVehicleId !== null
			? vehicles.find((v) => v.id === lead.soldVehicleId)
			: null;

	useEffect(() => {
		void loadActivities([lead.id]).catch(() =>
			toast.error("Could not load the timeline"),
		);
	}, [lead.id, loadActivities]);

	/** After a tap on Call / Text / Email, offer to log it with one more tap. */
	const offerLog = (kind: "call" | "text" | "email") => {
		const label = kind === "call" ? "call" : kind === "text" ? "text" : "email";
		toast(`Log this ${label} with ${lead.name}?`, {
			duration: 12_000,
			action: {
				label: kind === "call" ? "Reached them" : "Log it",
				onClick: () => {
					void addLeadActivityFn({
						data: {
							leadId: lead.id,
							kind,
							outcome: kind === "call" ? "reached" : "sent",
						},
					})
						.then((r) => {
							apply(r);
							toast.success("Logged");
						})
						.catch(() => toast.error("Could not log it"));
				},
			},
		});
	};

	return (
		<div className="space-y-5 px-4 pb-8">
			<SheetHeader className="px-0">
				<SheetTitle>{lead.name}</SheetTitle>
				<SheetDescription>
					{typeLabel(lead.type)} · {lead.reference} · {when(lead.createdAt)}
				</SheetDescription>
				<LeadSignals lead={lead} returning={siblings > 1} className="pt-1" />
			</SheetHeader>

			<div className="space-y-2">
				<div className="flex flex-wrap gap-2">
					<Button asChild size="admin-sm" variant="outline">
						<a href={`tel:${digits}`} onClick={() => offerLog("call")}>
							<Phone className="size-3.5" />
							{lead.phone}
						</a>
					</Button>
					<Button asChild size="admin-sm" variant="outline">
						<a href={`sms:${digits}`} onClick={() => offerLog("text")}>
							<MessageSquare className="size-3.5" />
							Text
						</a>
					</Button>
					<Button asChild size="admin-sm" variant="outline">
						<a href={`mailto:${lead.email}`} onClick={() => offerLog("email")}>
							<Mail className="size-3.5" />
							<span className="max-w-48 truncate">{lead.email}</span>
						</a>
					</Button>
					<TemplateMenu lead={lead} />
				</div>
				<p className="text-xs text-muted-foreground">
					Prefers {lead.contactPreference} ·{" "}
					{lead.smsConsent ? "OK to text" : "No texting consent"} · Sent from a{" "}
					{lead.deviceType}
				</p>
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<div className="space-y-1.5">
					<p className="text-sm font-medium">Status</p>
					<StatusControl lead={lead} />
					{lead.status === "lost" && lead.lostReason && (
						<p className="text-xs text-muted-foreground">
							Reason: {lead.lostReason}
						</p>
					)}
					{lead.status === "sold" && (
						<p className="text-xs text-muted-foreground">
							{soldVehicle
								? `Bought: ${soldVehicle.fullTitle} (${soldVehicle.stock})`
								: lead.soldVehicleId
									? `Bought vehicle #${lead.soldVehicleId}`
									: "Car not recorded"}
						</p>
					)}
				</div>
				<div className="space-y-1.5">
					<p className="text-sm font-medium">Next follow-up</p>
					<FollowUpPicker
						key={`${lead.id}-${lead.nextFollowUpAt}`}
						lead={lead}
					/>
				</div>
			</div>

			<AppointmentSection lead={lead} />

			{lead.vehicle && (
				<div className="rounded-md border p-3 text-sm">
					<div className="font-medium">{lead.vehicle.title}</div>
					<div className="text-muted-foreground">
						Stock {lead.vehicle.stock} · VIN {lead.vehicle.vin || "—"} ·{" "}
						{money(lead.vehicle.price)} at enquiry
					</div>
					{lead.vehicleId && (
						<Link
							to="/admin/inventory/$id"
							params={{ id: String(lead.vehicleId) }}
							className="mt-1 inline-block text-brand underline-offset-4 hover:underline"
						>
							Open vehicle in admin
						</Link>
					)}
				</div>
			)}

			{siblings > 1 && (
				<button
					type="button"
					onClick={() => openCustomer(lead.customerKey)}
					className="flex w-full items-center gap-2 rounded-md border border-violet-500/30 bg-violet-500/5 p-3 text-left text-sm hover:bg-violet-500/10"
				>
					<Users className="size-4 text-violet-600 dark:text-violet-300" />
					<span className="flex-1">
						<span className="font-medium">Returning customer</span>
						<span className="block text-xs text-muted-foreground">
							{siblings} enquiries from this person. See them all together.
						</span>
					</span>
				</button>
			)}

			{lead.photos.length > 0 && (
				<LeadPhotos leadId={lead.id} count={lead.photos.length} />
			)}

			{lead.message && (
				<div className="space-y-1">
					<h3 className="text-sm font-semibold">Message</h3>
					<p className="text-sm whitespace-pre-wrap">{lead.message}</p>
				</div>
			)}

			{lead.details.map((section) => (
				<DetailSection key={section.title} section={section} />
			))}

			<section className="space-y-3">
				<h3 className="text-sm font-semibold">Activity</h3>
				<LogActivity leadId={lead.id} />
				<ActivityTimeline items={activities[lead.id]} />
			</section>

			<div className="space-y-1 border-t pt-4 text-xs text-muted-foreground">
				<h3 className="text-sm font-semibold text-foreground">Source</h3>
				<p className="break-all">Page: {lead.sourceUrl || "—"}</p>
				<p className="break-all">First page: {lead.landingUrl || "—"}</p>
				<p className="break-all">Referrer: {lead.referrer || "Direct"}</p>
				{utm.length > 0 && (
					<p>Campaign: {utm.map(([k, v]) => `${k}=${v}`).join(", ")}</p>
				)}
				<p>
					Email alert:{" "}
					{lead.notified ? (
						<Badge variant="secondary" className="rounded-md text-xs">
							sent
						</Badge>
					) : (
						"not sent"
					)}
					{lead.notifyError && (
						<span className="block text-amber-600 dark:text-amber-400">
							{lead.notifyError}
						</span>
					)}
				</p>
				<p>
					CRM hand-off:{" "}
					{lead.crm === "sent" ? (
						<Badge variant="secondary" className="rounded-md text-xs">
							sent
						</Badge>
					) : lead.crm === "failed" ? (
						<span className="text-amber-600 dark:text-amber-400">
							failed (see error above)
						</span>
					) : (
						"not set up"
					)}
				</p>
			</div>
		</div>
	);
}

/** One labelled block of answers, e.g. the customer's car. */
export function DetailSection({ section }: { section: LeadDetailSection }) {
	return (
		<section className="overflow-hidden rounded-md border">
			<h3 className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
				{section.title}
			</h3>
			<div className="space-y-3 p-3">
				{section.headline && (
					<p className="text-base font-semibold">{section.headline}</p>
				)}
				{section.rows.length > 0 && (
					<dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
						{section.rows.map((r) => (
							<div
								key={r.label}
								className={cn(
									"min-w-0",
									(r.value.length > 22 || r.label === "VIN") && "col-span-2",
								)}
							>
								<dt className="text-xs text-muted-foreground">{r.label}</dt>
								<dd
									className={cn(
										"break-words font-medium",
										r.label === "VIN" && "font-mono tracking-wide",
									)}
								>
									{r.value}
								</dd>
							</div>
						))}
					</dl>
				)}
				{section.tags.length > 0 && (
					<div>
						{section.tagsLabel && (
							<p className="mb-1.5 text-xs text-muted-foreground">
								{section.tagsLabel}
							</p>
						)}
						<div className="flex flex-wrap gap-1.5">
							{section.tags.map((t) => (
								<Badge
									key={t}
									variant="outline"
									className="rounded-md border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
								>
									{t}
								</Badge>
							))}
						</div>
					</div>
				)}
			</div>
		</section>
	);
}

/** Customer photos (private bucket): fetched as short-lived links when the lead is opened. */
function LeadPhotos({ leadId, count }: { leadId: string; count: number }) {
	const [urls, setUrls] = useState<string[] | null>(null);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let cancelled = false;
		getLeadPhotoUrlsFn({ data: { id: leadId } })
			.then((u) => {
				if (!cancelled) setUrls(u);
			})
			.catch(() => {
				if (!cancelled) setFailed(true);
			});
		return () => {
			cancelled = true;
		};
	}, [leadId]);

	return (
		<div className="space-y-2">
			<h3 className="text-sm font-semibold">Photos ({count})</h3>
			{failed ? (
				<p className="text-sm text-muted-foreground">
					Couldn't load the photos. Close and reopen the lead to try again.
				</p>
			) : (
				<div className="grid grid-cols-3 gap-2">
					{(urls ?? Array.from({ length: count }, () => "")).map((u, i) =>
						u ? (
							<a
								key={u}
								href={u}
								target="_blank"
								rel="noreferrer"
								className="block overflow-hidden rounded-md border"
							>
								<img
									src={u}
									alt={`Customer's car, ${i + 1} of ${count}`}
									className="aspect-[4/3] w-full object-cover"
									loading="lazy"
								/>
							</a>
						) : (
							<Skeleton
								// biome-ignore lint/suspicious/noArrayIndexKey: placeholders only
								key={i}
								className="aspect-[4/3] w-full"
							/>
						),
					)}
				</div>
			)}
			{urls && (
				<p className="text-xs text-muted-foreground">
					Tap a photo to open it full size.
				</p>
			)}
		</div>
	);
}
