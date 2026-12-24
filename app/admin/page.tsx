"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { Brand } from "../components/brand";

type User = { id: string; email: string | null; full_name: string | null; role: string; created_at: string; status: string | null; organization_id: string | null };
type Org = { id: string; name: string };

const roles = ["student", "instructor", "parent", "business", "institute_admin", "admin", "super_admin"];
const label = (role: string) => role.replaceAll("_", " ");

export default function Admin() {
  const [users, setUsers] = useState<User[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [access, setAccess] = useState<"loading" | "allowed" | "denied">("loading");
  const [canEdit, setCanEdit] = useState(false);
  const [myRole, setMyRole] = useState("");
  const [myId, setMyId] = useState("");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    setMyId(user.id);
    const p = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!["admin", "super_admin", "institute_admin"].includes(p.data?.role)) { setAccess("denied"); return; }
    setCanEdit(["admin", "super_admin"].includes(p.data?.role));
    setMyRole(p.data?.role ?? "");
    const [list, o] = await Promise.all([
      supabase.from("profiles").select("id,email,full_name,role,created_at,status,organization_id").order("created_at", { ascending: false }),
      supabase.from("organizations").select("id,name").order("name"),
    ]);
    if (list.error) setMsg(list.error.message);
    setUsers(list.data ?? []);
    setOrgs(o.data ?? []);
    setAccess("allowed");
  }, []);

  useEffect(() => { void load(); }, [load]);

  const isEditable = (u: User) => canEdit && u.id !== myId && (myRole === "super_admin" || !["admin","super_admin"].includes(u.role));
  const assignableRoles = roles.filter(r => myRole === "super_admin" || !["admin","super_admin"].includes(r));
  async function change(id: string, patch: Partial<User>, success: string) {
    const target = users.find(u=>u.id===id);
    if (!target || !isEditable(target) || (patch.role && !assignableRoles.includes(patch.role))) return;
    const { data, error } = await supabase.from("profiles").update(patch).eq("id", id).select("id").maybeSingle();
    setMsg(error || !data ? "Change not authorized or the user could not be updated." : success);
    await load();
  }

  if (access === "loading") return <main className="container"><p role="status" style={{ marginTop: 70 }}>Loading administration center…</p></main>;
  if (access === "denied") {
    return (
      <main className="container"><nav className="nav"><Link href="/dashboard" className="brand"><Brand /></Link></nav>
        <div className="card" style={{ marginTop: 50 }}><h2>Restricted workspace</h2><p>Administrator access is required.</p></div></main>
    );
  }

  const q = search.trim().toLowerCase();
  const shown = users.filter((u) => !q || [u.full_name, u.email, u.role].some((v) => v?.toLowerCase().includes(q)));
  return (
    <main className="app-shell"><div className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Platform control</div><h1>Administration Center</h1><p>Manage people, their roles and which institute they belong to.</p></section>
      <div className="stat-grid">{roles.map((r) => <div className="stat" key={r}><b>{users.filter((u) => u.role === r).length}</b><span>{label(r)}</span></div>)}</div>
      <div className="actions"><Link className="btn primary" href="/admin/courses">Course operations</Link><Link className="btn" href="/instructor">Teaching workspace</Link></div>
      {myRole === "admin" && <div className="notice">Only super administrators can manage platform administrator accounts.</div>}
      {!canEdit && <div className="notice">Institute administrators can review the people in their institute. Role changes are made by platform administrators.</div>}
      {msg && <div className="notice" role="status">{msg}</div>}
      <label htmlFor="user-search">Find a person</label>
      <input id="user-search" placeholder="Name, email or role" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="card table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th>Person</th><th>Role</th><th>Institute</th><th>Status</th><th>Joined</th></tr></thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id}>
                <td><b>{u.full_name || "Unnamed user"}</b><br /><span className="muted">{u.email}</span></td>
                <td>{isEditable(u) ? (
                  <select aria-label={"Role for " + (u.full_name || u.email)} value={u.role} onChange={(e) => change(u.id, { role: e.target.value }, "Role updated.")}>
                    {assignableRoles.map((r) => <option key={r} value={r}>{label(r)}</option>)}
                  </select>
                ) : <span className="tag">{label(u.role)}</span>}</td>
                <td>{isEditable(u) ? (
                  <select aria-label={"Institute for " + (u.full_name || u.email)} value={u.organization_id ?? ""} onChange={(e) => change(u.id, { organization_id: e.target.value || null }, "Institute updated.")}>
                    <option value="">None</option>
                    {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                ) : orgs.find((o) => o.id === u.organization_id)?.name ?? "—"}</td>
                <td>{u.status || "active"}</td>
                <td>{new Date(u.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={5}>No people match your search.</td></tr>}
          </tbody>
        </table>
      </div>
    </div></main>
  );
}
