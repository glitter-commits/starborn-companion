/**
 * Starborn scheduled cleanup Worker (PHASE-4-SPEC.md section 5.6).
 * Pages Functions cannot run Cron Triggers, so this tiny Worker is bound to the same
 * starborn-friends D1 database and runs the 12-month inactivity cleanup once a day.
 */
import { runCleanup } from "../../server/cleanup";
import type { D1Database } from "../../server/env";

type CleanupEnv = { DB: D1Database };
type ScheduledEvent = { scheduledTime: number };
type ExecutionContext = { waitUntil(promise: Promise<unknown>): void };

export default {
  async scheduled(event: ScheduledEvent, env: CleanupEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCleanup(env.DB, new Date(event.scheduledTime)));
  },
  async fetch(): Promise<Response> {
    return new Response(null, { status: 404 });
  },
};
