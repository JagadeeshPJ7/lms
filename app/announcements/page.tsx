"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { Brand } from "../components/brand";

type Row = { id: string; title: string; message: string; created_at: string; course_id: string | null; courses: { title: string } | null };

export default function Announcements() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { location.href = "/login"; return; }
      const { data, error } = await supabase.from("announcements").select("id,title,message,created_at,course_id,courses(title)").order("created_at", { ascending: false });
      if (error) setError("Announcements could not be loaded. Please try again.");
      setRows((data ?? []) as unknown as Row[]);
      setLoading(false);
    })();
  }, []);

  return (
    <main className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Updates</div><h1>Announcements</h1><p>News for everyone, plus updates from the courses you can see.</p></section>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="stack">
        {loading && <div className="card" role="status">Loading announcements…</div>}
        {!loading && !rows.length && !error && <div className="card"><p>No announcements yet.</p></div>}
        {rows.map((a) => (
          <article className="card" key={a.id}>
            <div className="tag">{a.course_id ? a.courses?.title ?? "Course" : "Everyone"}</div>
            <h3>{a.title}</h3>
            <p>{a.message}</p>
            <small className="muted">{new Date(a.created_at).toLocaleString()}</small>
          </article>
        ))}
      </div>
    </main>
  );
}
