"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { Brand } from "../../components/brand";

type Row = {
  id: string; student_id: string; submission_text: string | null; score: number | null; feedback: string | null; submitted_at: string;
  assignments: { title: string | null; max_score: number | null; courses: { title: string } | null } | null;
  profiles: { full_name: string | null; email: string | null } | null;
};

export default function Grades() {
  const [rows, setRows] = useState<Row[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [access, setAccess] = useState<"loading" | "allowed" | "denied">("loading");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    const { data: p } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!["admin", "super_admin", "institute_admin", "instructor"].includes(p?.role)) { setAccess("denied"); return; }
    const { data, error } = await supabase
      .from("submissions")
      .select("id,student_id,submission_text,score,feedback,submitted_at,assignments(title,max_score,courses(title)),profiles:student_id(full_name,email)")
      .order("submitted_at", { ascending: false });
    if (error) setMsg(error.message);
    const list = (data ?? []) as unknown as Row[];
    list.sort((a, b) => Number(a.score != null) - Number(b.score != null));
    setRows(list);
    setAccess("allowed");
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function grade(r: Row) {
    const max = Number(r.assignments?.max_score ?? 100);
    const raw = (scores[r.id] ?? (r.score != null ? String(r.score) : "")).trim();
    const value = Number(raw);
    if (!raw || !Number.isFinite(value) || value < 0 || value > max) {
      setMsg(`Enter a score between 0 and ${max}.`);
      return;
    }
    setBusy(r.id);
    const { error } = await supabase.from("submissions").update({ score: value, feedback: (feedback[r.id] ?? r.feedback ?? "").trim() || null }).eq("id", r.id);
    setBusy("");
    setMsg(error ? error.message : "Grade saved.");
    if (!error) await load();
  }

  if (access === "denied") return <main className="container"><div className="card" style={{ marginTop: 60 }}><h2>Instructor access required</h2><p>Grading is available to instructors and administrators.</p></div></main>;

  return (
    <main className="container">
      <nav className="nav"><Link href="/instructor" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
      <section className="page-head"><div className="eyebrow">Instructor</div><h1>Grading</h1><p>Review submissions for your courses and record scores and feedback. Ungraded work is listed first.</p></section>
      {msg && <div className="notice" role="status">{msg}</div>}
      <div className="stack">
        {access === "loading" && <div className="card" role="status">Loading submissions…</div>}
        {access === "allowed" && !rows.length && <div className="card"><p>No submissions yet.</p></div>}
        {rows.map((r) => (
          <article className="card" key={r.id}>
            <div className="tag">{r.assignments?.courses?.title ?? "Course"}{r.score != null ? " · Graded" : " · Needs grading"}</div>
            <h3>{r.assignments?.title}</h3>
            <p><b>Student:</b> {r.profiles?.full_name || r.profiles?.email || "Student " + r.student_id.slice(0, 8)}</p>
            <p className="muted">Submitted {new Date(r.submitted_at).toLocaleString()}</p>
            <p style={{ whiteSpace: "pre-line", marginTop: 8 }}>{r.submission_text || "No text submitted."}</p>
            <div className="split">
              <div>
                <label htmlFor={"score-" + r.id}>Score (out of {r.assignments?.max_score ?? 100})</label>
                <input id={"score-" + r.id} type="number" min={0} max={r.assignments?.max_score ?? 100} value={scores[r.id] ?? (r.score ?? "")} onChange={(e) => setScores({ ...scores, [r.id]: e.target.value })} />
              </div>
            </div>
            <label htmlFor={"feedback-" + r.id}>Feedback</label>
            <textarea id={"feedback-" + r.id} value={feedback[r.id] ?? r.feedback ?? ""} onChange={(e) => setFeedback({ ...feedback, [r.id]: e.target.value })} />
            <div className="actions"><button className="btn primary" disabled={busy === r.id} onClick={() => grade(r)}>{busy === r.id ? "Saving…" : "Save grade"}</button></div>
          </article>
        ))}
      </div>
    </main>
  );
}
