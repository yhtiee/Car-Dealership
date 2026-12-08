import {
	ArrowLeft,
	Copy,
	Mail,
	MessageSquare,
	MessagesSquare,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { renderTemplate, templateValues } from "#/lib/crm/templates";
import { site } from "#/lib/site";
import { addLeadActivityFn } from "#/server/admin-leads.functions";
import type { AdminLead, ReplyTemplate } from "#/types/lead";
import { useCrm } from "./crm-context";
import { phoneDigits } from "./shared";

/**
 * Pick a saved reply, check it, then open the phone's messaging app or the email app
 * with it filled in. Sending is logged on the timeline.
 */
export function TemplateMenu({ lead }: { lead: AdminLead }) {
	const { templates, apply } = useCrm();
	const [open, setOpen] = useState(false);
	const [picked, setPicked] = useState<ReplyTemplate | null>(null);
	const [text, setText] = useState("");

	const choose = (t: ReplyTemplate) => {
		setPicked(t);
		setText(renderTemplate(t.body, templateValues(lead)));
	};

	const log = (kind: "text" | "email") => {
		void addLeadActivityFn({
			data: {
				leadId: lead.id,
				kind,
				outcome: "sent",
				body: `Template "${picked?.name}": ${text}`,
			},
		})
			.then(apply)
			.catch(() => {});
		setOpen(false);
		setPicked(null);
	};

	const subject = lead.vehicle
		? `${lead.vehicle.title} – ${site.name}`
		: `Your enquiry – ${site.name}`;

	return (
		<Popover
			open={open}
			onOpenChange={(o) => {
				setOpen(o);
				if (!o) setPicked(null);
			}}
		>
			<PopoverTrigger asChild>
				<Button size="admin-sm" variant="outline">
					<MessagesSquare className="size-3.5" />
					Reply with template
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-80">
				{!picked ? (
					<div className="space-y-1">
						<p className="pb-1 text-xs text-muted-foreground">Choose a reply</p>
						{templates.map((t) => (
							<button
								key={t.id}
								type="button"
								onClick={() => choose(t)}
								className="block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
							>
								<span className="font-medium">{t.name}</span>
								<span className="line-clamp-1 text-xs text-muted-foreground">
									{renderTemplate(t.body, templateValues(lead))}
								</span>
							</button>
						))}
					</div>
				) : (
					<div className="space-y-2.5">
						<button
							type="button"
							onClick={() => setPicked(null)}
							className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
						>
							<ArrowLeft className="size-3" /> {picked.name}
						</button>
						<textarea
							value={text}
							onChange={(e) => setText(e.target.value)}
							rows={6}
							className="w-full rounded-md border bg-background p-2 text-sm"
							aria-label="Message"
						/>
						<div className="flex flex-wrap gap-1.5">
							<Button asChild size="admin-sm">
								<a
									href={`sms:${phoneDigits(lead.phone)}?&body=${encodeURIComponent(text)}`}
									onClick={() => log("text")}
								>
									<MessageSquare className="size-3.5" /> Text
								</a>
							</Button>
							<Button asChild size="admin-sm" variant="outline">
								<a
									href={`mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
									onClick={() => log("email")}
								>
									<Mail className="size-3.5" /> Email
								</a>
							</Button>
							<Button
								size="admin-sm"
								variant="ghost"
								onClick={async () => {
									await navigator.clipboard.writeText(text).catch(() => {});
									toast.success("Copied");
								}}
							>
								<Copy className="size-3.5" /> Copy
							</Button>
						</div>
						{!lead.smsConsent && (
							<p className="text-xs text-amber-700 dark:text-amber-300">
								They didn't tick "OK to text". Prefer a call or email.
							</p>
						)}
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}
