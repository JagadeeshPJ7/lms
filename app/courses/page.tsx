"use client";
import { supabase } from "../lib/supabase";
import { Brand, platformName } from "../components/brand";
import { useEffect, useState } from "react";
import Link from "next/link";

type Course = { id: string; title: string; description: string | null; category: string | null; level: string | null };
type CatalogResponse = { data?: Course[]; meta?: { hasMore: boolean }; error?: { message: string } };
const pageSize = 25;

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError("");
    (async () => {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionError || !session) { location.href = "/login"; return; }
        const res = await fetch("/api/v1/courses?limit=" + pageSize + "&offset=" + offset, {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!active) return;
        if (res.status === 401) { location.href = "/login"; return; }
        const result = await res.json() as CatalogResponse;
        if (!res.ok || !Array.isArray(result.data)) throw new Error(result.error?.message ?? "Unable to load courses.");
        if (!active) return;
        setCourses(result.data);
        setHasMore(result.meta?.hasMore === true);
      } catch {
        if (active) setError("Unable to load courses right now. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [offset, retry]);

  return <main className="app-shell inavap-home">
    <div className="ambient"/>
    <div className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Learning</div><h1>Courses</h1><p>Explore the courses available in {platformName}.</p></section>
      {loading ? <div className="card" role="status">Loading courses...</div> : error ?
        <div className="card" role="alert"><p>{error}</p><button className="btn" onClick={() => setRetry(n => n + 1)}>Try again</button></div> :
        <>
          <div className="grid">
            {courses.map(c => <article className="card" key={c.id}><div className="tag">{c.category ?? "Course"} · {c.level ?? "Beginner"}</div><h3>{c.title}</h3><p>{c.description ?? "Course description coming soon."}</p><Link className="btn primary" href={"/courses/" + c.id} style={{ marginTop: 18 }}>Open course</Link></article>)}
            {!courses.length && <div className="card"><h3>{offset ? "No more courses" : "No courses yet"}</h3><p>{offset ? "Go back to the previous page." : "Your instructor or administrator can add courses here."}</p></div>}
          </div>
          {(offset > 0 || hasMore) && <div aria-label="Course pages" style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 20 }}>
            <button className="btn" disabled={offset === 0} onClick={() => setOffset(n => Math.max(0, n - pageSize))}>Previous</button>
            <span>Page {offset / pageSize + 1}</span>
            <button className="btn" disabled={!hasMore} onClick={() => setOffset(n => n + pageSize)}>Next</button>
          </div>}
        </>}
    </div>
  </main>;
}
