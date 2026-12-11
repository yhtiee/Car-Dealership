import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import {
	Building2,
	CheckCircle2,
	Clock,
	ExternalLink,
	Loader2,
	Mail,
	MapPin,
	Pencil,
	Phone,
	Plus,
	Power,
	Search,
	Star,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { LocationsTableSkeleton } from "#/components/admin/admin-skeletons";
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
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Separator } from "#/components/ui/separator";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { Switch } from "#/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Textarea } from "#/components/ui/textarea";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import { DAY_NAMES, hoursLabel, WEEK_ORDER } from "#/lib/hours";
import {
	locationCityLabel,
	locationFullAddress,
	locationSlug,
} from "#/lib/locations";
import type { AdminDealerLocation } from "#/server/locations";
import {
	adminListLocationsFn,
	adminSaveLocationFn,
	adminSetLocationActiveFn,
} from "#/server/locations.functions";

export const Route = createFileRoute("/admin/locations")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Locations — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminLocationsPage,
});

interface LocationFormState {
	id?: string;
	name: string;
	legalName: string;
	slug: string;
	code: string;
	isPrimary: boolean;
	isPublic: boolean;
	phone: string;
	tel: string;
	sms: string;
	email: string;
	street: string;
	suite: string;
	city: string;
	region: string;
	postalCode: string;
	country: string;
	lat: string;
	lng: string;
	mapsPlaceId: string;
	timeZone: string;
	hours: ([number, number] | null)[];
	dealerLicence: string;
	docFeeMax: string;
	leadNotifyEmailsText: string;
	seoTitle: string;
	seoDescription: string;
	aboutCopy: string;
	sortOrder: string;
}

const DEFAULT_HOURS: ([number, number] | null)[] = [
	null,
	[10, 16],
	[10, 16],
	[10, 16],
	[10, 16],
	[10, 16],
	[10, 16],
];

function emptyForm(): LocationFormState {
	return {
		name: "",
		legalName: "Auto Royal LLC",
		slug: "",
		code: "",
		isPrimary: false,
		isPublic: true,
		phone: "",
		tel: "",
		sms: "",
		email: "contact@autoroyalautosales.com",
		street: "",
		suite: "",
		city: "",
		region: "WA",
		postalCode: "",
		country: "US",
		lat: "",
		lng: "",
		mapsPlaceId: "",
		timeZone: "America/Los_Angeles",
		hours: DEFAULT_HOURS.map((h) => (h ? [h[0], h[1]] : null)),
		dealerLicence: "",
		docFeeMax: "",
		leadNotifyEmailsText: "",
		seoTitle: "",
		seoDescription: "",
		aboutCopy: "",
		sortOrder: "0",
	};
}

function toFormState(loc: AdminDealerLocation): LocationFormState {
	return {
		id: loc.id,
		name: loc.name,
		legalName: loc.legalName,
		slug: loc.slug,
		code: loc.code,
		isPrimary: loc.isPrimary,
		isPublic: loc.isPublic,
		phone: loc.phone,
		tel: loc.tel,
		sms: loc.sms,
		email: loc.email,
		street: loc.street,
		suite: loc.suite,
		city: loc.city,
		region: loc.region,
		postalCode: loc.postalCode,
		country: loc.country,
		lat: loc.lat != null ? String(loc.lat) : "",
		lng: loc.lng != null ? String(loc.lng) : "",
		mapsPlaceId: loc.mapsPlaceId,
		timeZone: loc.timeZone,
		hours: loc.hours.map((h) => (h ? [h[0], h[1]] : null)),
		dealerLicence: loc.dealerLicence,
		docFeeMax: loc.docFeeMax,
		leadNotifyEmailsText: loc.leadNotifyEmails.join(", "),
		seoTitle: loc.seoTitle,
		seoDescription: loc.seoDescription,
		aboutCopy: loc.aboutCopy,
		sortOrder: String(loc.sortOrder),
	};
}

function LocationStatusBadge({ loc }: { loc: AdminDealerLocation }) {
	if (!loc.isActive) return <Badge variant="secondary">Inactive</Badge>;
	if (loc.isPublic) {
		return (
			<Badge
				variant="secondary"
				className="gap-1 text-emerald-700 dark:text-emerald-400"
			>
				<CheckCircle2 className="size-3" /> Public
			</Badge>
		);
	}
	return <Badge variant="outline">Staging</Badge>;
}

