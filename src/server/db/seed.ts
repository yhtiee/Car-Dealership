import { resolve } from "node:path";
import dotenv from "dotenv";
import { count, eq, isNotNull } from "drizzle-orm";
import { SEED_BLOG_POSTS } from "#/data/blog.seed";
import { SEED_VEHICLES } from "#/data/inventory.seed";
import { readingMinutes } from "#/lib/blog/markdown";
import { photoUrl } from "#/lib/images";
import { site } from "#/lib/site";
import {
	generateOpaqueToken,
	generateRecoveryBackupCodes,
	hashPassword,
	normaliseBackupCode,
	sha256,
} from "#/server/auth/crypto";
import { closeDb, getDb } from "#/server/db";
import {
	adminUsersTable,
	auditLogsTable,
	backupRecordsTable,
	blogPostsTable,
	locationsTable,
	vehicleEventsTable,
	vehicleMediaTable,
	vehiclePriceHistoryTable,
	vehiclesTable,
} from "#/server/db/schema";
import { isPublicCategory, type Vehicle } from "#/types/vehicle";

const DEFAULT_FEATURED_STOCKS = [
	"STK1057",
	"STK1058",
	"STK1059",
	"STK1062",
	"STK1067",
	"STK1068",
] as const;

dotenv.config({ path: resolve(process.cwd(), ".env.local"), quiet: true });

const INITIAL_OWNER_NAME = site.ownerName;
const INITIAL_OWNER_EMAIL = (
	process.env.SEED_OWNER_EMAIL || "admin@autoroyal.com"
).toLowerCase();

/** Never commit a password: use SEED_OWNER_PASSWORD, or generate one and print it once. */
function initialOwnerPassword(): { password: string; generated: boolean } {
	const fromEnv = process.env.SEED_OWNER_PASSWORD?.trim();
	if (fromEnv) {
		if (fromEnv.length < 12) {
			throw new Error("SEED_OWNER_PASSWORD must be at least 12 characters.");
		}
		return { password: fromEnv, generated: false };
	}
	return { password: generateOpaqueToken(18), generated: true };
}

function defaultDescription(v: Vehicle): string {
	const highlights = v.highlights.length ? `${v.highlights.join(", ")}. ` : "";
	return `${v.fullTitle} finished in ${v.exteriorColor} over ${v.interiorColor}. Powered by a ${v.engine} paired with ${v.transmission} (${v.drivetrain}). ${highlights}Inspected and ready for delivery at Auto Royal in Everett, WA.`;
}

