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
import { withCustomerKeys } from "#/lib/crm/customers";
import { effectiveTemplates } from "#/lib/crm/templates";
import {
	deleteSpamLeadFn,
	getReplyTemplatesFn,
	listAdminLeadsFn,
	listLeadActivitiesFn,
	listSpamLeadsFn,
	markLeadAsSpamFn,
	purgeSpamLeadsFn,
	releaseSpamLeadFn,
} from "#/server/admin-leads.functions";
import type { AdminLead, LeadActivity, ReplyTemplate } from "#/types/lead";

/** What every CRM write returns: the updated lead and the timeline entries it added. */
export interface CrmWriteResult {
	lead: AdminLead;
	activities: LeadActivity[];
}

interface CrmContextValue {
	leads: AdminLead[] | null;
	spamLeads: AdminLead[] | null;
	spamCount: number;
	loading: boolean;
	refresh: () => Promise<void>;
	/** Merge a server result into local state (keeps the customer grouping). */
	apply: (result: CrmWriteResult) => void;
	markAsSpam: (id: string) => Promise<void>;
	releaseFromSpam: (id: string, sendToCrm?: boolean) => Promise<void>;
	deleteSpamLead: (id: string) => Promise<void>;
	purgeSpamLeads: (olderThanDays?: number) => Promise<number>;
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
	const [spamLeads, setSpamLeads] = useState<AdminLead[] | null>(null);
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
			const [active, spam] = await Promise.all([
				listAdminLeadsFn(),
				listSpamLeadsFn(),
			]);
			setLeads(active);
			setSpamLeads(spam);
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

	const appendActivities = useCallback(
		(leadId: string, nextActivities: LeadActivity[]) => {
			if (!nextActivities.length) return;
			setActivities((prev) => {
				const list = prev[leadId];
				if (!list) return prev;
				return {
					...prev,
					[leadId]: [...[...nextActivities].reverse(), ...list],
				};
			});
		},
		[],
	);

	const apply = useCallback(
		(result: CrmWriteResult) => {
			setLeads((prev) =>
				prev
					? prev.map((l) =>
							l.id === result.lead.id
								? { ...result.lead, customerKey: l.customerKey }
								: l,
						)
					: prev,
			);
			appendActivities(result.lead.id, result.activities);
		},
		[appendActivities],
	);

	const markAsSpam = useCallback(
		async (id: string) => {
			const res = await markLeadAsSpamFn({ data: { id } });
			setLeads((prev) =>
				prev ? withCustomerKeys(prev.filter((l) => l.id !== id)) : prev,
			);
			setSpamLeads((prev) =>
				prev
					? [res.lead, ...prev.filter((l) => l.id !== id)].sort(
							(a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
						)
					: [res.lead],
			);
			appendActivities(res.lead.id, res.activities);
			setOpenLeadId((cur) => (cur === id ? null : cur));
		},
		[appendActivities],
	);

	const releaseFromSpam = useCallback(
		async (id: string, sendToCrm = true) => {
			const res = await releaseSpamLeadFn({ data: { id, sendToCrm } });
			setSpamLeads((prev) => (prev ? prev.filter((l) => l.id !== id) : prev));
			setLeads((prev) =>
				withCustomerKeys(
					[res.lead, ...(prev ?? []).filter((l) => l.id !== id)].sort(
						(a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
					),
				),
			);
			appendActivities(res.lead.id, res.activities);
		},
		[appendActivities],
	);

	const deleteSpamLead = useCallback(async (id: string) => {
		await deleteSpamLeadFn({ data: { id } });
		setSpamLeads((prev) => (prev ? prev.filter((l) => l.id !== id) : prev));
		setOpenLeadId((cur) => (cur === id ? null : cur));
	}, []);

	const purgeSpamLeads = useCallback(async (olderThanDays?: number) => {
		const res = await purgeSpamLeadsFn({ data: { olderThanDays } });
		if (res.deletedCount > 0) {
			const remaining = await listSpamLeadsFn();
			setSpamLeads(remaining);
			setOpenLeadId((cur) =>
				cur && !remaining.some((l) => l.id === cur) ? null : cur,
			);
		}
		return res.deletedCount;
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
			spamLeads,
			spamCount: spamLeads?.length ?? 0,
			loading,
			refresh,
			apply,
			markAsSpam,
			releaseFromSpam,
			deleteSpamLead,
			purgeSpamLeads,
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
			spamLeads,
			loading,
			refresh,
			apply,
			markAsSpam,
			releaseFromSpam,
			deleteSpamLead,
			purgeSpamLeads,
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
