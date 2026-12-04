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
	vehicleId: number | null;
	vehicle: {
		stock: string;
		vin: string;
		title: string;
		price: number;
		url: string;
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
	createdAt: string;
	updatedAt: string;
}