async function seed() {
	const db = getDb();

	// 1. Seed initial Owner account (idempotent)
	const existingOwners = await db
		.select({ id: adminUsersTable.id })
		.from(adminUsersTable)
		.where(eq(adminUsersTable.email, INITIAL_OWNER_EMAIL))
		.limit(1);

	if (existingOwners.length === 0) {
		const backupCodes = generateRecoveryBackupCodes(5);
		const { password, generated } = initialOwnerPassword();
		await db.insert(adminUsersTable).values({
			name: INITIAL_OWNER_NAME,
			email: INITIAL_OWNER_EMAIL,
			role: "Owner",
			passwordHash: hashPassword(password),
			twoFactorEnabled: false, // Disabled by default per owner preference
			twoFactorEmail: INITIAL_OWNER_EMAIL,
			backupCodeHashes: backupCodes.map((c) => sha256(normaliseBackupCode(c))),
			sessionTimeoutMinutes: 30,
		});
		console.info(
			`Seeded owner account: ${INITIAL_OWNER_EMAIL} (Email 2FA disabled by default).`,
		);
		if (generated) {
			console.info(
				`Generated owner password (shown once, change it after first sign-in): ${password}`,
			);
		}
	} else {
		console.info(`Owner account ${INITIAL_OWNER_EMAIL} already exists.`);
	}

	// 2. Seed 42 starter vehicles only if vehicles table is empty
	const [{ value: existingVehicleCount }] = await db
		.select({ value: count() })
		.from(vehiclesTable);

	if (existingVehicleCount === 0) {
		const [primaryLoc] = await db
			.select({ id: locationsTable.id })
			.from(locationsTable)
			.limit(1);
		if (!primaryLoc) {
			throw new Error("No dealership location found; run db:migrate first.");
		}
		let inserted = 0;
		for (const v of SEED_VEHICLES) {
			const [row] = await db
				.insert(vehiclesTable)
				.values({
					locationId: primaryLoc.id,
					stock: v.stock,
					vin: v.vin,
					slug: v.slug,
					year: v.year,
					make: v.make,
					model: v.model,
					trim: v.trim,
					title: v.title,
					fullTitle: v.fullTitle,
					price: v.price,
					previousPrice: null,
					callForPrice: false,
					showPaymentEstimate: true,
					mileage: v.mileage,
					body: v.body,
					category: v.category,
					drivetrain: v.drivetrain,
					transmission: v.transmission,
					gearbox: v.gearbox,
					fuel: v.fuel,
					engine: v.engine,
					economy: v.economy,
					exteriorColor: v.exteriorColor,
					interiorColor: v.interiorColor,
					titleStatus: v.titleStatus,
					status: v.status,
					featuredOrder: (() => {
						const idx = DEFAULT_FEATURED_STOCKS.indexOf(
							v.stock as (typeof DEFAULT_FEATURED_STOCKS)[number],
						);
						if (idx !== -1) return idx + 1;
						return isPublicCategory(v.category) ? v.featuredOrder : null;
					})(),
					published: true,
					archived: false,
					description: defaultDescription(v),
					highlights: v.highlights,
					disclosures:
						v.titleStatus === "Clean" ? [] : [`${v.titleStatus} Title`],
					customDisclosure: "",
					features: v.features,
					classicVinOverride: false,
					decodedFields: [],
					acquisitionCost: Math.round(v.price * 0.78),
					acquisitionSource: "Dealer Auction",
					internalNotes: "",
					listedAt: new Date(v.listedAt),
					soldAt: v.status === "sold" ? new Date(v.listedAt) : null,
					soldPrice: v.status === "sold" ? v.price : null,
					updatedAt: new Date(v.listedAt),
				})
				.returning({ id: vehiclesTable.id });

			if (v.photos.length > 0) {
				await db.insert(vehicleMediaTable).values(
					v.photos.map((key, idx) => ({
						vehicleId: row.id,
						kind: "photo",
						photoKey: key,
						url: photoUrl(key, 1200),
						name: `${v.stock}-${idx + 1}.jpg`,
						sortOrder: idx,
						isCover: idx === 0,
					})),
				);
			}

			await db.insert(vehiclePriceHistoryTable).values({
				vehicleId: row.id,
				previousPrice: null,
				newPrice: v.price,
				changedBy: "System Seed",
				note: "Initial listing price",
				createdAt: new Date(v.listedAt),
			});

			// Seed lightweight starter engagement events so Analytics charts show real DB activity right away
			if (v.status !== "sold") {
				const nowMs = Date.now();
				const viewCount = 4 + (v.id % 7);
				const events: {
					vehicleId: number;
					eventType: string;
					createdAt: Date;
				}[] = [];
				for (let i = 0; i < viewCount; i++) {
					const daysAgo = (v.id * 3 + i * 4) % 28;
					events.push({
						vehicleId: row.id,
						eventType: "view",
						createdAt: new Date(nowMs - daysAgo * 86_400_000),
					});
				}
				if (v.id % 3 === 0) {
					events.push({
						vehicleId: row.id,
						eventType: "inquiry",
						createdAt: new Date(nowMs - ((v.id * 2) % 20) * 86_400_000),
					});
				}
				await db.insert(vehicleEventsTable).values(events);
			}

			inserted++;
		}

		await db.insert(auditLogsTable).values({
			actorEmail: "system@autoroyal.com",
			action: "vehicle_created",
			summary: `Seeded ${inserted} starter vehicles into Supabase Postgres`,
		});

		await db.insert(backupRecordsTable).values({
			type: "json_backup",
			scope: "Initial Supabase Seed",
			recordCount: inserted,
			actorEmail: "system@autoroyal.com",
			filename: "initial-seed.json",
		});

		console.info(`Seeded ${inserted} starter vehicles into Supabase.`);
	} else {
		console.info(
			`Vehicles table already has ${existingVehicleCount} rows; skipping vehicle seed.`,
		);
		const [{ value: featuredCount }] = await db
			.select({ value: count() })
			.from(vehiclesTable)
			.where(isNotNull(vehiclesTable.featuredOrder));
		if (featuredCount === 0) {
			for (let i = 0; i < DEFAULT_FEATURED_STOCKS.length; i++) {
				await db
					.update(vehiclesTable)
					.set({ featuredOrder: i + 1 })
					.where(eq(vehiclesTable.stock, DEFAULT_FEATURED_STOCKS[i]));
			}
			console.info(
				`Assigned default homepage featured order to ${DEFAULT_FEATURED_STOCKS.length} vehicles.`,
			);
		}
	}
}

/** 3. Blog articles: insert by slug, never overwrite a post edited in Admin → Blog. */
async function seedBlog() {
	const db = getDb();
	let inserted = 0;
	for (const p of SEED_BLOG_POSTS) {
		const rows = await db
			.insert(blogPostsTable)
			.values({
				slug: p.slug,
				title: p.title,
				excerpt: p.excerpt,
				contentMd: p.contentMd,
				seoTitle: p.seoTitle,
				seoDescription: p.seoDescription,
				targetKeyword: p.targetKeyword,
				category: p.category,
				tags: p.tags,
				authorName: "Auto Royal Team",
				status: "published",
				publishedAt: new Date(p.publishedAt),
				readingMinutes: readingMinutes(p.contentMd),
			})
			.onConflictDoNothing({ target: blogPostsTable.slug })
			.returning({ id: blogPostsTable.id });
		if (rows.length) inserted++;
		else console.info(`Blog post "${p.slug}" already exists, skipping.`);
	}
	console.info(`Seeded ${inserted} of ${SEED_BLOG_POSTS.length} blog posts.`);

	// Create the public blog-media bucket now so the first upload in Admin is instant.
	try {
		const { ensureBlogMediaBucket } = await import("#/server/storage");
		await ensureBlogMediaBucket();
		console.info("Blog image bucket is ready.");
	} catch (err) {
		console.warn(
			`Skipped blog image bucket setup (it will be created on first upload): ${
				err instanceof Error ? err.message : String(err)
			}`,
		);
	}
}

seed()
	.then(() => seedBlog())
	.catch((err) => {
		console.error("Seed failed:", err);
		process.exit(1);
	})
	.finally(async () => {
		await closeDb();
	});
