import { Card, CardContent, CardHeader } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";

const KEYS_6 = ["a", "b", "c", "d", "e", "f"];
const KEYS_5 = ["a", "b", "c", "d", "e"];
const KEYS_4 = ["a", "b", "c", "d"];

export function AdminSessionSplash() {
	return (
		<output
			aria-live="polite"
			className="grid min-h-svh place-items-center bg-background px-6"
		>
			<div className="flex flex-col items-center gap-4">
				<div className="animate-pulse">
					<img
						src="/brand/logo-on-dark.png"
						alt="Auto Royal"
						className="h-9 w-auto light:hidden sm:h-10"
					/>
					<img
						src="/brand/logo-on-light.png"
						alt="Auto Royal"
						className="hidden h-9 w-auto light:block sm:h-10"
					/>
				</div>
				<span className="sr-only">Checking admin session</span>
			</div>
		</output>
	);
}

export function InventorySkeleton() {
	return (
		<section
			className="space-y-5"
			aria-busy="true"
			aria-label="Loading inventory"
		>
			{/* 6 status tiles */}
			<div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
				{KEYS_6.map((k) => (
					<div key={k} className="rounded-lg border bg-card px-3.5 py-2.5">
						<Skeleton className="h-3.5 w-20" />
						<Skeleton className="mt-2 h-6 w-10" />
					</div>
				))}
			</div>

			{/* Tabs + Add button */}
			<div className="flex items-center justify-between gap-3">
				<Skeleton className="h-9 w-72 rounded-lg" />
				<Skeleton className="hidden h-9 w-32 rounded-md sm:block" />
			</div>

			{/* Search & filter row */}
			<div className="flex flex-col gap-2.5 sm:flex-row">
				<Skeleton className="h-9 flex-1" />
				<div className="flex gap-2">
					<Skeleton className="h-9 w-32" />
					<Skeleton className="h-9 w-32" />
					<Skeleton className="h-9 w-36" />
				</div>
			</div>

			{/* Desktop table skeleton */}
			<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
				<div className="border-b bg-muted/30 px-4 py-3">
					<Skeleton className="h-4 w-full max-w-2xl" />
				</div>
				<div className="divide-y">
					{KEYS_6.map((k) => (
						<div key={k} className="flex items-center gap-4 px-4 py-3">
							<Skeleton className="size-4 rounded-sm" />
							<Skeleton className="aspect-[3/2] w-16 rounded-md" />
							<div className="flex-1 space-y-2">
								<Skeleton className="h-4 w-48" />
								<Skeleton className="h-3.5 w-36" />
							</div>
							<Skeleton className="h-5 w-20" />
							<Skeleton className="h-6 w-24 rounded-md" />
							<Skeleton className="h-4 w-16" />
							<Skeleton className="h-4 w-10" />
							<Skeleton className="size-8 rounded-md" />
						</div>
					))}
				</div>
				<div className="flex items-center justify-between border-t px-4 py-3">
					<Skeleton className="h-4 w-40" />
					<Skeleton className="h-8 w-52" />
				</div>
			</div>

			{/* Mobile card skeletons */}
			<div className="space-y-2.5 md:hidden">
				{KEYS_4.map((k) => (
					<div key={k} className="rounded-lg border bg-card p-3.5">
						<div className="flex items-start gap-3">
							<Skeleton className="aspect-[3/2] w-20 rounded-md" />
							<div className="flex-1 space-y-2">
								<Skeleton className="h-4 w-3/4" />
								<Skeleton className="h-3.5 w-1/2" />
							</div>
						</div>
						<div className="mt-3 flex items-center justify-between border-t pt-2.5">
							<Skeleton className="h-5 w-20" />
							<Skeleton className="h-6 w-24" />
						</div>
					</div>
				))}
			</div>
		</section>
	);
}

