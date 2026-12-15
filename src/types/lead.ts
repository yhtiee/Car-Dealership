export const LEAD_STATUSES = [
	"new",
	"contacted",
	"appointment",
	"sold",
	"lost",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
	new: "New",
	contacted: "Contacted",
	appointment: "Appointment set",
	sold: "Sold",
	lost: "Lost",
};

export interface LeadDetailRow {
	label: string;
	value: string;
}

/** One block in the lead panel, e.g. "Customer's car" with its answers. */
export interface LeadDetailSection {
	title: string;
	/** Big line at the top, e.g. "2019 Audi A4". */
	headline?: string;
	rows: LeadDetailRow[];
	/** Short yes/no answers shown as chips, e.g. "Been in an accident". */
	tags: string[];
	tagsLabel?: string;
}

export interface AdminLead {
	id: string;
	reference: string;
	type: string;
	status: LeadStatus;
	name: string;
	email: string;
	phone: string;
	contactPreference: string;
	message: string;
	smsConsent: boolean;
	marketingEmailConsent?: boolean;
	marketingSmsConsent?: boolean;
	/** Set when the contact unsubscribed from marketing. */
	marketingOptedOutAt?: string | null;
	vehicleId: number | null;
	locationId?: string | null;
	assignedToUserId?: string | null;
	assignedToName?: string;
	vehicle: {
		stock: string;
		vin: string;
		title: string;
		price: number;
		url: string;
		year?: number;
		make?: string;
		model?: string;
		trim?: string;
	} | null;
	/** Type-specific answers, grouped and formatted for display. */
	details: LeadDetailSection[];
	sourceUrl: string;
	landingUrl: string;
	referrer: string;
	utm: Record<string, string>;
	deviceType: string;
	internalNotes: string;
	/** Private storage paths of customer photos; view via getLeadPhotoUrlsFn. */
	photos: string[];
	notified: boolean;
	notifyError: string | null;
	/** CRM hand-off (webhook / ADF): delivered, failed, or not configured / not attempted. */
	crm: "sent" | "failed" | "off";
	/** Raw answers (e.g. preferredDate "2026-12-12", preferredTime "10 AM – 11 AM"). */
	preferredDate: string;
	preferredTime: string;
	/** CRM fields (ISO strings, "" when unset). */
	nextFollowUpAt: string;
	followUpNote: string;
	appointmentAt: string;
	appointmentStatus: AppointmentStatus | "";
	firstContactedAt: string;
	lostReason: string;
	soldVehicleId: number | null;
	/** Same person across enquiries (email or phone match). Set by groupCustomers. */
	customerKey: string;
	/** Spam protection quarantine metadata (PRD §12.3). */
	isSpam: boolean;
	spamScore: number;
	spamReasons: string[];
	spamReviewedAt: string;
	spamReviewedBy: string;
	createdAt: string;
	updatedAt: string;
}

export const APPOINTMENT_STATUSES = [
	"scheduled",
	"showed",
	"no_show",
	"cancelled",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
	scheduled: "Scheduled",
	showed: "Showed",
	no_show: "No-show",
	cancelled: "Cancelled",
};

export const LOST_REASONS = [
	"Bought elsewhere",
	"No response",
	"Financing",
	"Price",
	"Not ready to buy",
	"Vehicle sold to someone else",
	"Other",
] as const;

export const ACTIVITY_KINDS = [
	"note",
	"call",
	"text",
	"email",
	"status",
	"appointment",
	"follow_up",
	"system",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
/** Kinds the dealer logs by hand (the rest are written automatically). */
export const CONTACT_KINDS = ["call", "text", "email"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

export const ACTIVITY_OUTCOMES = [
	"reached",
	"voicemail",
	"no_answer",
	"replied",
	"sent",
] as const;
export type ActivityOutcome = (typeof ACTIVITY_OUTCOMES)[number];
export const ACTIVITY_OUTCOME_LABELS: Record<ActivityOutcome, string> = {
	reached: "Reached",
	voicemail: "Left voicemail",
	no_answer: "No answer",
	replied: "They replied",
	sent: "Sent",
};

export interface LeadActivity {
	id: string;
	leadId: string;
	kind: ActivityKind;
	outcome: ActivityOutcome | "";
	body: string;
	actorEmail: string;
	createdAt: string;
}

export interface ReplyTemplate {
	id: string;
	name: string;
	body: string;
}
