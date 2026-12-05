"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Brand } from "../components/brand";

import {Resume} from "../components/resume";

const roles = ["Student", "Instructor", "Parent", "Business", "Institute administrator", "Administrator", "Super administrator"] as const;
type Role = typeof roles[number];
const sampleEmail = (role: Role) => role.toLowerCase().replaceAll(" ", ".")+"@example.invalid";
type Assignment = { id: string; title: string; answer: string; grade: number | null };
type Job = { id: string; title: string; applied: boolean; status: string };
type Sample = {
  enrolled: boolean;
  assignments: Assignment[];
  attendance: string;
  quiz: boolean;
  lesson: boolean;
  certificate: boolean;
  jobs: Job[];
};
const initial: Sample = {
  enrolled: true,
  assignments: [{ id: "brief", title: "Write a project brief", answer: "", grade: null }],
  attendance: "Unrecorded",
  quiz: false,
  lesson: false,
  certificate: false,
  jobs: [{ id: "intern", title: "Project intern", applied: false, status: "Submitted" }],
};
const storageKey = "inavap.sample.v1";

function Entry({ label, action, onSave, numeric = false }: {
  label: string; action: string; onSave: (value: string) => void; numeric?: boolean;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = String(new FormData(form).get("entry") ?? "").trim();
    if (value) { onSave(value); form.reset(); }
  }
  return <form onSubmit={submit}><label>{label}<input name="entry" required maxLength={1200}
    type={numeric ? "number" : "text"} min={numeric ? 0 : undefined} max={numeric ? 100 : undefined}/></label>
    <button className="btn" type="submit">{action}</button></form>;
}