export function AnalyticsSkeleton() {
	return (
		<section
			className="space-y-6"
			aria-busy="true"
			aria-label="Loading analytics"
		>
			<div className="flex items-center justify-between gap-3">
				<Skeleton className="h-4 w-72" />
				<div className="flex gap-2">
					<Skeleton className="h-9 w-44 rounded-lg" />
					<Skeleton className="h-9 w-28" />
				</div>
			</div>

			<div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
				{KEYS_4.map((k) => (
					<Card key={k} className="gap-2 py-4 shadow-none">
						<CardHeader className="px-4 pb-0">
							<Skeleton className="h-3.5 w-28" />
						</CardHeader>
						<CardContent className="space-y-2 px-4">
							<Skeleton className="h-7 w-32" />
							<Skeleton className="h-3.5 w-40" />
						</CardContent>
					</Card>
				))}
			</div>

			<div className="grid gap-5 lg:grid-cols-7">
				<Card className="gap-0 py-0 shadow-none lg:col-span-4">
					<CardHeader className="space-y-2 border-b px-5 py-4">
						<Skeleton className="h-4 w-44" />
						<Skeleton className="h-3.5 w-64" />
					</CardHeader>
					<CardContent className="p-5">
						<Skeleton className="h-[260px] w-full rounded-md" />
					</CardContent>
				</Card>
				<Card className="gap-0 py-0 shadow-none lg:col-span-3">
					<CardHeader className="space-y-2 border-b px-5 py-4">
						<Skeleton className="h-4 w-44" />
						<Skeleton className="h-3.5 w-52" />
					</CardHeader>
					<CardContent className="space-y-4 p-5">
						<Skeleton className="h-[205px] w-full rounded-md" />
						<Skeleton className="h-10 w-full" />
					</CardContent>
				</Card>
			</div>

			<div className="grid gap-5 lg:grid-cols-2">
				{["left", "right"].map((side) => (
					<Card key={side} className="gap-0 py-0 shadow-none">
						<CardHeader className="space-y-2 border-b px-5 py-4">
							<Skeleton className="h-4 w-44" />
							<Skeleton className="h-3.5 w-64" />
						</CardHeader>
						<CardContent className="divide-y p-0">
							{KEYS_5.map((k) => (
								<div
									key={k}
									className="flex items-center justify-between gap-4 px-5 py-3"
								>
									<div className="space-y-1.5">
										<Skeleton className="h-4 w-44" />
										<Skeleton className="h-3 w-24" />
									</div>
									<Skeleton className="h-4 w-16" />
								</div>
							))}
						</CardContent>
					</Card>
				))}
			</div>
		</section>
	);
}

export function FeaturedSkeleton() {
	return (
		<section
			className="space-y-5"
			aria-busy="true"
			aria-label="Loading featured"
		>
			<div className="flex items-center justify-between gap-3">
				<Skeleton className="h-4 w-80" />
				<div className="flex gap-2">
					<Skeleton className="h-9 w-32" />
					<Skeleton className="h-9 w-36" />
				</div>
			</div>
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="space-y-2 border-b px-5 py-4">
					<Skeleton className="h-5 w-40" />
					<Skeleton className="h-4 w-72" />
				</CardHeader>
				<CardContent className="divide-y p-0">
					{KEYS_5.map((k) => (
						<div
							key={k}
							className="flex items-center justify-between gap-3 px-5 py-3"
						>
							<div className="flex items-center gap-3">
								<Skeleton className="size-6 rounded-md" />
								<Skeleton className="aspect-[3/2] w-16 rounded-md" />
								<div className="space-y-1.5">
									<Skeleton className="h-4 w-44" />
									<Skeleton className="h-3.5 w-32" />
								</div>
							</div>
							<div className="flex gap-1">
								<Skeleton className="size-8" />
								<Skeleton className="size-8" />
								<Skeleton className="size-8" />
							</div>
						</div>
					))}
				</CardContent>
			</Card>
		</section>
	);
}

