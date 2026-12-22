"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { Brand } from "../../components/brand";

type Course = { id: string; title: string; description: string | null; category: string | null; level: string | null; status: string; instructor_id: string | null; organization_id: string | null };
type Person = { id: string; full_name: string | null; email: string | null; organization_id: string | null };
type Org = { id: string; name: string };

const emptyForm = { title: "", description: "", category: "", level: "Beginner", organization: "", instructor: "" };

export default function AdminCourses() {
  const [access, setAccess] = useState<"loading" | "allowed" | "denied">("loading");
  const [platform, setPlatform] = useState(false);
  const [myOrg, setMyOrg] = useState<string | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [instructors, setInstructors] = useState<Person[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    const { data: p } = await supabase.from("profiles").select("role,organization_id").eq("id", user.id).maybeSingle();
    if (!p || !["admin", "super_admin", "institute_admin"].includes(p.role)) { setAccess("denied"); return; }
    const isPlatform = p.role !== "institute_admin";
    setPlatform(isPlatform);
    setMyOrg(p.organization_id ?? null);
    let courseQuery = supabase.from("courses").select("id,title,description,category,level,status,instructor_id,organization_id").order("created_at", { ascending: false });
    let peopleQuery = supabase.from("profiles").select("id,full_name,email,organization_id").eq("role", "instructor").order("full_name");
    if (!isPlatform && p.organization_id) {
      courseQuery = courseQuery.eq("organization_id", p.organization_id);
      peopleQuery = peopleQuery.eq("organization_id", p.organization_id);
    }
    const [c, i, o] = await Promise.all([courseQuery, peopleQuery, supabase.from("organizations").select("id,name").order("name")]);
    if (c.error) setMsg(c.error.message);
    setCourses(c.data ?? []);
    setInstructors(i.data ?? []);
    setOrgs(o.data ?? []);
    setAccess("allowed");
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function update(id: string, patch: Partial<Course>, success: string) {
    setBusy(true);
    const { error } = await supabase.from("courses").update(patch).eq("id", id);
    setBusy(false);
    setMsg(error ? error.message : success);
    if (!error) await load();
  }

  async function createCourse(e: FormEvent) {
    e.preventDefault();
    const organization_id = platform ? form.organization || null : myOrg;
    if (!platform && !organization_id) { setMsg("Your account is not linked to an institute yet. Ask a platform administrator to link it."); return; }
    setBusy(true);
    const { error } = await supabase.from("courses").insert({
      title: form.title.trim(), description: form.description.trim() || null, category: form.category.trim() || null,
      level: form.level, status: "published", organization_id, instructor_id: form.instructor || null,
    });
    setBusy(false);
    setMsg(error ? error.message : "Course created.");
    if (!error) { setForm(emptyForm); await load(); }
  }

  const name = (p: Person) => p.full_name || p.email || "Unnamed instructor";
  const orgName = (id: string | null) => (id ? orgs.find((o) => o.id === id)?.name ?? "Institute" : "Everyone");

  if (access === "loading") return <main className="container"><p role="status" style={{ marginTop: 60 }}>Loading course operations…</p></main>;
  if (access === "denied") return <main className="container"><div className="card" style={{ marginTop: 60 }}><h2>Administrator access required</h2><p>Course operations are available to administrators.</p><div className="actions"><Link className="btn" href="/dashboard">Dashboard</Link></div></div></main>;

  return (
    <main className="container">
      <nav className="nav"><Link href="/admin" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Administration</div><h1>Course Management</h1><p>Create courses, choose who teaches them and keep the catalog tidy.</p></section>
      <form className="card inline-form" onSubmit={createCourse}>
        <h3>Create a course</h3>
        <label htmlFor="c-title">Course title</label>
        <input id="c-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <label htmlFor="c-description">Description</label>
        <textarea id="c-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="split">
          <div><label htmlFor="c-category">Category</label><input id="c-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
          <div><label htmlFor="c-level">Level</label><select id="c-level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></div>
          {platform && <div><label htmlFor="c-org">Who can see it</label><select id="c-org" value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })}><option value="">Everyone on the platform</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name} only</option>)}</select></div>}
          <div><label htmlFor="c-instructor">Instructor</label><select id="c-instructor" value={form.instructor} onChange={(e) => setForm({ ...form, instructor: e.target.value })}><option value="">Not assigned yet</option>{instructors.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}</select></div>
        </div>
        <div className="actions"><button className="btn primary" disabled={busy}>Create course</button></div>
      </form>
      {msg && <div className="notice" role="status">{msg}</div>}
      <div className="stack" style={{ marginTop: 20 }}>
        {!courses.length && <div className="card"><p>No courses yet.</p></div>}
        {courses.map((c) => (
          <article className="card" key={c.id}>
            <div className="tag">{c.status} · {c.level ?? "All levels"}{platform ? " · " + orgName(c.organization_id) : ""}</div>
            <h3>{c.title}</h3>
            <p>{c.description}</p>
            <label htmlFor={"i-" + c.id}>Instructor</label>
            <select id={"i-" + c.id} disabled={busy} value={c.instructor_id ?? ""} onChange={(e) => update(c.id, { instructor_id: e.target.value || null }, "Instructor updated.")}>
              <option value="">Not assigned</option>
              {instructors.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}
            </select>
            <div className="actions">
              <Link className="btn" href={"/courses/" + c.id}>Open course</Link>
              {c.status !== "archived"
                ? <button className="btn" disabled={busy} onClick={() => update(c.id, { status: "archived" }, "Course archived.")}>Archive course</button>
                : <button className="btn" disabled={busy} onClick={() => update(c.id, { status: "published" }, "Course restored.")}>Restore course</button>}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