function AdminLocationsPage() {
	const [locations, setLocations] = useState<AdminDealerLocation[] | null>(() =>
		getCachedAdminData<AdminDealerLocation[]>("admin:locations"),
	);
	const [query, setQuery] = useState("");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [editing, setEditing] = useState<LocationFormState | null>(null);
	const [saving, setSaving] = useState(false);
	const [deactivating, setDeactivating] = useState<AdminDealerLocation | null>(
		null,
	);
	const [transferTarget, setTransferTarget] = useState<string>("");
	const [toggling, setToggling] = useState(false);

	const load = useCallback(async (force = false) => {
		try {
			const data = await fetchCachedAdminData(
				"admin:locations",
				() => adminListLocationsFn(),
				{ force },
			);
			setLocations(data);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not load locations",
			);
		}
	}, []);

	useEffect(() => {
		void load(false);
	}, [load]);

	const filtered = useMemo(() => {
		if (!locations) return [];
		const q = query.trim().toLowerCase();
		if (!q) return locations;
		return locations.filter((l) =>
			[l.name, l.code, l.city, l.region, l.street, l.phone]
				.join(" ")
				.toLowerCase()
				.includes(q),
		);
	}, [locations, query]);

	const selected = useMemo(
		() => locations?.find((l) => l.id === selectedId) ?? null,
		[locations, selectedId],
	);

	const publicCount =
		locations?.filter((l) => l.isActive && l.isPublic).length ?? 0;

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!editing) return;
		const emails = editing.leadNotifyEmailsText
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		const latNum = editing.lat.trim() ? Number(editing.lat.trim()) : null;
		const lngNum = editing.lng.trim() ? Number(editing.lng.trim()) : null;
		if (latNum !== null && Number.isNaN(latNum)) {
			toast.error("Latitude must be a number");
			return;
		}
		if (lngNum !== null && Number.isNaN(lngNum)) {
			toast.error("Longitude must be a number");
			return;
		}

		setSaving(true);
		try {
			await adminSaveLocationFn({
				data: {
					id: editing.id,
					name: editing.name,
					legalName: editing.legalName,
					slug: editing.slug || locationSlug(editing.name),
					code: editing.code,
					isPrimary: editing.isPrimary,
					isActive: true,
					isPublic: editing.isPublic,
					phone: editing.phone,
					tel: editing.tel,
					sms: editing.sms,
					email: editing.email,
					street: editing.street,
					suite: editing.suite,
					city: editing.city,
					region: editing.region,
					postalCode: editing.postalCode,
					country: editing.country || "US",
					lat: latNum,
					lng: lngNum,
					mapsPlaceId: editing.mapsPlaceId,
					timeZone: editing.timeZone || "America/Los_Angeles",
					hours: editing.hours,
					dealerLicence: editing.dealerLicence,
					docFeeMax: editing.docFeeMax,
					leadNotifyEmails: emails,
					seoTitle: editing.seoTitle,
					seoDescription: editing.seoDescription,
					aboutCopy: editing.aboutCopy,
					sortOrder: Number.parseInt(editing.sortOrder, 10) || 0,
				},
			});
			toast.success(editing.id ? "Location updated" : "Location added");
			setEditing(null);
			invalidateAdminCache("admin:locations");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save location",
			);
		} finally {
			setSaving(false);
		}
	};

	const handleToggleActive = async (
		loc: AdminDealerLocation,
		isActive: boolean,
		transferToLocationId?: string,
	) => {
		setToggling(true);
		try {
			const res = await adminSetLocationActiveFn({
				data: { id: loc.id, isActive, transferToLocationId },
			});
			toast.success(
				isActive
					? `${loc.name} reactivated`
					: `${loc.name} deactivated${res.transferred ? ` (${res.transferred} vehicle(s) moved)` : ""}`,
			);
			setDeactivating(null);
			setTransferTarget("");
			invalidateAdminCache("admin:locations");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not update location",
			);
		} finally {
			setToggling(false);
		}
	};

	const otherActiveLocations = (locations ?? []).filter(
		(l) => l.isActive && l.id !== deactivating?.id,
	);

	return (
		<div className="space-y-4">
			{/* Header & toolbar matching Inventory / CRM */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Locations</h1>
					<p className="mt-0.5 text-sm text-muted-foreground">
						{publicCount > 1
							? `Multi-location mode active (${publicCount} public lots). Click any row for details.`
							: "Location filters stay hidden on the public site until a second lot is public."}
					</p>
				</div>
				<Button size="admin" onClick={() => setEditing(emptyForm())}>
					<Plus className="size-4" />
					Add location
				</Button>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<div className="relative flex-1 sm:max-w-xs">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search lot name, code, city..."
						className="pl-9"
					/>
				</div>
			</div>

			{!locations ? (
				<LocationsTableSkeleton />
			) : (
				<>
					{/* Desktop Table */}
					<div className="hidden overflow-hidden rounded-xl border bg-card md:block">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Location</TableHead>
									<TableHead>Code</TableHead>
									<TableHead>City / Address</TableHead>
									<TableHead>Phone</TableHead>
									<TableHead className="text-right">Inventory</TableHead>
									<TableHead>Status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{filtered.length === 0 ? (
									<TableRow>
										<TableCell
											colSpan={6}
											className="py-10 text-center text-sm text-muted-foreground"
										>
											No locations match your search.
										</TableCell>
									</TableRow>
								) : (
									filtered.map((loc) => (
										<TableRow
											key={loc.id}
											className={cn(
												"cursor-pointer",
												!loc.isActive && "opacity-60",
											)}
											onClick={() => setSelectedId(loc.id)}
										>
											<TableCell>
												<div className="flex items-center gap-2 font-medium">
													<span>{loc.name}</span>
													{loc.isPrimary && (
														<Badge
															variant="default"
															className="gap-1 text-[11px]"
														>
															<Star className="size-2.5" /> Primary
														</Badge>
													)}
												</div>
												<div className="text-xs text-muted-foreground">
													/locations/{loc.slug}
												</div>
											</TableCell>
											<TableCell>
												<Badge variant="outline" className="font-mono text-xs">
													{loc.code}
												</Badge>
											</TableCell>
											<TableCell className="max-w-64 truncate text-sm">
												<div>{locationCityLabel(loc) || "—"}</div>
												<div className="truncate text-xs text-muted-foreground">
													{loc.street || "No street set"}
												</div>
											</TableCell>
											<TableCell className="whitespace-nowrap text-sm text-muted-foreground">
												{loc.phone || "—"}
											</TableCell>
											<TableCell className="text-right tabular-nums">
												<div className="font-medium">
													{loc.activeVehicleCount} active
												</div>
												<div className="text-xs text-muted-foreground">
													{loc.vehicleCount} total
												</div>
											</TableCell>
											<TableCell>
												<LocationStatusBadge loc={loc} />
											</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>

					{/* Mobile compact list */}
					<div className="divide-y overflow-hidden rounded-xl border bg-card md:hidden">
						{filtered.map((loc) => (
							<button
								key={loc.id}
								type="button"
								onClick={() => setSelectedId(loc.id)}
								className={cn(
									"flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40",
									!loc.isActive && "opacity-60",
								)}
							>
								<div className="min-w-0">
									<div className="flex items-center gap-2">
										<span className="truncate font-medium text-sm">
											{loc.name}
										</span>
										<Badge variant="outline" className="font-mono text-[10px]">
											{loc.code}
										</Badge>
									</div>
									<p className="mt-0.5 truncate text-xs text-muted-foreground">
										{locationCityLabel(loc) || "No address"} ·{" "}
										{loc.activeVehicleCount} active
									</p>
								</div>
								<LocationStatusBadge loc={loc} />
							</button>
						))}
					</div>
				</>
			)}

			{/* Slide-over Side Panel (matches CRM LeadSheet) */}
			<Sheet
				open={selected !== null}
				onOpenChange={(open) => !open && setSelectedId(null)}
			>
				<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
					{selected && (
						<div className="space-y-5 px-4 pb-8">
							<SheetHeader className="px-0">
								<div className="flex flex-wrap items-center gap-2">
									<SheetTitle className="flex items-center gap-2">
										<Building2 className="size-4 text-brand" />
										{selected.name}
									</SheetTitle>
									<Badge variant="outline" className="font-mono text-xs">
										{selected.code}
									</Badge>
								</div>
								<SheetDescription>
									{selected.legalName} · {selected.activeVehicleCount} active /{" "}
									{selected.vehicleCount} total vehicles
								</SheetDescription>
								<div className="flex flex-wrap gap-1.5 pt-1">
									{selected.isPrimary && (
										<Badge variant="default" className="gap-1">
											<Star className="size-3" /> Primary
										</Badge>
									)}
									<LocationStatusBadge loc={selected} />
								</div>
							</SheetHeader>

							<div className="flex flex-wrap gap-2">
								<Button
									size="admin-sm"
									onClick={() => setEditing(toFormState(selected))}
								>
									<Pencil className="size-3.5" />
									Edit location
								</Button>
								{selected.isActive && selected.isPublic && (
									<Button asChild size="admin-sm" variant="outline">
										<a
											href={`/locations/${selected.slug}`}
											target="_blank"
											rel="noreferrer"
										>
											Public page
											<ExternalLink className="size-3.5" />
										</a>
									</Button>
								)}
								{!selected.isPrimary &&
									(selected.isActive ? (
										<Button
											size="admin-sm"
											variant="outline"
											className="text-destructive hover:text-destructive"
											onClick={() => {
												setDeactivating(selected);
												setTransferTarget(otherActiveLocations[0]?.id ?? "");
											}}
										>
											<Power className="size-3.5" />
											Deactivate
										</Button>
									) : (
										<Button
											size="admin-sm"
											variant="outline"
											disabled={toggling}
											onClick={() => void handleToggleActive(selected, true)}
										>
											Reactivate
										</Button>
									))}
							</div>

							<Separator />

							<div className="space-y-3 text-sm">
								<h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									Contact & Address
								</h3>
								<div className="flex items-start gap-2.5">
									<MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
									<span>
										{locationFullAddress(selected) || "No address set"}
									</span>
								</div>
								{selected.phone && (
									<div className="flex items-center gap-2.5">
										<Phone className="size-4 shrink-0 text-muted-foreground" />
										<span>{selected.phone}</span>
									</div>
								)}
								{selected.email && (
									<div className="flex items-center gap-2.5">
										<Mail className="size-4 shrink-0 text-muted-foreground" />
										<span>{selected.email}</span>
									</div>
								)}
								{selected.dealerLicence && (
									<p className="text-xs text-muted-foreground">
										Dealer License #{selected.dealerLicence}
										{selected.mapsPlaceId
											? ` · Place ID: ${selected.mapsPlaceId}`
											: ""}
									</p>
								)}
							</div>

							<Separator />

							<div className="space-y-2.5 text-sm">
								<h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									<Clock className="size-3.5" />
									Opening hours ({selected.timeZone})
								</h3>
								<dl className="grid gap-1.5 rounded-lg border bg-muted/30 p-3 text-xs">
									{WEEK_ORDER.map((dayIdx) => (
										<div key={dayIdx} className="flex justify-between gap-4">
											<dt className="text-muted-foreground">
												{DAY_NAMES[dayIdx]}
											</dt>
											<dd className="font-medium tabular-nums">
												{hoursLabel(dayIdx, selected.hours)}
											</dd>
										</div>
									))}
								</dl>
							</div>

							<Separator />

							<div className="space-y-1.5 text-xs">
								<h3 className="font-semibold uppercase tracking-wider text-muted-foreground">
									Lead alert emails
								</h3>
								<p className="text-muted-foreground">
									{selected.leadNotifyEmails.length > 0
										? selected.leadNotifyEmails.join(", ")
										: "Inherits global lead alert emails / owner email."}
								</p>
							</div>

							{selected.aboutCopy && (
								<>
									<Separator />
									<div className="space-y-1.5 text-xs">
										<h3 className="font-semibold uppercase tracking-wider text-muted-foreground">
											Location page copy
										</h3>
										<p className="leading-relaxed text-muted-foreground">
											{selected.aboutCopy}
										</p>
									</div>
								</>
							)}
						</div>
					)}
				</SheetContent>
			</Sheet>

			{/* Add / Edit Location Dialog */}
			<Dialog
				open={Boolean(editing)}
				onOpenChange={(open) => !open && setEditing(null)}
			>
				<DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
					{editing && (
						<form onSubmit={handleSave} className="space-y-5">
							<DialogHeader>
								<DialogTitle>
									{editing.id ? "Edit location" : "Add dealership location"}
								</DialogTitle>
								<DialogDescription>
									Store codes and addresses appear on vehicle listings, maps,
									emails and marketplace feeds.
								</DialogDescription>
							</DialogHeader>

							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="loc-name">Location name *</Label>
									<Input
										id="loc-name"
										required
										placeholder="Auto Royal Bellevue"
										value={editing.name}
										onChange={(e) => {
											const name = e.target.value;
											setEditing((prev) =>
												prev
													? {
															...prev,
															name,
															slug: prev.id ? prev.slug : locationSlug(name),
														}
													: null,
											);
										}}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-code">Store code *</Label>
									<Input
										id="loc-code"
										required
										maxLength={12}
										placeholder="BLV"
										value={editing.code}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, code: e.target.value.toUpperCase() } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-slug">URL slug</Label>
									<Input
										id="loc-slug"
										placeholder="bellevue-wa"
										value={editing.slug}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, slug: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-legal">Legal name</Label>
									<Input
										id="loc-legal"
										value={editing.legalName}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, legalName: e.target.value } : null,
											)
										}
									/>
								</div>
							</div>

							<div className="flex flex-wrap gap-6 rounded-lg border p-3">
								<div className="flex items-center gap-2.5">
									<Switch
										id="loc-public"
										checked={editing.isPrimary ? true : editing.isPublic}
										disabled={editing.isPrimary}
										onCheckedChange={(v) =>
											setEditing((p) => (p ? { ...p, isPublic: v } : null))
										}
									/>
									<Label htmlFor="loc-public" className="text-sm font-normal">
										Visible on public website
									</Label>
								</div>
								<div className="flex items-center gap-2.5">
									<Switch
										id="loc-primary"
										checked={editing.isPrimary}
										onCheckedChange={(v) =>
											setEditing((p) => (p ? { ...p, isPrimary: v } : null))
										}
									/>
									<Label htmlFor="loc-primary" className="text-sm font-normal">
										Primary location
									</Label>
								</div>
							</div>

							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5 sm:col-span-2">
									<Label htmlFor="loc-street">Street address</Label>
									<Input
										id="loc-street"
										value={editing.street}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, street: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-suite">Suite / Unit</Label>
									<Input
										id="loc-suite"
										value={editing.suite}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, suite: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-city">City</Label>
									<Input
										id="loc-city"
										value={editing.city}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, city: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-region">State / Region</Label>
									<Input
										id="loc-region"
										value={editing.region}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, region: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-zip">ZIP / Postal code</Label>
									<Input
										id="loc-zip"
										value={editing.postalCode}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, postalCode: e.target.value } : null,
											)
										}
									/>
								</div>
							</div>

							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="loc-phone">Display phone</Label>
									<Input
										id="loc-phone"
										placeholder="(425) 366-4623"
										value={editing.phone}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, phone: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-tel">Tel URI (+1...)</Label>
									<Input
										id="loc-tel"
										placeholder="+14253664623"
										value={editing.tel}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, tel: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-sms">SMS number (+1...)</Label>
									<Input
										id="loc-sms"
										placeholder="+14253664623"
										value={editing.sms}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, sms: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-email">Public email</Label>
									<Input
										id="loc-email"
										type="email"
										value={editing.email}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, email: e.target.value } : null,
											)
										}
									/>
								</div>
							</div>

							<div className="space-y-2">
								<Label>Opening hours (24h local time)</Label>
								<div className="grid gap-2 rounded-lg border p-3">
									{WEEK_ORDER.map((dayIdx) => {
										const slot = editing.hours[dayIdx];
										const isOpen = slot !== null;
										return (
											<div
												key={dayIdx}
												className="grid grid-cols-[92px_auto_1fr] items-center gap-3 text-sm"
											>
												<span className="font-medium">{DAY_NAMES[dayIdx]}</span>
												<Switch
													checked={isOpen}
													onCheckedChange={(checked) =>
														setEditing((p) => {
															if (!p) return null;
															const next = [...p.hours];
															next[dayIdx] = checked ? [10, 16] : null;
															return { ...p, hours: next };
														})
													}
												/>
												{isOpen ? (
													<div className="flex items-center gap-2">
														<Input
															type="number"
															min={0}
															max={23}
															step={0.5}
															className="h-8 w-20"
															value={slot[0]}
															onChange={(e) => {
																const v = Number(e.target.value);
																setEditing((p) => {
																	if (!p || !p.hours[dayIdx]) return p;
																	const next = [...p.hours];
																	next[dayIdx] = [v, p.hours[dayIdx][1]];
																	return { ...p, hours: next };
																});
															}}
														/>
														<span className="text-muted-foreground">to</span>
														<Input
															type="number"
															min={1}
															max={24}
															step={0.5}
															className="h-8 w-20"
															value={slot[1]}
															onChange={(e) => {
																const v = Number(e.target.value);
																setEditing((p) => {
																	if (!p || !p.hours[dayIdx]) return p;
																	const next = [...p.hours];
																	next[dayIdx] = [p.hours[dayIdx][0], v];
																	return { ...p, hours: next };
																});
															}}
														/>
													</div>
												) : (
													<span className="text-xs text-muted-foreground">
														Closed
													</span>
												)}
											</div>
										);
									})}
								</div>
							</div>

							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="loc-dl">Dealer license #</Label>
									<Input
										id="loc-dl"
										value={editing.dealerLicence}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, dealerLicence: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-place">Google Place ID</Label>
									<Input
										id="loc-place"
										placeholder="ChIJ..."
										value={editing.mapsPlaceId}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, mapsPlaceId: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-lat">Latitude</Label>
									<Input
										id="loc-lat"
										placeholder="47.9096"
										value={editing.lat}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, lat: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="loc-lng">Longitude</Label>
									<Input
										id="loc-lng"
										placeholder="-122.2268"
										value={editing.lng}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, lng: e.target.value } : null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5 sm:col-span-2">
									<Label htmlFor="loc-notify">
										Lead notification emails (comma-separated, optional)
									</Label>
									<Input
										id="loc-notify"
										placeholder="bellevue@autoroyalautosales.com"
										value={editing.leadNotifyEmailsText}
										onChange={(e) =>
											setEditing((p) =>
												p
													? { ...p, leadNotifyEmailsText: e.target.value }
													: null,
											)
										}
									/>
								</div>
								<div className="space-y-1.5 sm:col-span-2">
									<Label htmlFor="loc-about">Location page description</Label>
									<Textarea
										id="loc-about"
										rows={3}
										placeholder="Short overview shown on /locations/[slug] for local SEO."
										value={editing.aboutCopy}
										onChange={(e) =>
											setEditing((p) =>
												p ? { ...p, aboutCopy: e.target.value } : null,
											)
										}
									/>
								</div>
							</div>

							<DialogFooter>
								<Button
									type="button"
									variant="outline"
									onClick={() => setEditing(null)}
								>
									Cancel
								</Button>
								<Button type="submit" disabled={saving}>
									{saving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
									Save location
								</Button>
							</DialogFooter>
						</form>
					)}
				</DialogContent>
			</Dialog>

			{/* Deactivate confirmation + optional inventory transfer */}
			<AlertDialog
				open={Boolean(deactivating)}
				onOpenChange={(open) => !open && setDeactivating(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							Deactivate {deactivating?.name}?
						</AlertDialogTitle>
						<AlertDialogDescription>
							{deactivating && deactivating.activeVehicleCount > 0
								? `This location has ${deactivating.activeVehicleCount} active vehicle(s). Choose a location to transfer them to before deactivating.`
								: "This location will be hidden from the public website and new listings."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{deactivating && deactivating.activeVehicleCount > 0 && (
						<div className="space-y-1.5 py-2">
							<Label>Transfer vehicles to</Label>
							<Select value={transferTarget} onValueChange={setTransferTarget}>
								<SelectTrigger>
									<SelectValue placeholder="Choose destination lot" />
								</SelectTrigger>
								<SelectContent>
									{otherActiveLocations.map((l) => (
										<SelectItem key={l.id} value={l.id}>
											{l.name} ({l.code})
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={
								toggling ||
								Boolean(
									deactivating &&
										deactivating.activeVehicleCount > 0 &&
										!transferTarget,
								)
							}
							onClick={(e) => {
								e.preventDefault();
								if (!deactivating) return;
								void handleToggleActive(
									deactivating,
									false,
									deactivating.activeVehicleCount > 0
										? transferTarget
										: undefined,
								);
							}}
						>
							{toggling && <Loader2 className="mr-1.5 size-4 animate-spin" />}
							Deactivate
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
