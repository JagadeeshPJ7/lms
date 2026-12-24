"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Brand } from "../../components/brand";
import { apiMutation } from "../../lib/api-mutation";

type Course = { id: string; title: string; description: string | null; category: string | null; level: string | null; status: string; instructor_id: string | null; organization_id: string | null };
type Module = { id: string; title: string; description: string | null; sort_order: number };
type Lesson = { id: string; module_id: string | null; title: string; content: string | null; video_url: string | null; sort_order: number };
type Assignment = { id: string; title: string | null; description: string | null; due_at: string | null; max_score: number | null };
type Announcement = { id: string; title: string; message: string; created_at: string };
type Certificate = { id: string; certificate_number: string; issued_at: string };

const safeUrl = (url: string | null) => (url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null);
const field = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "").trim();

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("");
  const [canManage, setCanManage] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [missing, setMissing] = useState(false);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [enrolled, setEnrolled] = useState(false);
  const [progress, setProgress] = useState<Record<string, boolean>>({});
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [addingLessonTo, setAddingLessonTo] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    setUserId(user.id);
    const profile = await supabase.from("profiles").select("role,organization_id").eq("id", user.id).maybeSingle();
    const myRole = profile.data?.role ?? "student";
    setRole(myRole);
    const [c, m, l, a, n, e, p, cert] = await Promise.all([
      supabase.from("courses").select("id,title,description,category,level,status,instructor_id,organization_id").eq("id", id).maybeSingle(),
      supabase.from("course_modules").select("id,title,description,sort_order").eq("course_id", id).order("sort_order"),
      supabase.from("lessons").select("id,module_id,title,content,video_url,sort_order").eq("course_id", id).order("sort_order"),
      supabase.from("assignments").select("id,title,description,due_at,max_score").eq("course_id", id).order("due_at", { nullsFirst: false }),
      supabase.from("announcements").select("id,title,message,created_at").eq("course_id", id).order("created_at", { ascending: false }),
      supabase.from("enrollments").select("id").eq("course_id", id).eq("student_id", user.id).eq("status","active").maybeSingle(),
      supabase.from("lesson_progress").select("lesson_id,completed").eq("student_id", user.id),
      supabase.from("certificates").select("id,certificate_number,issued_at").eq("student_id", user.id).eq("course_id", id).maybeSingle(),
    ]);
    if (!c.data) { setMissing(true); return; }
    const found = c.data as Course;
    setCourse(found);
    setCanManage(
      ["admin", "super_admin"].includes(myRole) ||
      (myRole === "instructor" && found.instructor_id === user.id) ||
      (myRole === "institute_admin" && !!found.organization_id && found.organization_id === profile.data?.organization_id),
    );
    setModules(m.data ?? []);
    setLessons(l.data ?? []);
    setAssignments(a.data ?? []);
    setAnnouncements(n.data ?? []);
    setEnrolled(!!e.data);
    setCertificate(cert.data ?? null);
    setProgress(Object.fromEntries((p.data ?? []).map((x) => [x.lesson_id, !!x.completed])));
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, success: string) {
    setBusy(true);
    setMessage("");
    const { error } = await action();
    setBusy(false);
    setMessage(error ? error.message : success);
    if (!error) await load();
    return !error;
  }

  async function enroll() {
    await run(() => apiMutation("enrollments","POST",{ course_id: id }), "You are enrolled in this course.");
  }

  async function toggleLesson(lesson: Lesson) {
    const completed = !progress[lesson.id];
    const { error } = await supabase.from("lesson_progress").upsert(
      { student_id: userId, lesson_id: lesson.id, completed, completed_at: completed ? new Date().toISOString() : null },
      { onConflict: "student_id,lesson_id" },
    );
    if (error) setMessage(error.message);
    else setProgress({ ...progress, [lesson.id]: completed });
  }

  async function claimCertificate() {
    setBusy(true);
    const { error } = await supabase.rpc("issue_course_certificate", { p_student: userId, p_course: id });
    setBusy(false);
    setMessage(error ? error.message : "Certificate issued. Well done!");
    if (!error) await load();
  }

  async function addModule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const ok = await run(() => supabase.from("course_modules").insert({
      course_id: id, title: field(form, "title"), description: field(form, "description") || null, sort_order: modules.length + 1,
    }), "Module added.");
    if (ok) form.reset();
  }

  async function addLesson(e: FormEvent<HTMLFormElement>, moduleId: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const video = field(form, "video");
    if (video && !safeUrl(video)) { setMessage("Video links must start with https:// or http://."); return; }
    const ok = await run(() => supabase.from("lessons").insert({
      course_id: id, module_id: moduleId, title: field(form, "title"), content: field(form, "content") || null,
      video_url: video || null, sort_order: lessons.filter((l) => l.module_id === moduleId).length + 1,
    }), "Lesson added.");
    if (ok) { form.reset(); setAddingLessonTo(null); setOpen(moduleId); }
  }

  async function addAssignment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const due = field(form, "due");
    const max = Number(field(form, "max") || 100);
    if (!(max > 0)) { setMessage("Maximum score must be more than zero."); return; }
    const ok = await run(() => apiMutation("assignments","POST",{
      course_id: id, title: field(form, "title"), description: field(form, "description") || null,
      due_at: due ? new Date(due).toISOString() : null, max_score: max,
    }), "Assignment published.");
    if (ok) form.reset();
  }

  async function postAnnouncement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const ok = await run(() => supabase.from("announcements").insert({
      course_id: id, title: field(form, "title"), message: field(form, "message"), created_by: userId,
    }), "Announcement posted.");
    if (ok) form.reset();
  }

  if (missing) {
    return (
      <main className="container"><nav className="nav"><Link href="/courses" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
        <div className="card"><h2>Course not available</h2><p>This course does not exist or is not shared with your account.</p><div className="actions"><Link className="btn" href="/courses">All courses</Link></div></div>
      </main>
    );
  }
  if (!course) {
    return <main className="container" style={{ paddingTop: 70 }}><div className="card" role="status">Loading course…</div></main>;
  }

  const isStudent = role === "student";
  const total = lessons.length;
  const done = lessons.filter((l) => progress[l.id]).length;
  const complete = total > 0 && done === total;

  return (
    <main className="app-shell">
      <div className="container">
        <nav className="nav"><Link href="/courses" className="brand"><Brand /></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>
        <section className="page-head">
          <div className="eyebrow">{course.category ?? "Course"} · {course.level ?? "All levels"}{course.status === "archived" ? " · Archived" : ""}</div>
          <h1>{course.title}</h1>
          <p>{course.description}</p>
          <div className="actions">
            {isStudent && !enrolled && course.status === "published" && <button className="btn primary" disabled={busy} onClick={enroll}>Enroll in course</button>}
            {isStudent && enrolled && <span className="tag">{done}/{total} lessons complete</span>}
            {isStudent && enrolled && complete && !certificate && <button className="btn primary" onClick={claimCertificate} disabled={busy}>{busy ? "Issuing…" : "Claim my certificate"}</button>}
            {certificate && <Link className="btn" href="/certificates">Certificate {certificate.certificate_number} →</Link>}
            {(canManage || (isStudent && enrolled)) && <Link className="btn primary" href={"/courses/"+id+"/quizzes"}>Course quizzes</Link>}
            {canManage && <><Link className="btn" href="/instructor/attendance">Attendance</Link><Link className="btn" href="/instructor/grades">Grading</Link></>}
          </div>
          {message && <p className="notice" role="status">{message}</p>}
        </section>

        <section className="stack" aria-label="Course content">
          <div className="section-title"><h2>Lessons</h2></div>
          {!modules.length && <div className="card"><p>{canManage ? "Add the first module below to start building this course." : "Lessons will appear here once the instructor adds them."}</p></div>}
          {modules.map((m) => {
            const moduleLessons = lessons.filter((l) => l.module_id === m.id);
            return (
              <article className="card" key={m.id}>
                <button className="module-button" aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}>
                  <span><b>{m.title}</b><small>{m.description}</small></span>
                  <span aria-hidden="true">{open === m.id ? "−" : "+"}</span>
                </button>
                {open === m.id && (
                  <div className="lesson-list">
                    {!moduleLessons.length && <p>No lessons in this module yet.</p>}
                    {moduleLessons.map((l) => {
                      const video = safeUrl(l.video_url);
                      return (
                        <div className="lesson lesson-row" key={l.id}>
                          <div>
                            <b>{l.title}</b>
                            {l.content && <p>{l.content}</p>}
                            {video && <p><a className="text-link" href={video} target="_blank" rel="noreferrer">Watch the video ↗</a></p>}
                          </div>
                          {isStudent && enrolled && (
                            <button className={"btn " + (progress[l.id] ? "done" : "")} onClick={() => toggleLesson(l)}>
                              {progress[l.id] ? "Completed ✓" : "Mark complete"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {canManage && (addingLessonTo === m.id ? (
                      <form className="inline-form" onSubmit={(e) => addLesson(e, m.id)}>
                        <label htmlFor={"lt-" + m.id}>Lesson title</label>
                        <input id={"lt-" + m.id} name="title" required maxLength={200} />
                        <label htmlFor={"lc-" + m.id}>Lesson content</label>
                        <textarea id={"lc-" + m.id} name="content" maxLength={20000} />
                        <label htmlFor={"lv-" + m.id}>Video link (optional)</label>
                        <input id={"lv-" + m.id} name="video" type="url" placeholder="https://" />
                        <div className="actions"><button className="btn primary" disabled={busy}>Add lesson</button><button type="button" className="btn" onClick={() => setAddingLessonTo(null)}>Cancel</button></div>
                      </form>
                    ) : (
                      <div className="actions"><button className="btn" onClick={() => setAddingLessonTo(m.id)}>+ Add lesson</button></div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
          {canManage && (
            <form className="card inline-form" onSubmit={addModule}>
              <h3>Add a module</h3>
              <label htmlFor="module-title">Module title</label>
              <input id="module-title" name="title" required maxLength={200} />
              <label htmlFor="module-description">Short description (optional)</label>
              <input id="module-description" name="description" maxLength={500} />
              <div className="actions"><button className="btn primary" disabled={busy}>Add module</button></div>
            </form>
          )}
        </section>

        <section className="stack" aria-label="Assignments">
          <div className="section-title"><h2>Assignments</h2>{isStudent && enrolled && assignments.length > 0 && <Link className="btn" href="/assignments">Submit work →</Link>}</div>
          {!assignments.length && <div className="card"><p>No assignments yet.</p></div>}
          {assignments.map((a) => (
            <article className="card" key={a.id}>
              <h3>{a.title}</h3>
              {a.description && <p>{a.description}</p>}
              <p className="muted">Due {a.due_at ? new Date(a.due_at).toLocaleString() : "anytime"} · Out of {a.max_score ?? 100} points</p>
            </article>
          ))}
          {canManage && course.status === "published" && (
            <form className="card inline-form" onSubmit={addAssignment}>
              <h3>New assignment</h3>
              <label htmlFor="a-title">Title</label>
              <input id="a-title" name="title" required maxLength={200} />
              <label htmlFor="a-description">Instructions</label>
              <textarea id="a-description" name="description" maxLength={20000} />
              <div className="split">
                <div><label htmlFor="a-due">Due (optional)</label><input id="a-due" name="due" type="datetime-local" /></div>
                <div><label htmlFor="a-max">Maximum score</label><input id="a-max" name="max" type="number" min={1} max={100000} defaultValue={100} /></div>
              </div>
              <div className="actions"><button className="btn primary" disabled={busy}>Publish assignment</button></div>
            </form>
          )}
        </section>

        <section className="stack" aria-label="Announcements">
          <div className="section-title"><h2>Announcements</h2></div>
          {!announcements.length && <div className="card"><p>No announcements for this course.</p></div>}
          {announcements.map((n) => (
            <article className="card" key={n.id}>
              <h3>{n.title}</h3>
              <p>{n.message}</p>
              <small className="muted">{new Date(n.created_at).toLocaleString()}</small>
            </article>
          ))}
          {canManage && (
            <form className="card inline-form" onSubmit={postAnnouncement}>
              <h3>Post an announcement</h3>
              <label htmlFor="n-title">Title</label>
              <input id="n-title" name="title" required maxLength={200} />
              <label htmlFor="n-message">Message</label>
              <textarea id="n-message" name="message" required maxLength={5000} />
              <div className="actions"><button className="btn primary" disabled={busy}>Post to this course</button></div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
