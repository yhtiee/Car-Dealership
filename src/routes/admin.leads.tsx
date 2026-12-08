import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

/** Old address of the leads list (bookmarks, earlier dealer emails) → Admin → CRM → Leads. */
export const Route = createFileRoute("/admin/leads")({
	staticData: { isAdmin: true },
	validateSearch: z.object({
		vehicle: z.string().max(20).optional().catch(undefined),
		lead: z.string().uuid().optional().catch(undefined),
	}),
	beforeLoad: ({ search }) => {
		throw redirect({
			to: "/admin/crm/leads",
			search: { vehicle: search.vehicle, lead: search.lead },
			replace: true,
		});
	},
});
