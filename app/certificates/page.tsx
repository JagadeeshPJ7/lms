"use client";

import Link from "next/link";
import { Brand, platformName } from "../components/brand";
import { ListPagination } from "../components/list-pagination";
import { useApiList } from "../lib/use-api-list";

type Certificate = { id: string; certificate_number: string; issued_at: string; courses: { title: string; category: string | null; level: string | null } | null };

export default function Certificates() {
  const page = useApiList<Certificate>("certificates");
  return <main className="app-shell">
    <div className="ambient"/>
    <div className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/courses" className="btn">Courses</Link></nav>
      <section className="page-head"><div className="eyebrow">Verified learning</div><h1>My Certificates</h1><p>Certificates issued for completed {platformName} courses.</p></section>
      {page.loading ? <div className="card" role="status">Loading certificates…</div> :
        page.error ? <div className="card" role="alert"><p>{page.error}</p><button className="btn" onClick={page.retry}>Try again</button></div> :
        <>
          {page.items.length ? <div className="grid">{page.items.map(c => <article className="card" key={c.id}>
            <div className="tag">Verified Certificate</div><h2>{c.courses?.title || "Completed Course"}</h2>
            <p>{c.courses?.category || "Learning"} · {c.courses?.level || "Course"}</p>
            <p><b>{c.certificate_number}</b></p><small>Issued {new Date(c.issued_at).toLocaleDateString()}</small>
          </article>)}</div> : <div className="card">
            <h3>{page.offset ? "No more certificates" : "No certificates yet"}</h3>
            <p>{page.offset ? "Return to the previous page." : "Complete every lesson in an enrolled course to become eligible for a certificate."}</p>
            {!page.offset && <Link className="btn primary" href="/courses" style={{marginTop:16}}>Explore courses</Link>}
          </div>}
          <ListPagination {...page} label="Certificate"/>
        </>}
    </div>
  </main>;
}
