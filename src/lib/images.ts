/**
 * Placeholder photography (Unsplash, verified 200, aspect ratios measured).
 * In production, photos come from the media pipeline/CDN (PRD IMS-20..26) and
 * the dashboard asks for 3:2 uploads so carousels never crop (PRD §6.3).
 */
export const PHOTOS = {
	rs7: { id: "1616422285623-13ff0162193c", ratio: 0.74 },
	turbos: { id: "1594502184342-2e12f877aa73", ratio: 0.8 },
	turbosRear: { id: "1611651338412-8403fa6e3599", ratio: 1.5 },
	gt3: { id: "1614162692292-7ac56d7f7f1e", ratio: 1.5 },
	mustang67: { id: "1591293836027-e05b48473b67", ratio: 1.5 },
	mach1: { id: "1584345604476-8ec5e12e42dd", ratio: 1.5 },
	sl190: { id: "1569171206684-dfb2749d96fd", ratio: 1.5 },
	g911: { id: "1588258219511-64eb629cb833", ratio: 1.5 },
	belair: { id: "1521657249896-063c0c611fe5", ratio: 1.5 },
	beetle: { id: "1511407397940-d57f68e81203", ratio: 1.33 },
	rrs: { id: "1563720223185-11003d516935", ratio: 1.5 },
	g63: { id: "1520031441872-265e4ff70366", ratio: 1.38 },
	panamera: { id: "1503376780353-7e6692767b70", ratio: 1.5 },
	cls: { id: "1485291571150-772bcfc10da5", ratio: 1.6 },
	lc500: { id: "1577496549804-8b05f1f67338", ratio: 1.5 },
	bmw7: { id: "1601362840469-51e4d8d58785", ratio: 1.5 },
	q8: { id: "1599912027806-cfec9f5944b6", ratio: 0.8 },
	spyder: { id: "1632245889029-e406faaa34cd", ratio: 0.8 },
	m5: { id: "1555215695-3004980ad54e", ratio: 1.5 },
	models: { id: "1536700503339-1e4b06520771", ratio: 1.5 },
	modely: { id: "1600661653561-629509216228", ratio: 1.5 },
	ftype: { id: "1507136566006-cfc505b114fc", ratio: 0.72 },
	sq5: { id: "1517524008697-84bbe3c3fd98", ratio: 0.8 },
	m2: { id: "1603386329225-868f9b1ee6c9", ratio: 1.5 },
	gt350: { id: "1625231334168-35067f8853ed", ratio: 0.67 },
	corolla: { id: "1623869675781-80aa31012a5a", ratio: 1.47 },
	civic: { id: "1578659258511-4a4e7dee7344", ratio: 1.78 },
	camry: { id: "1621007947382-bb3c3994e3fb", ratio: 1.5 },
	altima: { id: "1581540222194-0def2dda95b8", ratio: 1.5 },
	accent: { id: "1619767886558-efdc259cde1a", ratio: 1.5 },
	rav4: { id: "1617469767053-d3b523a0b982", ratio: 1.6 },
	tucson: { id: "1575090536203-2a6193126514", ratio: 1.5 },
	expedition: { id: "1533473359331-0135ef1b58bf", ratio: 1.5 },
	crv: { id: "1519641471654-76ce0107ad1b", ratio: 1.5 },
	tacoma: { id: "1559416523-140ddc3d238c", ratio: 1.46 },
	f150: { id: "1551830820-330a71b99659", ratio: 1.5 },
	raptor: { id: "1605893477799-b99e3b8b93fe", ratio: 1.33 },
	ramInterior: { id: "1610647752706-3bb12232b3ab", ratio: 1.25 },
	gauge: { id: "1517026575980-3e1e2dedeab4", ratio: 1.38 },
	key: { id: "1533558701576-23c65e0272fb", ratio: 0.67 },
	classics911: { id: "1534093607318-f025413f49cb", ratio: 1.5 },
} as const;

export type PhotoKey = keyof typeof PHOTOS;

/** Whole image, never cropped (fit=max). */
export function photoUrl(key: PhotoKey, width: number): string {
	return `https://images.unsplash.com/photo-${PHOTOS[key].id}?auto=format&fit=max&w=${width}&q=80`;
}

export function photoSrcSet(
	key: PhotoKey,
	widths: number[] = [480, 800, 1200, 1600],
): string {
	return widths.map((w) => `${photoUrl(key, w)} ${w}w`).join(", ");
}

export const isThreeByTwo = (key: PhotoKey | null | undefined): boolean =>
	!!key && PHOTOS[key].ratio === 1.5;

/** Home hero art direction per theme. */
export const HERO = {
	dark: {
		photo: "cls",
		alt: "Black Mercedes-Benz CLS 550 in a dark studio, its roofline traced by a single strip of light",
		caption: "In the studio",
		stock: "STK1046",
	},
	light: {
		photo: "gt3",
		alt: "White Porsche 911 GT3 parked in front of snow-covered mountains",
		caption: "On the cover",
		stock: "STK1042",
	},
} as const satisfies Record<
	string,
	{ photo: PhotoKey; alt: string; caption: string; stock: string }
>;
