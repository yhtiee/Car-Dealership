import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: resolve(process.cwd(), ".env.local"), quiet: true });

async function runMigration() {
	const url = process.env.DATABASE_URL;
	if (!url) {
		throw new Error("DATABASE_URL is not set in .env.local");
	}
	const migrationsDir = resolve(process.cwd(), "supabase/migrations");
	const files = readdirSync(migrationsDir)
		.filter((f) => f.endsWith(".sql"))
		.sort();

	const sql = postgres(url, {
		prepare: false,
		ssl:
			url.includes("localhost") || url.includes("127.0.0.1")
				? false
				: "require",
		max: 1,
	});
	try {
		for (const file of files) {
			const sqlText = readFileSync(resolve(migrationsDir, file), "utf8");
			await sql.unsafe(sqlText);
			console.info(`Applied migration ${file} successfully.`);
		}
	} finally {
		await sql.end();
	}
}

runMigration().catch((err) => {
	console.error("Migration failed:", err);
	process.exit(1);
});
