import { Mail, MessageSquare, Phone } from "lucide-react";
import { useEffect, useMemo } from "react";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { buildCustomers } from "#/lib/crm/customers";
import type { LeadActivity } from "#/types/lead";
import { ActivityTimeline } from "./activity";
import { useCrm } from "./crm-context";
import {
	LeadSignals,
	phoneDigits,
	StatusPill,
	typeLabel,
	when,
} from "./shared";

/** One person across all their enquiries. */
export function CustomerSheet() {
	const { leads, openCustomerKey, openCustomer } = useCrm();
	const customer = useMemo(
		() =>
			openCustomerKey && leads
				? (buildCustomers(
						leads.filter((l) => l.customerKey === openCustomerKey),
					)[0] ?? null)
				: null,
		[leads, openCustomerKey],
	);
	return (
		<Sheet
			open={customer !== null}
			onOpenChange={(o) => !o && openCustomer(null)}
		>
			<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
				{customer && (
					<CustomerDetail key={customer.key} customerKey={customer.key} />
				)}
			</SheetContent>
		</Sheet>
	);
}

function CustomerDetail({ customerKey }: { customerKey: string }) {
	const { leads, activities, loadActivities, openLead } = useCrm();
	const customer = useMemo(
		() =>
			buildCustomers(
				(leads ?? []).filter((l) => l.customerKey === customerKey),
			)[0],
		[leads, customerKey],
	);
	const ids = customer?.leads.map((l) => l.id) ?? [];
	const idsKey = ids.join(",");

	// biome-ignore lint/correctness/useExhaustiveDependencies: reload when the set of leads changes
	useEffect(() => {
		if (ids.length) void loadActivities(ids).catch(() => {});
	}, [idsKey, loadActivities]);

	if (!customer) return null;
	const loaded = ids.every((id) => activities[id]);
	const timeline: LeadActivity[] | undefined = loaded
		? ids
				.flatMap((id) => activities[id] ?? [])
				.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
		: undefined;
	const refOf = (leadId: string) => {
		const l = customer.leads.find((x) => x.id === leadId);
		return l ? `${typeLabel(l.type)} ${l.reference}` : "";
	};
	const digits = phoneDigits(customer.phone);
	const emails = [...new Set(customer.leads.map((l) => l.email.toLowerCase()))];
	const phones = [...new Set(customer.leads.map((l) => l.phone))];

	return (
		<div className="space-y-5 px-4 pb-8">
			<SheetHeader className="px-0">
				<SheetTitle>{customer.name}</SheetTitle>
				<SheetDescription>
					Customer since {when(customer.firstSeenAt)} · {customer.leads.length}{" "}
					{customer.leads.length === 1 ? "enquiry" : "enquiries"}
					{customer.openCount > 0 && ` · ${customer.openCount} open`}
				</SheetDescription>
			</SheetHeader>

			<div className="flex flex-wrap gap-2">
				<Button asChild size="admin-sm" variant="outline">
					<a href={`tel:${digits}`}>
						<Phone className="size-3.5" /> {customer.phone}
					</a>
				</Button>
				<Button asChild size="admin-sm" variant="outline">
					<a href={`sms:${digits}`}>
						<MessageSquare className="size-3.5" /> Text
					</a>
				</Button>
				<Button asChild size="admin-sm" variant="outline">
					<a href={`mailto:${customer.email}`}>
						<Mail className="size-3.5" />
						<span className="max-w-48 truncate">{customer.email}</span>
					</a>
				</Button>
			</div>
			{(emails.length > 1 || phones.length > 1) && (
				<p className="text-xs text-muted-foreground">
					Also used: {[...emails.slice(1), ...phones.slice(1)].join(" · ")}
				</p>
			)}

			{customer.vehicles.length > 0 && (
				<div className="space-y-1">
					<h3 className="text-sm font-semibold">Cars they asked about</h3>
					<ul className="text-sm">
						{customer.vehicles.map((v) => (
							<li key={v.stock}>
								{v.title}{" "}
								<span className="text-muted-foreground">· {v.stock}</span>
							</li>
						))}
					</ul>
				</div>
			)}

			<div className="space-y-2">
				<h3 className="text-sm font-semibold">Enquiries</h3>
				{customer.leads.map((l) => (
					<button
						key={l.id}
						type="button"
						onClick={() => openLead(l.id)}
						className="block w-full rounded-md border p-3 text-left hover:bg-muted/50"
					>
						<span className="flex items-start justify-between gap-2">
							<span className="text-sm font-medium">{typeLabel(l.type)}</span>
							<StatusPill status={l.status} />
						</span>
						<span className="block text-xs text-muted-foreground">
							{when(l.createdAt)} · {l.reference}
							{l.vehicle && ` · ${l.vehicle.title}`}
						</span>
						<LeadSignals lead={l} className="mt-1.5" />
					</button>
				))}
			</div>

			<section className="space-y-3">
				<h3 className="text-sm font-semibold">All activity</h3>
				<ActivityTimeline items={timeline} leadLabel={refOf} />
			</section>
		</div>
	);
}
