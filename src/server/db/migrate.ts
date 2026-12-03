import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });

async function runMigration() {
	const url = process.env.DATABASE_URL;
	if (!url) {
		throw new Error("DATABASE_URL is not set in .env.local");
	}
	const migrationPath = resolve(
		process.cwd(),
		"supabase/migrations/20261203000001_init_ims.sql",
	);
	const sqlText = readFileSync(migrationPath, "utf8");

	const sql = postgres(url, { prepare: false, max: 1 });
	try {
		await sql.unsafe(sqlText);
		console.info("Applied migration 20261203000001_init_ims.sql successfully.");
	} finally {
		await sql.end();
	}
}

runMigration().catch((err) => {
	console.error("Migration failed:", err);
	process.exit(1);
});
