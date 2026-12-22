"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { Brand, platformName } from "../components/brand";

type Org = { id: string; name: string; type: string; status: string; created_at: string };
type Audit = { id: string; action: string | null; entity_type: string | null; created_at: string };

export default function SuperAdmin() {
  const [access, setAccess] = useState<"loading" | "allowed" | "denied">("loading");
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [users, setUsers] = useState(0);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [name, setName] = useState("");
  const [type, setType] = useState("institute");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    const { data: p } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (p?.role !== "super_admin") { setAccess("denied"); return; }
    const [o, u, l] = await Promise.all([
      supabase.from("organizations").select("id,name,type,status,created_at").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("audit_logs").select("id,action,entity_type,created_at").order("created_at", { ascending: false }).limit(8),
    ]);
    setOrgs(o.data ?? []);
    setUsers(u.count ?? 0);
    setAudit(l.data ?? []);
    setAccess("allowed");
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createOrg(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("organizations").insert({ name: name.trim(), type });
    setBusy(false);
    setMsg(error ? error.message : "Organization created. Link people to it from the Administration Center.");
    if (!error) { setName(""); await load(); }
  }

  async function setStatus(org: Org, status: "active" | "suspended") {
    setBusy(true);
    const { error } = await supabase.rpc("set_organization_status", { p_org: org.id, p_status: status });
    setBusy(false);
    setMsg(error ? error.message : `${org.name} is now ${status}.`);
    if (!error) await load();
  }

  if (access === "loading") return <main className="container"><p role="status" style={{ marginTop: 70 }}>Loading platform center…</p></main>;
  if (access === "denied") return <main className="container"><div className="card" style={{ marginTop: 70 }}><h2>Super Admin access required</h2><p>This workspace is restricted to platform super administrators.</p></div></main>;

  const institutes = orgs.filter((o) => o.type === "institute").length;
  const businesses = orgs.filter((o) => o.type === "business").length;
  const active = orgs.filter((o) => o.status === "active").length;
  return (
    <main className="app-shell"><div className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand /></Link><Link href="/admin" className="btn">Admin Center</Link></nav>
      <section className="page-head"><div className="eyebrow">Platform governance</div><h1>Super Admin Center.</h1><p>One view across {platformName} organizations, users and platform activity.</p></section>
      <div className="stat-grid">
        <div className="stat"><b>{orgs.length}</b><span>Organizations</span></div>
        <div className="stat"><b>{institutes}</b><span>Institutes</span></div>
        <div className="stat"><b>{businesses}</b><span>Businesses</span></div>
        <div className="stat"><b>{users}</b><span>Total users</span></div>
      </div>
      {msg && <div className="notice" role="status">{msg}</div>}
      <div className="grid" style={{ marginTop: 24 }}>
        <section className="card">
          <div className="tag">Organizations</div>
          <h3>Platform tenants</h3>
          <p>{active} active · {orgs.length - active} suspended.</p>
          {orgs.length ? <div className="stack" style={{ marginTop: 12 }}>{orgs.map((o) => (
            <div className="lesson" key={o.id}>
              <b>{o.name}</b><span>{o.type} · {o.status}</span>
              <button className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={() => setStatus(o, o.status === "active" ? "suspended" : "active")}>
                {o.status === "active" ? "Suspend" : "Reactivate"}
              </button>
            </div>
          ))}</div> : <p>No organizations yet.</p>}
        </section>
        <form className="card inline-form" onSubmit={createOrg}>
          <div className="tag">New</div>
          <h3>Add an organization</h3>
          <label htmlFor="org-name">Name</label>
          <input id="org-name" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
          <label htmlFor="org-type">Type</label>
          <select id="org-type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="institute">Institute</option>
            <option value="business">Business</option>
            <option value="platform">Platform team</option>
          </select>
          <div className="actions"><button className="btn primary" disabled={busy}>Create organization</button></div>
        </form>
        <section className="card">
          <div className="tag">Security</div>
          <h3>Audit activity</h3>
          {audit.length ? <div className="stack">{audit.map((a) => <div className="lesson" key={a.id}><b>{a.action}</b><span>{a.entity_type} · {new Date(a.created_at).toLocaleString()}</span></div>)}</div> : <p>No audit activity recorded yet.</p>}
        </section>
      </div>
      <div className="actions"><Link className="btn primary" href="/admin">People and roles</Link><Link className="btn" href="/admin/courses">Course operations</Link></div>
    </div></main>
  );
}
