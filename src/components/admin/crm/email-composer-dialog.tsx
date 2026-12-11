import { ExternalLink, Loader2, Mail, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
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
import { Textarea } from "#/components/ui/textarea";
import { renderTemplate, templateValues } from "#/lib/crm/templates";
import { site } from "#/lib/site";
import { sendLeadEmailFn } from "#/server/admin-leads.functions";
import type { AdminLead } from "#/types/lead";
import { useCrm } from "./crm-context";

/** In-app customer email composer (Track 5 §4.5.0). Sends via Resend and logs to the timeline. */
export function EmailComposerDialog({
	lead,
	open,
	onOpenChange,
}: {
	lead: AdminLead;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { templates, apply } = useCrm();
	const defaultSubject = lead.vehicle
		? `Re: ${lead.vehicle.title} (${lead.vehicle.stock}) — ${site.name}`
		: `Following up on your enquiry — ${site.name}`;

	const [subject, setSubject] = useState(defaultSubject);
	const [body, setBody] = useState(
		`Hi ${lead.name.split(/\s+/)[0] || "there"},\n\nThank you for reaching out to ${site.name}. `,
	);
	const [includeVehicleCard, setIncludeVehicleCard] = useState(
		Boolean(lead.vehicle),
	);
	const [sending, setSending] = useState(false);

	const applyTemplate = (templateId: string) => {
		const tpl = templates.find((t) => t.id === templateId);
		if (!tpl) return;
		setBody(renderTemplate(tpl.body, templateValues(lead)));
	};

	const handleSend = async (e: React.FormEvent) => {
		e.preventDefault();
		setSending(true);
		try {
			const res = await sendLeadEmailFn({
				data: {
					leadId: lead.id,
					subject,
					body,
					includeVehicleCard: Boolean(lead.vehicle && includeVehicleCard),
				},
			});
			apply(res);
			toast.success(`Email sent to ${lead.email}`);
			onOpenChange(false);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not send email");
		} finally {
			setSending(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
				<form onSubmit={handleSend} className="space-y-4">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<Mail className="size-4 text-brand" />
							Email {lead.name}
						</DialogTitle>
						<DialogDescription>
							Sends a branded email directly from {site.name} and logs it on the
							timeline. Customer replies go straight to your inbox.
						</DialogDescription>
					</DialogHeader>

					<div className="grid gap-3">
						<div className="space-y-1.5">
							<Label>To</Label>
							<Input readOnly value={lead.email} className="bg-muted/50" />
						</div>

						{templates.length > 0 && (
							<div className="space-y-1.5">
								<Label htmlFor="em-tpl">Insert reply template</Label>
								<Select onValueChange={applyTemplate}>
									<SelectTrigger id="em-tpl">
										<SelectValue placeholder="Choose a template..." />
									</SelectTrigger>
									<SelectContent>
										{templates.map((t) => (
											<SelectItem key={t.id} value={t.id}>
												{t.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						)}

						<div className="space-y-1.5">
							<Label htmlFor="em-sub">Subject *</Label>
							<Input
								id="em-sub"
								required
								value={subject}
								onChange={(e) => setSubject(e.target.value)}
							/>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="em-body">Message *</Label>
							<Textarea
								id="em-body"
								required
								rows={7}
								value={body}
								onChange={(e) => setBody(e.target.value)}
							/>
						</div>

						{lead.vehicle && (
							<div className="flex items-center gap-2.5">
								<Checkbox
									id="em-veh"
									checked={includeVehicleCard}
									onCheckedChange={(c) => setIncludeVehicleCard(Boolean(c))}
								/>
								<Label htmlFor="em-veh" className="text-sm font-normal">
									Include vehicle card ({lead.vehicle.title} ·{" "}
									{lead.vehicle.stock})
								</Label>
							</div>
						)}
					</div>

					<DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center">
						<a
							href={`mailto:${lead.email}?subject=${encodeURIComponent(subject)}`}
							className="mr-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
						>
							Open in mail app instead
							<ExternalLink className="size-3" />
						</a>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={sending}>
							{sending ? (
								<Loader2 className="mr-1.5 size-4 animate-spin" />
							) : (
								<Send className="mr-1.5 size-4" />
							)}
							Send email
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
