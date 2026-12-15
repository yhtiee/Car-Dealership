import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
	CheckCircle2,
	Loader2,
	Mail,
	MessageSquare,
	Phone,
	ShieldAlert,
	Trash2,
	Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { Skeleton } from "#/components/ui/skeleton";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { hasPermission } from "#/lib/admin/permissions";
import { useAdminInventory } from "#/lib/admin/store";
import { money } from "#/lib/format";
import { spamReasonLabel } from "#/lib/spam";
import {
	addLeadActivityFn,
	assignLeadFn,
	getLeadPhotoUrlsFn,
} from "#/server/admin-leads.functions";
import {
	type AssignableStaffOption,
	adminListAssignableStaffFn,
} from "#/server/admin-team.functions";
import type { AdminLead, LeadDetailSection } from "#/types/lead";
import { ActivityTimeline, LogActivity } from "./activity";
import { AppointmentSection } from "./appointment";
import { useCrm } from "./crm-context";
import { EmailComposerDialog } from "./email-composer-dialog";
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
	const { leads, spamLeads, openLeadId, openLead } = useCrm();
	const lead =
		leads?.find((l) => l.id === openLeadId) ??
		spamLeads?.find((l) => l.id === openLeadId) ??
		null;
	return (
		<Sheet open={lead !== null} onOpenChange={(o) => !o && openLead(null)}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
				{lead && <LeadDetail key={lead.id} lead={lead} />}
			</SheetContent>
		</Sheet>
	);
}

