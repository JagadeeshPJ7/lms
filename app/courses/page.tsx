"use client";

import Link from "next/link";
import { Brand, platformName } from "../components/brand";
import { ListPagination } from "../components/list-pagination";
import { useApiList } from "../lib/use-api-list";

type Course = { id: string; title: string; description: string | null; category: string | null; level: string | null };

export default function CoursesPage() {
  const page = useApiList<Course>("courses");
  return <main className="app-shell inavap-home">
    <div className="ambient"/>
    <div className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Learning</div><h1>Courses</h1><p>Explore the courses available in {platformName}.</p></section>
      {page.loading ? <div className="card" role="status">Loading courses...</div> : page.error ?
        <div className="card" role="alert"><p>{page.error}</p><button className="btn" onClick={page.retry}>Try again</button></div> :
        <>
          <div className="grid">
            {page.items.map(c => <article className="card" key={c.id}><div className="tag">{c.category ?? "Course"} · {c.level ?? "Beginner"}</div><h3>{c.title}</h3><p>{c.description ?? "Course description coming soon."}</p><Link className="btn primary" href={"/courses/" + c.id} style={{ marginTop: 18 }}>Open course</Link></article>)}
            {!page.items.length && <div className="card"><h3>{page.offset ? "No more courses" : "No courses yet"}</h3><p>{page.offset ? "Go back to the previous page." : "Your instructor or administrator can add courses here."}</p></div>}
          </div>
          <ListPagination {...page} label="Course"/>
        </>}
    </div>
  </main>;
}
