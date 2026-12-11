import { describe, expect, it } from "vitest";
import {
	DEFAULT_FIELD_OWNERSHIP,
	normalizeDmsCsvRows,
	planVehicleDmsMerge,
} from "../dms-sync";

describe("DMS CSV parser and field-ownership merge", () => {
	it("parses quoted DMS CSV exports and normalizes vehicle rows", () => {
		const csv = [
			"VIN,StockNumber,Year,Make,Model,Trim,Price,Mileage,Status,Description",
			'1HGCM82633A004352,STK9001,2021,BMW,X5,xDrive40i,"$42,995","31,400",Available,"Clean, one-owner SUV"',
			"BADROW,,0,Honda,Civic,,15000,50000,Available,",
		].join("\n");

		const { records, errors } = normalizeDmsCsvRows(csv);
		expect(records).toHaveLength(1);
		expect(errors).toHaveLength(1);
		expect(records[0].vin).toBe("1HGCM82633A004352");
		expect(records[0].price).toBe(42995);
		expect(records[0].mileage).toBe(31400);
		expect(records[0].description).toBe("Clean, one-owner SUV");
	});

	it("protects IMS merchandising copy and active online reservations during sync", () => {
		const incoming = normalizeDmsCsvRows(
			"VIN,Stock,Year,Make,Model,Price,Mileage,Status,Description\n1HGCM82633A004352,STK1,2021,BMW,X5,41500,32000,available,DMS generic text",
		).records[0];

		const merge = planVehicleDmsMerge(
			{
				price: 42995,
				mileage: 31400,
				status: "reserved",
				description: "Hand-written luxury dealer copy",
				acquisitionCost: 34000,
			},
			incoming,
			DEFAULT_FIELD_OWNERSHIP,
		);

		// Price and mileage update from DMS
		expect(merge.patch.price).toBe(41500);
		expect(merge.patch.previousPrice).toBe(42995);
		expect(merge.patch.mileage).toBe(32000);
		// IMS merchandising copy is preserved
		expect(merge.patch.description).toBeUndefined();
		// Active online reservation is NOT clobbered by DMS 'available'
		expect(merge.patch.status).toBeUndefined();
		expect(merge.conflict).toContain("Protected active online reservation");
	});
});
