/**
 * Cloudflare Pages Function for every /api/v1/* route (Starborn Phase 4A).
 * Bound to the starborn-friends D1 database as DB (see wrangler.toml).
 */
import { handleApi } from "../../../server/api";
import type { Env } from "../../../server/env";

type PagesContext = { request: Request; env: Env };

export const onRequest = (context: PagesContext): Promise<Response> => handleApi(context.request, context.env);