function LeadDetail({ lead }: { lead: AdminLead }) {
	const {
		leads,
		activities,
		loadActivities,
		apply,
		openCustomer,
		markAsSpam,
		releaseFromSpam,
		deleteSpamLead,
	} = useCrm();
	const { vehicles } = useAdminInventory();
	const { profile } = useAdminAuth();
	const [staff, setStaff] = useState<AssignableStaffOption[]>([]);
	const [assignBusy, setAssignBusy] = useState(false);
	const [emailOpen, setEmailOpen] = useState(false);
	const [spamBusy, setSpamBusy] = useState(false);
	const [confirmAction, setConfirmAction] = useState<
		null | "mark_spam" | "delete_spam"
	>(null);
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

	useEffect(() => {
		let live = true;
		adminListAssignableStaffFn()
			.then((rows) => {
				if (live) setStaff(rows);
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, []);

	const canAssignAnyone = hasPermission(profile, "leads.assign");
	const handleAssign = async (val: string) => {
		const nextId = val === "unassigned" ? null : val;
		setAssignBusy(true);
		try {
			const res = await assignLeadFn({
				data: { leadId: lead.id, assignedToUserId: nextId },
			});
			apply({
				lead: {
					...lead,
					assignedToUserId: nextId,
					assignedToName: res.assignedToName,
				},
				activities: [],
			});
			await loadActivities([lead.id]);
			toast.success(
				res.assignedToName
					? `Assigned to ${res.assignedToName}`
					: "Lead unassigned",
			);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not assign lead");
		} finally {
			setAssignBusy(false);
		}
	};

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
				{!lead.isSpam && (
					<LeadSignals lead={lead} returning={siblings > 1} className="pt-1" />
				)}
			</SheetHeader>

			{lead.isSpam && (
				<div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
					<div className="flex items-start gap-2">
						<ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
						<div className="space-y-1">
							<p className="font-semibold text-foreground">
								Held in Spam (score {lead.spamScore})
							</p>
							<p className="text-xs text-muted-foreground">
								Email alerts, auto-replies, and CRM exports were skipped for
								this submission.
							</p>
						</div>
					</div>
					{lead.spamReasons.length > 0 && (
						<div className="flex flex-wrap gap-1.5">
							{lead.spamReasons.map((r) => (
								<Badge key={r} variant="secondary" className="text-xs">
									{spamReasonLabel(r)}
								</Badge>
							))}
						</div>
					)}
					<div className="flex flex-wrap gap-2 pt-1">
						<Button
							size="admin-sm"
							disabled={spamBusy}
							onClick={async () => {
								setSpamBusy(true);
								try {
									await releaseFromSpam(lead.id, true);
									toast.success("Lead restored to Active Leads");
								} catch (err) {
									toast.error(
										err instanceof Error ? err.message : "Could not restore",
									);
								} finally {
									setSpamBusy(false);
								}
							}}
						>
							{spamBusy ? (
								<Loader2 className="size-3.5 animate-spin" />
							) : (
								<CheckCircle2 className="size-3.5" />
							)}
							Not spam (restore)
						</Button>
						<Button
							size="admin-sm"
							variant="outline"
							disabled={spamBusy}
							onClick={() => setConfirmAction("delete_spam")}
							className="text-destructive hover:text-destructive"
						>
							<Trash2 className="size-3.5" />
							Delete permanently
						</Button>
					</div>
				</div>
			)}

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
					<Button
						type="button"
						size="admin-sm"
						variant="outline"
						onClick={() => setEmailOpen(true)}
					>
						<Mail className="size-3.5" />
						<span className="max-w-48 truncate">Email {lead.email}</span>
					</Button>
					<TemplateMenu lead={lead} />
					<EmailComposerDialog
						lead={lead}
						open={emailOpen}
						onOpenChange={setEmailOpen}
					/>
				</div>
				<p className="text-xs text-muted-foreground">
					Prefers {lead.contactPreference} ·{" "}
					{lead.smsConsent ? "OK to text" : "No texting consent"} · Marketing:{" "}
					{lead.marketingOptedOutAt
						? "unsubscribed"
						: [
								lead.marketingEmailConsent ? "email" : "",
								lead.marketingSmsConsent ? "text" : "",
							]
								.filter(Boolean)
								.join(" + ") || "no consent"}{" "}
					· Sent from a {lead.deviceType}
				</p>
			</div>

			{!lead.isSpam && (
				<>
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

					{staff.length > 1 && (
						<div className="space-y-1.5">
							<p className="text-sm font-medium">Assigned to</p>
							<Select
								disabled={assignBusy}
								value={lead.assignedToUserId ?? "unassigned"}
								onValueChange={(v) => void handleAssign(v)}
							>
								<SelectTrigger className="h-9">
									<SelectValue placeholder="Unassigned" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="unassigned">Unassigned</SelectItem>
									{staff
										.filter((s) => canAssignAnyone || s.id === profile?.id)
										.map((s) => (
											<SelectItem key={s.id} value={s.id}>
												{s.name}
											</SelectItem>
										))}
								</SelectContent>
							</Select>
						</div>
					)}
				</>
			)}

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

			{!lead.isSpam && siblings > 1 && (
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
				{!lead.isSpam && (
					<div className="pt-3">
						<Button
							type="button"
							size="admin-sm"
							variant="outline"
							disabled={spamBusy}
							onClick={() => setConfirmAction("mark_spam")}
							className="text-muted-foreground hover:text-destructive"
						>
							<ShieldAlert className="size-3.5" />
							Mark as spam
						</Button>
					</div>
				)}
			</div>

			<AlertDialog
				open={confirmAction !== null}
				onOpenChange={(o) => !o && setConfirmAction(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{confirmAction === "delete_spam"
								? "Delete spam submission?"
								: "Move this lead to Spam?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{confirmAction === "delete_spam"
								? `This permanently deletes ${lead.name} (${lead.reference}) and any uploaded photos.`
								: "It will be removed from Active Leads, Customers, and CRM reports. You can restore it from the Spam tab at any time."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className={
								confirmAction === "delete_spam"
									? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
									: undefined
							}
							onClick={async () => {
								setSpamBusy(true);
								try {
									if (confirmAction === "delete_spam") {
										await deleteSpamLead(lead.id);
										toast.success("Spam submission deleted");
									} else {
										await markAsSpam(lead.id);
										toast.success("Moved to Spam");
									}
								} catch (err) {
									toast.error(
										err instanceof Error ? err.message : "Action failed",
									);
								} finally {
									setSpamBusy(false);
									setConfirmAction(null);
								}
							}}
						>
							{confirmAction === "delete_spam"
								? "Delete permanently"
								: "Move to Spam"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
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
