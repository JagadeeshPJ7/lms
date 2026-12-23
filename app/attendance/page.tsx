"use client";

import Link from "next/link";
import { Brand } from "../components/brand";
import { ListPagination } from "../components/list-pagination";
import { useApiList } from "../lib/use-api-list";

type AttendanceRecord = { id: string; attendance_date: string; status: string; notes: string | null; courses: { title: string } | null };

export default function Attendance() {
  const page = useApiList<AttendanceRecord>("attendance");
  return <main className="container">
    <nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
    <section className="page-head"><div className="eyebrow">Academic</div><h1>Attendance</h1><p>Review your attendance records.</p></section>
    {page.loading ? <div className="card" role="status">Loading attendance…</div> :
      page.error ? <div className="card" role="alert"><p>{page.error}</p><button className="btn" onClick={page.retry}>Try again</button></div> :
      <>
        <div className="card table-wrap">
          <table><thead><tr><th>Date</th><th>Course</th><th>Status</th><th>Notes</th></tr></thead>
            <tbody>
              {page.items.map(r => <tr key={r.id}><td>{r.attendance_date}</td><td>{r.courses?.title ?? "Course"}</td><td><span className="tag">{r.status}</span></td><td>{r.notes ?? "—"}</td></tr>)}
              {!page.items.length && <tr><td colSpan={4}>{page.offset ? "No more attendance records." : "No attendance records yet."}</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPagination {...page} label="Attendance"/>
      </>}
  </main>;
}
