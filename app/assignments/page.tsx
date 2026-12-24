"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { Brand } from "../components/brand";
import { apiMutation } from "../lib/api-mutation";

type Submission = { id: string; student_id: string; score: number | null; feedback: string | null; submitted_at: string; submission_text: string | null };
type Assignment = { id: string; title: string | null; description: string | null; due_at: string | null; max_score: number | null; courses: { title: string } | null; submissions: Submission[] };

export default function Assignments() {
  const [rows, setRows] = useState<Assignment[]>([]);
  const [text, setText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    const enrolled = await supabase.from("enrollments").select("course_id").eq("student_id", user.id).eq("status","active");
    if(enrolled.error){setMsg("Assignments could not be loaded. Please try again.");setLoading(false);return;}
    const ids = (enrolled.data ?? []).map((e) => e.course_id);
    if (!ids.length) { setRows([]); setLoading(false); return; }
    const { data, error } = await supabase
      .from("assignments")
      .select("id,title,description,due_at,max_score,courses(title),submissions(id,student_id,score,feedback,submitted_at,submission_text)")
      .in("course_id", ids)
      .eq("submissions.student_id", user.id)
      .order("due_at", { nullsFirst: false });
    if (error) setMsg("Assignments could not be loaded. Please try again.");
    setRows((data ?? []) as unknown as Assignment[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(a: Assignment) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const answer = (text[a.id] ?? a.submissions[0]?.submission_text ?? "").trim();
    setBusy(a.id);
    const { error } = await apiMutation("submissions",a.submissions.length?"PATCH":"POST",{assignment_id:a.id,submission_text:answer});
    setBusy("");
    setMsg(error ? error.message : "Submission saved.");
    if (!error) await load();
  }

  return (
    <main className="container">
      <nav className="nav"><Link href="/dashboard" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Academic</div><h1>Assignments</h1><p>Work for the courses you are enrolled in. You can edit a submission until it is graded.</p></section>
      {msg && <div className="notice" role="status">{msg}</div>}
      <div className="stack">
        {loading && <div className="card" role="status">Loading assignments…</div>}
        {!loading && !rows.length && <div className="card"><p>No assignments yet. They appear here when you are enrolled in a course that has them.</p><div className="actions"><Link className="btn" href="/courses">Browse courses</Link></div></div>}
        {rows.map((a) => {
          const s = a.submissions[0];
          const graded = s?.score != null;
          const value = text[a.id] ?? s?.submission_text ?? "";
          const late = !!a.due_at && new Date(a.due_at).getTime() < Date.now();
          return (
            <article className="card" key={a.id}>
              <div className="tag">{a.courses?.title ?? "Course"}</div>
              <h3>{a.title}</h3>
              {a.description && <p>{a.description}</p>}
              <p className="muted">
                Due {a.due_at ? new Date(a.due_at).toLocaleString() : "anytime"}{late && !s ? " (past due)" : ""} ·{" "}
                {graded ? `Score ${s.score} / ${a.max_score ?? 100}` : s ? "Submitted, awaiting grade" : "Not submitted"}
              </p>
              {graded && s.feedback && <p><b>Feedback:</b> {s.feedback}</p>}
              {graded ? (
                <p className="muted">Your submission: {s.submission_text || "—"}</p>
              ) : (
                <>
                  <label htmlFor={"answer-" + a.id}>Your submission</label>
                  <textarea id={"answer-" + a.id} value={value} maxLength={20000} onChange={(e) => setText({ ...text, [a.id]: e.target.value })} />
                  <div className="actions">
                    <button className="btn primary" disabled={!value.trim() || busy === a.id} onClick={() => submit(a)}>
                      {busy === a.id ? "Saving…" : s ? "Update submission" : "Submit assignment"}
                    </button>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
    </main>
  );
}
