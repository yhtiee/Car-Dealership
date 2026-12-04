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
	/** Type-specific answers, already formatted for display. */
	details: Record<string, string>;
	sourceUrl: string;
	landingUrl: string;
	referrer: string;
	utm: Record<string, string>;
	deviceType: string;
	internalNotes: string;
	notified: boolean;
	notifyError: string | null;
	createdAt: string;
	updatedAt: string;
}