export function BackupSkeleton() {
	return (
		<section
			className="space-y-6"
			aria-busy="true"
			aria-label="Loading backups"
		>
			<div className="grid gap-5 lg:grid-cols-2">
				{["csv", "json"].map((k) => (
					<Card key={k} className="gap-0 py-0 shadow-none">
						<CardHeader className="space-y-2 border-b px-5 py-4">
							<Skeleton className="h-5 w-48" />
							<Skeleton className="h-4 w-72" />
						</CardHeader>
						<CardContent className="space-y-4 p-5">
							<div className="grid gap-4 sm:grid-cols-2">
								<Skeleton className="h-14 w-full" />
								<Skeleton className="h-14 w-full" />
							</div>
							<div className="flex items-center justify-between border-t pt-4">
								<Skeleton className="h-4 w-32" />
								<Skeleton className="h-9 w-36" />
							</div>
						</CardContent>
					</Card>
				))}
			</div>
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="space-y-2 border-b px-5 py-4">
					<Skeleton className="h-5 w-44" />
					<Skeleton className="h-4 w-64" />
				</CardHeader>
				<CardContent className="divide-y p-0">
					{KEYS_4.map((k) => (
						<div
							key={k}
							className="flex items-center justify-between gap-4 px-5 py-3.5"
						>
							<Skeleton className="h-4 w-44" />
							<Skeleton className="h-5 w-24" />
							<Skeleton className="h-4 w-36" />
							<Skeleton className="h-4 w-12" />
						</div>
					))}
				</CardContent>
			</Card>
		</section>
	);
}

export function SettingsSkeleton() {
	return (
		<section
			className="space-y-6"
			aria-busy="true"
			aria-label="Loading settings"
		>
			<div className="grid gap-5 lg:grid-cols-2">
				{["profile", "password"].map((k) => (
					<Card key={k} className="gap-0 py-0 shadow-none">
						<CardHeader className="space-y-2 border-b px-5 py-4">
							<Skeleton className="h-5 w-36" />
							<Skeleton className="h-4 w-64" />
						</CardHeader>
						<CardContent className="space-y-4 p-5">
							<Skeleton className="h-14 w-full" />
							<Skeleton className="h-14 w-full" />
							<div className="flex justify-end border-t pt-4">
								<Skeleton className="h-9 w-36" />
							</div>
						</CardContent>
					</Card>
				))}
			</div>
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="space-y-2 border-b px-5 py-4">
					<Skeleton className="h-5 w-64" />
					<Skeleton className="h-4 w-80" />
				</CardHeader>
				<CardContent className="grid gap-6 p-5 lg:grid-cols-2">
					<div className="space-y-4">
						<Skeleton className="h-20 w-full rounded-lg" />
						<div className="grid gap-4 sm:grid-cols-2">
							<Skeleton className="h-14 w-full" />
							<Skeleton className="h-14 w-full" />
						</div>
					</div>
					<Skeleton className="h-44 w-full rounded-lg" />
				</CardContent>
			</Card>
		</section>
	);
}

export function VehicleEditorSkeleton() {
	return (
		<section
			className="space-y-5"
			aria-busy="true"
			aria-label="Loading vehicle editor"
		>
			<div className="flex items-center justify-between gap-3">
				<div className="space-y-2">
					<Skeleton className="h-6 w-56" />
					<Skeleton className="h-4 w-44" />
				</div>
				<div className="flex gap-2">
					<Skeleton className="h-9 w-24" />
					<Skeleton className="h-9 w-32" />
				</div>
			</div>
			<Skeleton className="h-9 w-80 rounded-lg" />
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="space-y-2 border-b px-5 py-4">
					<Skeleton className="h-5 w-44" />
					<Skeleton className="h-4 w-72" />
				</CardHeader>
				<CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
					{KEYS_6.map((k) => (
						<Skeleton key={k} className="h-14 w-full" />
					))}
				</CardContent>
			</Card>
		</section>
	);
}