export default function Demo() {
  const [role, setRole] = useState<Role | null>(null);
  const [sample, setSample] = useState<Sample>(initial);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setSample(JSON.parse(saved));
      const selected = sessionStorage.getItem(storageKey);
      if (roles.includes(selected as Role)) setRole(selected as Role);
    } catch { setNotice("Sample changes will last for this visit."); }
  }, []);
  function change(next: Sample, message: string) {
    setSample(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setNotice(message); }
    catch { setNotice(message + " Changes will last for this visit."); }
  }
  function select(next: Role | null) {
    setRole(next); setNotice("");
    try { if (next) sessionStorage.setItem(storageKey, next); else sessionStorage.removeItem(storageKey); }
    catch { /* The in-memory role remains available. */ }
  }
  function assignment(id: string, patch: Partial<Assignment>, message: string) {
    change({ ...sample, assignments: sample.assignments.map(a => a.id === id ? { ...a, ...patch } : a) }, message);
  }
  function job(id: string, patch: Partial<Job>, message: string) {
    change({ ...sample, jobs: sample.jobs.map(j => j.id === id ? { ...j, ...patch } : j) }, message);
  }
  const admin = role === "Administrator" || role === "Super administrator" || role === "Institute administrator";
  const graded = sample.assignments.flatMap(a => a.grade === null ? [] : [a.grade]);
  return <main className="container">
    <nav className="nav"><Link href="/" className="brand"><Brand/></Link><Link className="btn" href="/login">Account sign in</Link></nav>
    <header className="page-head"><div className="eyebrow">Local sample workspace</div><h1>{role ?? "Choose a sample role"}</h1>
      {role && <p>{sampleEmail(role)}</p>}<p>Explore with fictional records. Changes stay in this browser and carry across sample roles.</p>
      {role && <button className="btn" onClick={() => select(null)}>Switch sample role</button>}</header>
    {notice && <p role="status" className="notice">{notice}</p>}
    {!role ? <section className="grid">{roles.map(r => <button className="card btn sample-role" key={r} aria-label={r} onClick={() => select(r)}>{r}<small>{sampleEmail(r)}</small></button>)}</section> :
      <div className="stack">
      {admin && <section className="card"><h2>Course allocation</h2><p>Project Foundations · Instructor Sam Patel · Student Alex Kim</p>
        <p>{sample.enrolled ? "Alex is enrolled." : "Alex has no enrollment."}</p>
        <button className="btn" onClick={() => change({ ...sample, enrolled: !sample.enrolled }, "Course allocation updated.")}>
          {sample.enrolled ? "Remove sample enrollment" : "Assign course to Alex"}</button></section>}
      {role === "Instructor" && <>
        <section className="card"><h2>Project Foundations</h2><Entry label="New assignment title" action="Publish assignment"
          onSave={title => change({ ...sample, assignments: [...sample.assignments, { id: crypto.randomUUID(), title, answer: "", grade: null }] }, "Assignment published.")}/></section>
        {sample.enrolled && <section className="card"><h2>Attendance</h2><label>Alex Kim<select value={sample.attendance}
          onChange={e => change({ ...sample, attendance: e.target.value }, "Attendance saved.")}>
          {["Unrecorded", "Present", "Absent", "Late"].map(s => <option key={s}>{s}</option>)}</select></label></section>}
        <section className="card"><h2>Grade submissions</h2>{sample.assignments.filter(a => a.answer).length === 0 && <p>Awaiting a student submission.</p>}
          {sample.assignments.filter(a => a.answer).map(a => <article key={a.id}><h3>{a.title}</h3><p>Alex Kim · {a.answer}</p><p>Grade: {a.grade ?? "Pending"}</p>
            <Entry numeric label="Points out of 100" action="Save grade" onSave={v => assignment(a.id, { grade: Number(v) }, "Grade saved.")}/></article>)}</section></>}
      {(role === "Parent" || role === "Student") && <section className="card"><h2>{role === "Parent" ? "Alex Kim’s progress" : "My progress"}</h2>
        <p>Course: {sample.enrolled ? "Project Foundations" : "No active enrollment"}</p><p>Attendance: {sample.attendance}</p>
        <p>Graded average: {graded.length ? Math.round(graded.reduce((a,b) => a+b, 0)/graded.length) + "%" : "Awaiting grades"}</p>
        <p>Certificate: {sample.certificate ? "Issued for Project Foundations" : "Pending"}</p></section>}
      {role === "Student" && sample.enrolled && <>
        <section className="card"><h2>Project Foundations</h2><h3>Lesson 1 · Define a project</h3><p>A project brief names the intended outcome, owner and deadline.</p>
          <button className="btn" disabled={sample.lesson} onClick={() => change({ ...sample, lesson: true }, "Lesson completed.")}>{sample.lesson ? "Lesson complete" : "Complete lesson"}</button>
          <h3>Knowledge check</h3><p>Which item belongs in a project brief?</p>
          {["Intended outcome", "Office lunch menu"].map((v, i) => <button className="btn" key={v} disabled={sample.quiz} onClick={() => i === 0 ?
            change({ ...sample, quiz: true }, "Quiz passed.") : setNotice("Review the lesson and try again.")}>{v}</button>)}
          <p>{sample.quiz ? "Quiz passed" : "Quiz pending"}</p>
          {sample.lesson && sample.quiz && <button className="btn" disabled={sample.certificate} onClick={() => change({ ...sample, certificate: true }, "Certificate issued to Alex Kim.")}>{sample.certificate ? "Certificate issued" : "Claim certificate"}</button>}</section>
        {sample.assignments.map(a => <section className="card" key={a.id}><h2>{a.title}</h2>
          <p>{a.answer ? "Submitted: " + a.answer : "Awaiting submission"}</p><p>Grade: {a.grade ?? "Pending"}</p>
          {a.grade === null && <Entry label="Your answer" action="Submit assignment" onSave={answer => assignment(a.id, { answer }, "Assignment submitted.")}/>}</section>)}</>}
      {(role === "Business" || role === "Student") && <section className="card"><h2>{role === "Business" ? "Recruitment" : "Job opportunities"}</h2>
        {role === "Business" && <Entry label="Job title" action="Post job" onSave={title => change({ ...sample, jobs: [...sample.jobs, { id: crypto.randomUUID(), title, applied: false, status: "Submitted" }] }, "Job published.")}/>}
        {sample.jobs.map(j => <article key={j.id}><h3>{j.title}</h3>
          {role === "Student" ? <button className="btn" disabled={j.applied} onClick={() => job(j.id, { applied: true }, "Application submitted.")}>{j.applied ? j.status : "Apply for job"}</button> :
            j.applied ? <label>Alex Kim’s application<select value={j.status} onChange={e => job(j.id, { status: e.target.value }, "Application status updated.")}>{["Submitted","Shortlisted","Hired","Declined"].map(s => <option key={s}>{s}</option>)}</select></label> : <p>No applicants yet.</p>}</article>)}</section>}
      {role === "Student" && <details><summary>Build a sample resume</summary><Resume initial={{name:"Alex Kim",email:"alex@example.invalid",headline:"Project assistant",bio:"",education:"",experience:"",skills:"Project planning"}}/></details>}
      </div>}
  </main>;
}
