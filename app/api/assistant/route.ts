import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { authenticate, deny, invalid, Problem, uuid, type Context } from "../../lib/assistant/access";
import { allowed, fields, pickValues, tasks, type Task } from "../../lib/assistant/catalog";
import { prepare, execute, type Plan } from "../../lib/assistant/changes";
import { chat, CloudUnavailable } from "../../lib/assistant/chat";
import { lookup } from "../../lib/assistant/lookup";

export const runtime = "nodejs";
export const maxDuration = 45;
const cache = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: cache });
const budget = new Map<string, { count: number; until: number }>();
const used = new Map<string, number>();

// Burst protection per running instance. Keep a separate project spending limit
// for distributed deployments. This map contains no prompts or retrieved data.
function limit(key: string, max: number) {
  const now = Date.now();
  if (budget.size >= 5000) for (const [k, entry] of budget) if (entry.until <= now) budget.delete(k);
  const record = budget.get(key);
  if (record && record.until > now) {
    if (++record.count > max) throw new Problem(429, "Please wait a minute before trying again.");
  } else {
    if (budget.size >= 5000) throw new Problem(429, "INAVAP AI is busy. Please try again shortly.");
    budget.set(key, { count: 1, until: now + 60000 });
  }
}

async function parse(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new Problem(415, "Use a JSON request.");
  const reader = req.body?.getReader();
  if (!reader) invalid("A request body is required.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 96000) { await reader.cancel(); throw new Problem(413, "Message too large."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj as Record<string, unknown>;
  } catch { /* generic error, never echo user input */ }
  invalid("Invalid JSON request.");
}

function signature(secret: string, ctx: Context, task: Task, plan: Plan, ticket: string) {
  return createHmac("sha256", secret).update(JSON.stringify([
    "inavap-assistant-v1", ctx.id, ctx.role, ctx.org, task, plan.targets, plan.review, ticket,
  ])).digest("base64url");
}

export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (origin && new URL(req.url).origin !== origin) deny();
    const body = await parse(req);
    const ctx = await authenticate(req);
    if (ctx.id !== body.account || ctx.role !== body.role) throw new Problem(403, "Your workspace has changed. Refresh before continuing.");
    limit(ctx.id, 40);
    if (body.mode === "chat") {
      limit(ctx.id + ":chat", 10);
      return json(await chat(ctx.role, body.messages, req));
    }
    if (body.mode !== "review" && body.mode !== "confirm") invalid("Choose a task or send a question.");
    const task = body.task;
    if (!allowed(ctx.role, task)) deny();
    const values = pickValues(ctx.role, task, body.values);
    if (!values) invalid("Check the task details and try again.");
    for (const f of tasks[task].required) if (!values[f]) invalid("Enter " + fields[f].toLowerCase() + ".");
    if (!tasks[task].write) {
      if (body.mode !== "review") invalid("This is a read-only task.");
      return json({ result: await lookup(ctx, task, values) });
    }
    const plan = await prepare(ctx, task, values);
    // A preview uses the existing production database. Never write to it.
    const key = process.env.INAVAP_AI_ACTION_KEY;
    if (process.env.VERCEL_ENV === "preview" || !key || key.length < 32) {
      if (body.mode === "confirm") deny();
      return json({ review: plan.review, preview: true });
    }
    if (body.mode === "review") {
      const ticket = randomUUID() + "." + (Date.now() + 120000);
      return json({ review: plan.review, confirmation: ticket + "." + signature(key, ctx, task, plan, ticket) });
    }
    if (typeof body.confirmation !== "string") deny();
    const [nonce, deadline, mac, ...extra] = body.confirmation.split(".");
    if (extra.length || !uuid.test(nonce) || !/^\d{13}$/.test(deadline) || !mac) deny();
    const expected = Buffer.from(signature(key, ctx, task, plan, nonce + "." + deadline));
    const actual = Buffer.from(mac);
    for (const [k, expires] of used) if (expires <= Date.now()) used.delete(k);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected) ||
        Date.now() >= Number(deadline) || used.has(nonce)) {
      throw new Problem(409, "This review is stale or already used. Check the details again.");
    }
    used.set(nonce, Number(deadline));
    await execute(plan, nonce);
    return json({ result: "Saved in INAVAP. Refresh the module to see the latest record." });
  } catch (e) {
    if (e instanceof CloudUnavailable) return json({ error: e.message, cloudUnavailable: true }, e.status);
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    return json({ error: "INAVAP could not complete that request. Check your connection and try again." }, 503);
  }
}