/** Matches Admin -> Locations desktop 6-col table + mobile rows. */
export function LocationsTableSkeleton() {
	return (
		<section aria-busy="true" aria-label="Loading locations">
			<div className="hidden overflow-hidden rounded-xl border bg-card md:block">
				<div className="grid grid-cols-[1.4fr_0.5fr_1.4fr_0.9fr_0.7fr_0.6fr] gap-4 border-b bg-muted/30 px-4 py-3">
					<Skeleton className="h-3.5 w-20" />
					<Skeleton className="h-3.5 w-12" />
					<Skeleton className="h-3.5 w-24" />
					<Skeleton className="h-3.5 w-16" />
					<Skeleton className="ml-auto h-3.5 w-16" />
					<Skeleton className="h-3.5 w-14" />
				</div>
				<div className="divide-y">
					{KEYS_4.map((k) => (
						<div
							key={k}
							className="grid grid-cols-[1.4fr_0.5fr_1.4fr_0.9fr_0.7fr_0.6fr] items-center gap-4 px-4 py-3.5"
						>
							<div className="space-y-1.5">
								<Skeleton className="h-4 w-40" />
								<Skeleton className="h-3 w-28" />
							</div>
							<Skeleton className="h-5 w-12 rounded-md" />
							<div className="space-y-1.5">
								<Skeleton className="h-4 w-28" />
								<Skeleton className="h-3 w-44" />
							</div>
							<Skeleton className="h-4 w-28" />
							<div className="space-y-1.5 text-right">
								<Skeleton className="ml-auto h-4 w-16" />
								<Skeleton className="ml-auto h-3 w-12" />
							</div>
							<Skeleton className="h-5 w-16 rounded-sm" />
						</div>
					))}
				</div>
			</div>
			<div className="divide-y overflow-hidden rounded-xl border bg-card md:hidden">
				{KEYS_4.map((k) => (
					<div
						key={k}
						className="flex items-center justify-between gap-3 px-4 py-3.5"
					>
						<div className="space-y-1.5">
							<div className="flex items-center gap-2">
								<Skeleton className="h-4 w-36" />
								<Skeleton className="h-4 w-10 rounded" />
							</div>
							<Skeleton className="h-3 w-44" />
						</div>
						<Skeleton className="h-5 w-14 rounded-sm" />
					</div>
				))}
			</div>
		</section>
	);
}

/** Matches Admin -> Team desktop 6-col table + mobile rows. */
export function TeamTableSkeleton() {
	return (
		<section aria-busy="true" aria-label="Loading team">
			<div className="hidden overflow-hidden rounded-xl border bg-card md:block">
				<div className="grid grid-cols-[1.5fr_0.8fr_1.1fr_0.8fr_0.7fr_0.6fr] gap-4 border-b bg-muted/30 px-4 py-3">
					<Skeleton className="h-3.5 w-24" />
					<Skeleton className="h-3.5 w-12" />
					<Skeleton className="h-3.5 w-20" />
					<Skeleton className="h-3.5 w-16" />
					<Skeleton className="h-3.5 w-20" />
					<Skeleton className="h-3.5 w-14" />
				</div>
				<div className="divide-y">
					{KEYS_4.map((k) => (
						<div
							key={k}
							className="grid grid-cols-[1.5fr_0.8fr_1.1fr_0.8fr_0.7fr_0.6fr] items-center gap-4 px-4 py-3.5"
						>
							<div className="space-y-1.5">
								<Skeleton className="h-4 w-36" />
								<Skeleton className="h-3 w-48" />
							</div>
							<Skeleton className="h-5 w-20 rounded-sm" />
							<Skeleton className="h-4 w-28" />
							<Skeleton className="h-5 w-16 rounded-sm" />
							<Skeleton className="h-3.5 w-20" />
							<Skeleton className="h-5 w-14 rounded-sm" />
						</div>
					))}
				</div>
			</div>
			<div className="divide-y overflow-hidden rounded-xl border bg-card md:hidden">
				{KEYS_4.map((k) => (
					<div
						key={k}
						className="flex items-center justify-between gap-3 px-4 py-3.5"
					>
						<div className="space-y-1.5">
							<div className="flex items-center gap-2">
								<Skeleton className="h-4 w-32" />
								<Skeleton className="h-4 w-14 rounded-sm" />
							</div>
							<Skeleton className="h-3 w-44" />
						</div>
						<Skeleton className="h-5 w-14 rounded-sm" />
					</div>
				))}
			</div>
		</section>
	);
}

