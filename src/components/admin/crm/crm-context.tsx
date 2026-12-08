import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import { toast } from "sonner";
import { effectiveTemplates } from "#/lib/crm/templates";
import {
	getReplyTemplatesFn,
	listAdminLeadsFn,
	listLeadActivitiesFn,
} from "#/server/admin-leads.functions";
import type { AdminLead, LeadActivity, ReplyTemplate } from "#/types/lead";

/** What every CRM write returns: the updated lead and the timeline entries it added. */
export interface CrmWriteResult {
	lead: AdminLead;
	activities: LeadActivity[];
}

interface CrmContextValue {
	leads: AdminLead[] | null;
	loading: boolean;
	refresh: () => Promise<void>;
	/** Merge a server result into local state (keeps the customer grouping). */
	apply: (result: CrmWriteResult) => void;
	activities: Record<string, LeadActivity[]>;
	loadActivities: (leadIds: string[]) => Promise<void>;
	templates: ReplyTemplate[];
	savedTemplates: ReplyTemplate[];
	reloadTemplates: () => Promise<void>;
	openLeadId: string | null;
	openLead: (id: string | null) => void;
	openCustomerKey: string | null;
	openCustomer: (key: string | null) => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

export function CrmProvider({ children }: { children: ReactNode }) {
	const [leads, setLeads] = useState<AdminLead[] | null>(null);
	const [loading, setLoading] = useState(false);
	const [activities, setActivities] = useState<Record<string, LeadActivity[]>>(
		{},
	);
	const [savedTemplates, setSavedTemplates] = useState<ReplyTemplate[]>([]);
	const [openLeadId, setOpenLeadId] = useState<string | null>(null);
	const [openCustomerKey, setOpenCustomerKey] = useState<string | null>(null);

	const refresh = useCallback(async () => {
		setLoading(true);
		try {
			setLeads(await listAdminLeadsFn());
			setActivities({});
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not load leads");
		} finally {
			setLoading(false);
		}
	}, []);

	const reloadTemplates = useCallback(async () => {
		try {
			setSavedTemplates(await getReplyTemplatesFn());
		} catch {
			// Defaults still work without the saved list.
		}
	}, []);

	useEffect(() => {
		void refresh();
		void reloadTemplates();
	}, [refresh, reloadTemplates]);

	const apply = useCallback((result: CrmWriteResult) => {
		setLeads((prev) =>
			prev
				? prev.map((l) =>
						l.id === result.lead.id
							? { ...result.lead, customerKey: l.customerKey }
							: l,
					)
				: prev,
		);
		if (result.activities.length) {
			setActivities((prev) => {
				const list = prev[result.lead.id];
				if (!list) return prev; // not loaded yet: it will load fresh
				return {
					...prev,
					[result.lead.id]: [...[...result.activities].reverse(), ...list],
				};
			});
		}
	}, []);

	const loadActivities = useCallback(async (leadIds: string[]) => {
		const ids = [...new Set(leadIds)].slice(0, 50);
		if (!ids.length) return;
		const rows = await listLeadActivitiesFn({ data: { leadIds: ids } });
		setActivities((prev) => {
			const next = { ...prev };
			for (const id of ids) next[id] = [];
			for (const a of rows) next[a.leadId]?.push(a);
			return next;
		});
	}, []);

	const value = useMemo<CrmContextValue>(
		() => ({
			leads,
			loading,
			refresh,
			apply,
			activities,
			loadActivities,
			templates: effectiveTemplates(savedTemplates),
			savedTemplates,
			reloadTemplates,
			openLeadId,
			openLead: (id) => {
				setOpenLeadId(id);
				if (id) setOpenCustomerKey(null);
			},
			openCustomerKey,
			openCustomer: (key) => {
				setOpenCustomerKey(key);
				if (key) setOpenLeadId(null);
			},
		}),
		[
			leads,
			loading,
			refresh,
			apply,
			activities,
			loadActivities,
			savedTemplates,
			reloadTemplates,
			openLeadId,
			openCustomerKey,
		],
	);

	return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm(): CrmContextValue {
	const ctx = useContext(CrmContext);
	if (!ctx) throw new Error("useCrm must be used inside <CrmProvider>");
	return ctx;
}
