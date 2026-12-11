import { createFileRoute } from "@tanstack/react-router";
import {
	Building2,
	CheckCircle2,
	ExternalLink,
	Loader2,
	MapPin,
	Pencil,
	Phone,
	Plus,
	Power,
	Star,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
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
import { Skeleton } from "#/components/ui/skeleton";
import { Switch } from "#/components/ui/switch";
import { Textarea } from "#/components/ui/textarea";
import { DAY_NAMES, hoursLabel, WEEK_ORDER } from "#/lib/hours";
import { locationFullAddress, locationSlug } from "#/lib/locations";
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

function AdminLocationsPage() {
	const [locations, setLocations] = useState<AdminDealerLocation[] | null>(
		null,
	);
	const [editing, setEditing] = useState<LocationFormState | null>(null);
	const [saving, setSaving] = useState(false);
	const [deactivating, setDeactivating] = useState<AdminDealerLocation | null>(
		null,
	);
	const [transferTarget, setTransferTarget] = useState<string>("");
	const [toggling, setToggling] = useState(false);

	const load = useCallback(async () => {
		try {
			const data = await adminListLocationsFn();
			setLocations(data);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not load locations",
			);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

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
			await load();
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
			await load();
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
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Locations</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Manage dealership lots, hours, contact details and lead routing.
						{publicCount > 1
							? ` Multi-location mode is live (${publicCount} public lots).`
							: " Location filters stay hidden on the public site until a second lot is public."}
					</p>
				</div>
				<Button onClick={() => setEditing(emptyForm())}>
					<Plus className="mr-1.5 size-4" />
					Add location
				</Button>
			</div>

			{!locations ? (
				<div className="grid gap-4 md:grid-cols-2">
					<Skeleton className="h-56 rounded-xl" />
					<Skeleton className="h-56 rounded-xl" />
				</div>
			) : (
				<div className="grid gap-4 md:grid-cols-2">
					{locations.map((loc) => (
						<Card
							key={loc.id}
							className={loc.isActive ? undefined : "opacity-65"}
						>
							<CardHeader className="pb-3">
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0">
										<CardTitle className="flex flex-wrap items-center gap-2 text-lg">
											<Building2 className="size-4 shrink-0 text-muted-foreground" />
											<span className="truncate">{loc.name}</span>
											<Badge variant="outline" className="font-mono text-xs">
												{loc.code}
											</Badge>
										</CardTitle>
										<CardDescription className="mt-1 flex flex-wrap items-center gap-1.5">
											{loc.isPrimary && (
												<Badge variant="default" className="gap-1">
													<Star className="size-3" /> Primary
												</Badge>
											)}
											{!loc.isActive ? (
												<Badge variant="secondary">Inactive</Badge>
											) : loc.isPublic ? (
												<Badge
													variant="secondary"
													className="gap-1 text-emerald-700 dark:text-emerald-400"
												>
													<CheckCircle2 className="size-3" /> Public
												</Badge>
											) : (
												<Badge variant="outline">Hidden (staging)</Badge>
											)}
											<span className="text-xs">
												{loc.activeVehicleCount} active · {loc.vehicleCount}{" "}
												total vehicles
											</span>
										</CardDescription>
									</div>
									<div className="flex shrink-0 items-center gap-1">
										<Button
											variant="outline"
											size="sm"
											onClick={() => setEditing(toFormState(loc))}
										>
											<Pencil className="mr-1 size-3.5" />
											Edit
										</Button>
									</div>
								</div>
							</CardHeader>
							<CardContent className="space-y-3 text-sm">
								<div className="flex items-start gap-2 text-muted-foreground">
									<MapPin className="mt-0.5 size-4 shrink-0" />
									<span>{locationFullAddress(loc) || "No address set"}</span>
								</div>
								{(loc.phone || loc.email) && (
									<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
										{loc.phone && (
											<span className="inline-flex items-center gap-1.5">
												<Phone className="size-3.5" />
												{loc.phone}
											</span>
										)}
										{loc.email && <span>{loc.email}</span>}
									</div>
								)}
								<div className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
									<span className="font-medium text-foreground">Mon–Sat: </span>
									{hoursLabel(1, loc.hours)} ·{" "}
									<span className="font-medium text-foreground">Sun: </span>
									{hoursLabel(0, loc.hours)}
								</div>
								<div className="flex flex-wrap items-center justify-between gap-2 pt-1">
									{loc.isActive && loc.isPublic ? (
										<a
											href={`/locations/${loc.slug}`}
											target="_blank"
											rel="noreferrer"
											className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
										>
											/locations/{loc.slug}
											<ExternalLink className="size-3" />
										</a>
									) : (
										<span className="text-xs text-muted-foreground">
											Slug: {loc.slug}
										</span>
									)}
									{!loc.isPrimary &&
										(loc.isActive ? (
											<Button
												variant="ghost"
												size="sm"
												className="h-7 text-xs text-destructive hover:text-destructive"
												onClick={() => {
													setDeactivating(loc);
													setTransferTarget(otherActiveLocations[0]?.id ?? "");
												}}
											>
												<Power className="mr-1 size-3.5" />
												Deactivate
											</Button>
										) : (
											<Button
												variant="ghost"
												size="sm"
												className="h-7 text-xs"
												disabled={toggling}
												onClick={() => void handleToggleActive(loc, true)}
											>
												Reactivate
											</Button>
										))}
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			)}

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
									emails and future marketplace feeds.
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
