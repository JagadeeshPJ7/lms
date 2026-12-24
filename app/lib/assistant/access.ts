import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isRole, type Role } from "./catalog";

export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export function invalid(message: string): never { throw new Problem(400, message); }
export function deny(): never { throw new Problem(403, "This task is unavailable for your account."); }
export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export type Context = { db: SupabaseClient; id: string; role: Role; org: string | null; email: string };
export const platform = (role: Role) => role === "super_admin" || role === "admin";

function publishable(key: string) {
  if (key.startsWith("sb_publishable_")) return true;
  try { return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "anon"; }
  catch { return false; }
}

// Every request, including a confirmation, starts with a fresh, user-scoped client.
export async function authenticate(req: Request): Promise<Context> {
  const token = /^Bearer ([\w.~-]{1,8192})$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new Problem(401, "Sign in to use INAVAP AI.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !publishable(key)) throw new Problem(503, "Sign-in verification is unavailable.");
  const db = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      headers: { Authorization: "Bearer " + token },
      fetch: (url, init) => fetch(url, { ...init, redirect: "error", cache: "no-store",
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(10000)]) }),
    },
  });
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user || user.is_anonymous || !uuid.test(user.id)) throw new Problem(401, "Please sign in again.");
  const { data: profile, error: profileError } = await db.from("profiles")
    .select("id,role,status,organization_id").eq("id", user.id).maybeSingle();
  if (profileError || !profile || profile.id !== user.id || profile.status !== "active" || !isRole(profile.role)) deny();
  const role: Role = profile.role;
  const org = profile.organization_id;
  if (org !== null && (typeof org !== "string" || !uuid.test(org))) deny();
  if (org && !platform(role)) {
    const { data, error } = await db.from("organizations").select("id,status").eq("id", org).maybeSingle();
    if (error || !data || data.id !== org || data.status !== "active") deny();
  }
  return { db, id: user.id, role, org, email: user.email ?? "" };
}

export type Row = Record<string, any>;
type Query = PromiseLike<{ data: any; error: unknown }>;
export async function rows(query: Query): Promise<Row[]> {
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Problem(502, "INAVAP could not load the requested records. Try again.");
  return data;
}
export function one(list: Row[], label: string) {
  if (!list.length) invalid("No matching " + label + " is available to this account. Check the exact name.");
  if (list.length !== 1) invalid("More than one " + label + " matches. Use a unique name or email, or open the module.");
  return list[0];
}
export function pattern(s: string) {
  if (/[\\%*]/.test(s)) invalid("Enter the exact name without wildcard characters.");
  return s.replaceAll("_", "\\_");
}

export async function person(ctx: Context, name: string, role?: Role, ids?: string[]) {
  if (ids && !ids.length) deny();
  const column = name.includes("@") ? "email" : "full_name";
  let q = ctx.db.from("profiles").select("id,full_name,email,role,organization_id,status").ilike(column, pattern(name));
  if (role) q = q.eq("role", role);
  if (ids) q = q.in("id", ids);
  if (ctx.role === "institute_admin") {
    if (!ctx.org) deny();
    q = q.eq("organization_id", ctx.org);
  }
  const p = one(await rows(q.limit(2)), role || "account");
  if ((ids && !ids.includes(p.id)) || (role && p.role !== role) ||
    (ctx.role === "institute_admin" && p.organization_id !== ctx.org)) deny();
  return p;
}

export async function course(ctx: Context, title: string, catalog = false) {
  let q = ctx.db.from("courses").select("id,title,status,organization_id,instructor_id").ilike("title", pattern(title));
  if (ctx.role === "instructor") q = q.eq("instructor_id", ctx.id);
  if (ctx.role === "institute_admin") {
    if (!ctx.org) deny();
    q = q.eq("organization_id", ctx.org);
  }
  const c = one(await rows(q.limit(2)), "course");
  if (ctx.role === "instructor" && (c.instructor_id !== ctx.id || c.organization_id !== ctx.org)) deny();
  if (ctx.role === "institute_admin" && c.organization_id !== ctx.org) deny();
  if (ctx.role === "student") {
    if (c.status !== "published" || (c.organization_id && c.organization_id !== ctx.org)) deny();
    if (!catalog) {
      one(await rows(ctx.db.from("enrollments").select("id").eq("course_id", c.id)
        .eq("student_id", ctx.id).eq("status", "active").limit(2)), "active enrollment");
    }
  }
  return c;
}

export async function business(ctx: Context) {
  if (ctx.role !== "business" || !ctx.email) deny();
  const account = one(await rows(ctx.db.from("business_accounts").select("organization_id")
    .eq("contact_email", ctx.email).limit(2)), "business account");
  if (!account.organization_id || (ctx.org && account.organization_id !== ctx.org)) deny();
  return account.organization_id as string;
}