/** Matches Admin -> Reservations: search/filter bar, then the table (cards on mobile). */
export function ReservationsListSkeleton() {
	return (
		<section
			className="space-y-4"
			aria-busy="true"
			aria-label="Loading reservations"
		>
			<div className="flex flex-wrap gap-2">
				<Skeleton className="h-9 min-w-52 flex-1 rounded-md" />
				<Skeleton className="h-9 w-72 rounded-md" />
			</div>
			<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
				<div className="flex gap-6 border-b px-4 py-3">
					{KEYS_6.map((k) => (
						<Skeleton key={k} className="h-3 w-20" />
					))}
				</div>
				{KEYS_5.map((k) => (
					<div
						key={k}
						className="grid grid-cols-[7rem_1.4fr_1.4fr_5rem_6rem_9rem] items-center gap-4 border-b px-4 py-3 last:border-b-0"
					>
						<Skeleton className="h-4 w-24" />
						<div className="space-y-1.5">
							<Skeleton className="h-4 w-32" />
							<Skeleton className="h-3 w-48" />
						</div>
						<div className="space-y-1.5">
							<Skeleton className="h-4 w-40" />
							<Skeleton className="h-3 w-16" />
						</div>
						<Skeleton className="ml-auto h-4 w-14" />
						<Skeleton className="h-5 w-20 rounded-md" />
						<Skeleton className="h-4 w-32" />
					</div>
				))}
			</div>
			<div className="space-y-2.5 md:hidden">
				{KEYS_4.map((k) => (
					<div key={k} className="space-y-2 rounded-lg border bg-card p-3.5">
						<div className="flex justify-between">
							<Skeleton className="h-4 w-32" />
							<Skeleton className="h-5 w-20 rounded-md" />
						</div>
						<Skeleton className="h-3 w-48" />
						<Skeleton className="h-3 w-40" />
					</div>
				))}
			</div>
		</section>
	);
}

/** Matches 2-column Integration cards (Financing lenders, Marketplace feeds, DMS connections). */
export function IntegrationCardsSkeleton() {
	return (
		<section
			className="grid gap-4 md:grid-cols-2"
			aria-busy="true"
			aria-label="Loading integrations"
		>
			{KEYS_4.map((k) => (
				<Card key={k} className="shadow-none">
					<CardHeader className="pb-3">
						<div className="flex items-start justify-between gap-3">
							<div className="space-y-2">
								<div className="flex items-center gap-2">
									<Skeleton className="size-4 rounded" />
									<Skeleton className="h-4 w-44" />
								</div>
								<Skeleton className="h-3.5 w-56" />
							</div>
							<Skeleton className="h-5 w-10 rounded-sm" />
						</div>
					</CardHeader>
					<CardContent className="space-y-3">
						<div className="flex gap-1.5">
							<Skeleton className="h-5 w-24 rounded-sm" />
							<Skeleton className="h-5 w-20 rounded-sm" />
						</div>
						<Skeleton className="h-8 w-full rounded-md" />
						<div className="flex gap-2 pt-1">
							<Skeleton className="h-8 w-32 rounded-md" />
							<Skeleton className="h-8 w-24 rounded-md" />
						</div>
					</CardContent>
				</Card>
			))}
		</section>
	);
}

export function BlogEditorSkeleton() {
	return (
		<section
			className="space-y-4"
			aria-busy="true"
			aria-label="Loading blog editor"
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-3">
					<Skeleton className="size-9 rounded-md" />
					<div className="space-y-2">
						<Skeleton className="h-6 w-40" />
						<Skeleton className="h-4 w-32" />
					</div>
				</div>
				<div className="flex gap-2">
					<Skeleton className="h-9 w-24" />
					<Skeleton className="h-9 w-24" />
					<Skeleton className="h-9 w-24" />
				</div>
			</div>
			<Card className="gap-3 p-4 shadow-none">
				<Skeleton className="h-11 w-full" />
				<Skeleton className="h-9 w-2/3" />
			</Card>
			<Skeleton className="h-[65vh] w-full rounded-lg" />
		</section>
	);
}
