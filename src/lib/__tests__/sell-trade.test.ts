import { describe, expect, it } from "vitest";
import { digitsOnly, groupThousands } from "../format";
import { LEAD_PHOTO_PATH, leadSchema, MAX_LEAD_PHOTOS } from "../leads";
import { isPublicRouteEnabled } from "../site";

const draft = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const photo = (n: number) => `leads/${draft}/mabc${n}-1a2b3c4d.jpg`;

const tradeLead = (photos: string[]) => ({
	type: "sell",
	name: "Jane Doe",
	phone: "(425) 555-0199",
	email: "jane@example.com",
	consent: true,
	customerVehicle: {
		year: "2016",
		make: "Honda",
		model: "CR-V EX",
		mileage: "81200",
		condition: "good",
		photoCount: photos.length,
		photos,
	},
});

describe("lead photo paths", () => {
	it("accepts paths we issue", () => {
		expect(LEAD_PHOTO_PATH.test(photo(1))).toBe(true);
		expect(LEAD_PHOTO_PATH.test(`leads/${draft}/mabc1-1a2b3c4d.webp`)).toBe(
			true,
		);
	});
	it("rejects anything else", () => {
		for (const bad of [
			`vehicles/${draft}/mabc1-1a2b3c4d.jpg`,
			`leads/${draft}/../x/mabc1-1a2b3c4d.jpg`,
			`leads/not-a-uuid/mabc1-1a2b3c4d.jpg`,
			`leads/${draft}/mabc1-1a2b3c4d.gif`,
			`leads/${draft}/MABC1-1A2B3C4D.jpg`,
			`https://evil.example/leads/${draft}/mabc1-1a2b3c4d.jpg`,
		]) {
			expect(LEAD_PHOTO_PATH.test(bad), bad).toBe(false);
		}
	});
	it(`allows up to ${MAX_LEAD_PHOTOS} photos on a lead`, () => {
		const ok = Array.from({ length: MAX_LEAD_PHOTOS }, (_, i) => photo(i));
		expect(leadSchema.safeParse(tradeLead(ok)).success).toBe(true);
		expect(leadSchema.safeParse(tradeLead([...ok, photo(99)])).success).toBe(
			false,
		);
	});
	it("defaults photos to an empty list", () => {
		const { photos: _p, ...vehicle } = tradeLead([]).customerVehicle;
		const r = leadSchema.safeParse({
			...tradeLead([]),
			customerVehicle: vehicle,
		});
		expect(r.success && r.data.customerVehicle?.photos).toEqual([]);
	});
});

describe("number formatting while typing", () => {
	it("keeps digits only", () => {
		expect(digitsOnly("$48,000 mi")).toBe("48000");
	});
	it("groups thousands", () => {
		expect(groupThousands("48000")).toBe("48,000");
		expect(groupThousands("1,234,567")).toBe("1,234,567");
		expect(groupThousands("007")).toBe("7");
		expect(groupThousands("")).toBe("");
		expect(groupThousands("abc")).toBe("");
	});
	it("caps very long input", () => {
		expect(groupThousands("12345678901")).toBe("123,456,789");
	});
});

describe("public routes", () => {
	it("opens the sell and trade-in pages", () => {
		expect(isPublicRouteEnabled("/sell-your-car")).toBe(true);
		expect(isPublicRouteEnabled("/trade-in")).toBe(true);
	});
});
