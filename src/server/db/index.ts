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
		// Fluid Compute runs concurrent requests in one container; keep enough slots
		// for parallel serverFn calls while expiring idle sockets quickly.
		max: 10,
		idle_timeout: 10,
		max_lifetime: 60 * 5,
		connect_timeout: 8,
		keep_alive: 10,
	});
	const db = drizzle(client, { schema });
	globalForDb.__autoRoyalSql = client;
	globalForDb.__autoRoyalDb = db;
	return db;
}

/** Drop a wedged serverless pool so the next retry opens a fresh TCP connection. */
function resetDbPool(): void {
	const stale = globalForDb.__autoRoyalSql;
	globalForDb.__autoRoyalSql = undefined;
	globalForDb.__autoRoyalDb = undefined;
	if (stale) {
		void stale.end({ timeout: 1 }).catch(() => {});
	}
}

const DB_QUERY_TIMEOUT_MS = 10_000;

class DbQueryTimeoutError extends Error {
	code = "ETIMEDOUT";
	constructor(ms: number) {
		super(`Database query timed out after ${ms}ms`);
		this.name = "DbQueryTimeoutError";
	}
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	return Promise.race([
		promise.finally(() => {
			if (timer) clearTimeout(timer);
		}),
		new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new DbQueryTimeoutError(ms)), ms);
		}),
	]);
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
	"57014", // Postgres statement_timeout
]);

function isTransientDbError(err: unknown): boolean {
	if (err instanceof DbQueryTimeoutError) return true;
	if (!err || typeof err !== "object") return false;
	const candidate = err as { code?: string; cause?: { code?: string } };
	const code = candidate.cause?.code ?? candidate.code;
	return Boolean(code && TRANSIENT_CODES.has(code));
}

export async function withDbRetry<T>(
	operation: () => Promise<T>,
	retries = 1,
): Promise<T> {
	let lastErr: unknown;
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			return await withTimeout(operation(), DB_QUERY_TIMEOUT_MS);
		} catch (err) {
			lastErr = err;
			const transient = isTransientDbError(err);
			if (transient) {
				// Discard any half-open socket left behind by a frozen serverless container.
				resetDbPool();
			}
			if (!transient || attempt === retries) {
				const cause =
					err && typeof err === "object" && "cause" in err
						? (err as { cause?: unknown }).cause
						: undefined;
				console.error("[db] Query error:", cause ?? err);
				throw err;
			}
			await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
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
