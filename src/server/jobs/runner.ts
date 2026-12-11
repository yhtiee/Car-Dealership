import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { constantTimeHexEqual, sha256 } from "#/server/auth/crypto";
import { getDb } from "#/server/db";
import { jobRunsTable } from "#/server/db/schema";
import { getServerEnv } from "#/server/env";

/**
 * Shared cron & background job runner.
 * - Verifies `Authorization: Bearer <CRON_SECRET>` in constant time.
 * - Uses Postgres advisory locks so overlapping cron triggers skip cleanly.
 * - Records every run in `job_runs` for admin observability.
 */

export function verifyCronRequest(request: Request): boolean {
	const expected = getServerEnv().CRON_SECRET.trim();
	if (!expected) return false;
	const header = request.headers.get("authorization") ?? "";
	const match = header.match(/^Bearer\s+(.+)$/i);
	if (!match) return false;
	return constantTimeHexEqual(sha256(match[1].trim()), sha256(expected));
}

/** Stable signed 32-bit lock key pair from a job name. */
function advisoryLockKeys(jobName: string): [number, number] {
	const digest = createHash("sha256").update(`ar:job:${jobName}`).digest();
	return [digest.readInt32BE(0), digest.readInt32BE(4)];
}

export type JobTrigger = "cron" | "manual";

export interface JobRunResult<T extends Record<string, unknown>> {
	status: "success" | "skipped" | "failed";
	runId?: string;
	summary?: T;
	error?: string;
}

export async function runTrackedJob<T extends Record<string, unknown>>(
	jobName: string,
	trigger: JobTrigger,
	work: () => Promise<T>,
): Promise<JobRunResult<T>> {
	const db = getDb();
	const [k1, k2] = advisoryLockKeys(jobName);
	const lockRes = await db.execute(
		sql`select pg_try_advisory_lock(${k1}, ${k2}) as locked`,
	);
	const locked = Boolean(
		(lockRes as unknown as { locked?: boolean }[])[0]?.locked,
	);
	if (!locked) {
		await db.insert(jobRunsTable).values({
			jobName,
			status: "skipped",
			trigger,
			summary: { reason: "already_running" },
			finishedAt: new Date(),
		});
		return { status: "skipped" };
	}

	const [run] = await db
		.insert(jobRunsTable)
		.values({ jobName, status: "running", trigger })
		.returning({ id: jobRunsTable.id });

	try {
		const summary = await work();
		await db
			.update(jobRunsTable)
			.set({ status: "success", summary, finishedAt: new Date() })
			.where(eq(jobRunsTable.id, run.id));
		return { status: "success", runId: run.id, summary };
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		await db
			.update(jobRunsTable)
			.set({
				status: "failed",
				error: message.slice(0, 1000),
				finishedAt: new Date(),
			})
			.where(eq(jobRunsTable.id, run.id));
		return { status: "failed", runId: run.id, error: message };
	} finally {
		await db
			.execute(sql`select pg_advisory_unlock(${k1}, ${k2})`)
			.catch(() => {});
	}
}
