import { createFileRoute } from "@tanstack/react-router";
import { Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { useCrm } from "#/components/admin/crm/crm-context";
import { initials, StatusPill, when } from "#/components/admin/crm/shared";
import { AdminPagination } from "#/components/admin/pagination-bar";
import { Card, CardContent } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Skeleton } from "#/components/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { buildCustomers, type CrmCustomer } from "#/lib/crm/customers";

export const Route = createFileRoute("/admin/crm/customers")({
	staticData: { isAdmin: true },
	component: CrmCustomersPage,
});

function CrmCustomersPage() {
	const { leads, openCustomer } = useCrm();
	const [query, setQuery] = useState("");
	const [returningOnly, setReturningOnly] = useState(false);
	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState(25);

	const customers = useMemo(() => buildCustomers(leads ?? []), [leads]);
	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return customers.filter(
			(c) =>
				(!returningOnly || c.leads.length > 1) &&
				(!q ||
					[
						c.name,
						...c.leads.map((l) => `${l.email} ${l.phone}`),
						...c.vehicles.map((v) => `${v.title} ${v.stock}`),
					]
						.join(" ")
						.toLowerCase()
						.includes(q)),
		);
	}, [customers, query, returningOnly]);
	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
	const safePage = Math.min(page, totalPages);
	const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
	const returning = customers.filter((c) => c.leads.length > 1).length;

	const pagination = (
		<AdminPagination
			page={safePage}
			pageSize={pageSize}
			totalItems={filtered.length}
			onPageChange={setPage}
			onPageSizeChange={(n) => {
				setPageSize(n);
				setPage(1);
			}}
			itemLabel="customers"
		/>
	);

	if (!leads)
		return (
			<div className="space-y-2">
				{["a", "b", "c"].map((k) => (
					<Skeleton key={k} className="h-12 w-full" />
				))}
			</div>
		);

	return (
		<div className="space-y-4">
			<p className="text-sm text-muted-foreground">
				{customers.length} customers · {returning} returning. People are matched
				across enquiries by email or phone number.
			</p>
			<div className="flex flex-wrap gap-2">
				<div className="relative min-w-52 flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setPage(1);
						}}
						placeholder="Search name, email, phone, vehicle"
						className="h-9 pl-9"
					/>
				</div>
				<button
					type="button"
					aria-pressed={returningOnly}
					onClick={() => {
						setReturningOnly((x) => !x);
						setPage(1);
					}}
					className="h-9 rounded-md border px-3 text-sm font-medium text-muted-foreground transition-colors aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand"
				>
					Returning only
				</button>
			</div>

			{filtered.length === 0 ? (
				<Card className="gap-0 py-0 shadow-none">
					<CardContent className="flex flex-col items-center gap-2 py-14 text-center text-sm text-muted-foreground">
						<Users className="size-6" />
						{customers.length === 0
							? "No customers yet."
							: "No customers match."}
					</CardContent>
				</Card>
			) : (
				<>
					<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Customer</TableHead>
									<TableHead>Enquiries</TableHead>
									<TableHead>Cars asked about</TableHead>
									<TableHead>Last enquiry</TableHead>
									<TableHead>Furthest stage</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{paged.map((c) => (
									<TableRow
										key={c.key}
										className="cursor-pointer"
										onClick={() => openCustomer(c.key)}
									>
										<TableCell>
											<div className="font-medium">{c.name}</div>
											<div className="text-xs text-muted-foreground">
												{c.phone} · {c.email}
											</div>
										</TableCell>
										<TableCell className="tabular-nums">
											{c.leads.length}
											{c.openCount > 0 && (
												<span className="text-xs text-muted-foreground">
													{" "}
													· {c.openCount} open
												</span>
											)}
										</TableCell>
										<TableCell className="max-w-72 truncate">
											{c.vehicles.map((v) => v.title).join(", ") || "—"}
										</TableCell>
										<TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
											{when(c.lastSeenAt)}
										</TableCell>
										<TableCell>
											<StatusPill status={c.bestStatus} />
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						{pagination}
					</div>
					<div className="space-y-2.5 md:hidden">
						{paged.map((c) => (
							<CustomerCard key={c.key} customer={c} />
						))}
						<div className="overflow-hidden rounded-lg border bg-card">
							{pagination}
						</div>
					</div>
				</>
			)}
		</div>
	);
}

function CustomerCard({ customer: c }: { customer: CrmCustomer }) {
	const { openCustomer } = useCrm();
	return (
		<button
			type="button"
			onClick={() => openCustomer(c.key)}
			className="flex w-full items-start gap-3 rounded-lg border bg-card p-3.5 text-left"
		>
			<span className="grid size-10 shrink-0 place-items-center rounded-md bg-muted text-sm font-semibold text-muted-foreground">
				{initials(c.name)}
			</span>
			<span className="min-w-0 flex-1">
				<span className="flex items-start justify-between gap-2">
					<span className="truncate text-sm font-semibold">{c.name}</span>
					<StatusPill status={c.bestStatus} />
				</span>
				<span className="block text-[13px] text-muted-foreground tabular-nums">
					{c.leads.length} {c.leads.length === 1 ? "enquiry" : "enquiries"} ·
					last {when(c.lastSeenAt)}
				</span>
				{c.vehicles.length > 0 && (
					<span className="block truncate text-[13px]">
						{c.vehicles.map((v) => v.title).join(", ")}
					</span>
				)}
			</span>
		</button>
	);
}
