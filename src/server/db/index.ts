import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getServerEnv } from "#/server/env";
import * as schema from "./schema";

export type DbInstance = PostgresJsDatabase<typeof schema>;
/** The database or an open transaction: helpers can accept either. */
export type DbExecutor =
	| DbInstance
	| Parameters<Parameters<DbInstance["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as {
	__autoRoyalSql?: ReturnType<typeof postgres>;
	__autoRoyalDb?: DbInstance;
};

function isLocalDatabaseUrl(url: string): boolean {
	try {
		const { hostname } = new URL(url);
		return (
			hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
		);
	} catch {
		return false;
	}
}

export function getDb(): DbInstance {
	if (globalForDb.__autoRoyalDb) return globalForDb.__autoRoyalDb;

	const { DATABASE_URL } = getServerEnv();
	const client = postgres(DATABASE_URL, {
		// Required for Supabase Supavisor transaction pooling; safe for direct connections too.
		prepare: false,
		// Skip extra pg_type introspection round-trips on serverless cold starts.
		fetch_types: false,
		ssl: isLocalDatabaseUrl(DATABASE_URL) ? false : "require",
		// Keep serverless pools small and short-lived so frozen Vercel containers
		// do not hold half-open sockets across invocations.
		max: 3,
		idle_timeout: 5,
		max_lifetime: 60 * 5,
		connect_timeout: 8,
		keep_alive: 10,
	});
	const db = drizzle(client, { schema });
	globalForDb.__autoRoyalSql = client;
	globalForDb.__autoRoyalDb = db;
	return db;
}

const TRANSIENT_CODES = new Set([
	"ENOTFOUND",
	"EAI_AGAIN",
	"ECONNRESET",
	"ECONNREFUSED",
	"ETIMEDOUT",
	"EPIPE",
	"CONNECTION_ENDED",
	"CONNECTION_CLOSED",
	"CONNECT_TIMEOUT",
]);

function isTransientDbError(err: unknown): boolean {
	if (!err || typeof err !== "object") return false;
	const candidate = err as { code?: string; cause?: { code?: string } };
	const code = candidate.cause?.code ?? candidate.code;
	return Boolean(code && TRANSIENT_CODES.has(code));
}

export async function withDbRetry<T>(
	operation: () => Promise<T>,
	retries = 2,
): Promise<T> {
	let lastErr: unknown;
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			return await operation();
		} catch (err) {
			lastErr = err;
			if (!isTransientDbError(err) || attempt === retries) {
				const cause =
					err && typeof err === "object" && "cause" in err
						? (err as { cause?: unknown }).cause
						: undefined;
				console.error("[db] Query error:", cause ?? err);
				throw err;
			}
			await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
		}
	}
	throw lastErr;
}

export async function closeDb(): Promise<void> {
	if (globalForDb.__autoRoyalSql) {
		await globalForDb.__autoRoyalSql.end();
		globalForDb.__autoRoyalSql = undefined;
		globalForDb.__autoRoyalDb = undefined;
	}
}
