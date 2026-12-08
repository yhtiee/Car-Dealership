import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useCrm } from "#/components/admin/crm/crm-context";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Textarea } from "#/components/ui/textarea";
import {
	DEFAULT_TEMPLATES,
	renderTemplate,
	TEMPLATE_VARIABLES,
	templateValues,
} from "#/lib/crm/templates";
import { saveReplyTemplatesFn } from "#/server/admin-leads.functions";
import type { ReplyTemplate } from "#/types/lead";

export const Route = createFileRoute("/admin/crm/templates")({
	staticData: { isAdmin: true },
	component: CrmTemplatesPage,
});

/** Example lead used for the live preview. */
const SAMPLE = {
	name: "Jamie Rivera",
	vehicle: {
		stock: "STK1059",
		vin: "",
		title: "2021 Tesla Model Y Long Range",
		price: 34900,
		url: "",
	},
	appointmentAt: "",
};

function newId(): string {
	return `t-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

function CrmTemplatesPage() {
	const { templates, savedTemplates, reloadTemplates } = useCrm();
	const [draft, setDraft] = useState<ReplyTemplate[]>(templates);
	const [saving, setSaving] = useState(false);
	const usingDefaults = savedTemplates.length === 0;

	// Load the saved list once it arrives.
	// biome-ignore lint/correctness/useExhaustiveDependencies: only when the saved list changes
	useEffect(() => setDraft(templates), [savedTemplates]);

	const dirty = useMemo(
		() => JSON.stringify(draft) !== JSON.stringify(templates),
		[draft, templates],
	);
	const sampleValues = useMemo(
		() =>
			templateValues({
				...SAMPLE,
				appointmentAt: new Date(Date.now() + 86_400_000).toISOString(),
			}),
		[],
	);

	const update = (id: string, patch: Partial<ReplyTemplate>) =>
		setDraft((d) => d.map((t) => (t.id === id ? { ...t, ...patch } : t)));

	const save = async () => {
		setSaving(true);
		try {
			await saveReplyTemplatesFn({
				data: {
					templates: draft.map((t) => ({
						...t,
						name: t.name.trim(),
						body: t.body.trim(),
					})),
				},
			});
			await reloadTemplates();
			toast.success("Templates saved");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="max-w-xl text-sm text-muted-foreground">
					<p>
						Quick replies for the lead panel ("Reply with template"). They open
						your phone's messaging app or your email app with the message filled
						in, so nothing is sent until you press send.
					</p>
					{usingDefaults && (
						<p className="mt-1 text-xs">
							You're using the built-in examples. Edit and save to make them
							yours.
						</p>
					)}
				</div>
				<div className="flex gap-2">
					<Button
						variant="outline"
						size="admin"
						onClick={() => setDraft(DEFAULT_TEMPLATES)}
						title="Replace the list with the built-in examples (not saved until you press Save)"
					>
						<RotateCcw className="size-3.5" />
						Examples
					</Button>
					<Button
						size="admin"
						onClick={save}
						disabled={!dirty || saving || draft.length === 0}
					>
						{saving && <Loader2 className="size-3.5 animate-spin" />}
						Save templates
					</Button>
				</div>
			</div>

			<Card className="gap-0 py-3 shadow-none">
				<CardContent className="px-4 text-xs text-muted-foreground">
					<span className="font-medium text-foreground">Placeholders: </span>
					{TEMPLATE_VARIABLES.map((v, i) => (
						<span key={v.key}>
							<code className="rounded bg-muted px-1 text-foreground">{`{${v.key}}`}</code>{" "}
							{v.hint}
							{i < TEMPLATE_VARIABLES.length - 1 ? " · " : ""}
						</span>
					))}
				</CardContent>
			</Card>

			<div className="grid gap-3 lg:grid-cols-2">
				{draft.map((t) => (
					<Card key={t.id} className="gap-0 py-0 shadow-none">
						<CardContent className="space-y-2 p-4">
							<div className="flex gap-2">
								<Input
									value={t.name}
									maxLength={60}
									onChange={(e) => update(t.id, { name: e.target.value })}
									aria-label="Template name"
									className="h-9 font-medium"
								/>
								<Button
									variant="ghost"
									size="admin-icon"
									onClick={() =>
										setDraft((d) => d.filter((x) => x.id !== t.id))
									}
									aria-label={`Delete ${t.name}`}
								>
									<Trash2 className="size-4" />
								</Button>
							</div>
							<Textarea
								value={t.body}
								maxLength={1000}
								rows={4}
								onChange={(e) => update(t.id, { body: e.target.value })}
								aria-label={`${t.name} message`}
							/>
							<p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
								<span className="font-medium text-foreground">Preview: </span>
								{renderTemplate(t.body, sampleValues)}
							</p>
						</CardContent>
					</Card>
				))}
			</div>

			{draft.length < 20 && (
				<Button
					variant="outline"
					size="admin"
					onClick={() =>
						setDraft((d) => [
							...d,
							{ id: newId(), name: "New reply", body: "Hi {first_name}, " },
						])
					}
				>
					<Plus className="size-3.5" />
					Add template
				</Button>
			)}
		</div>
	);
}
