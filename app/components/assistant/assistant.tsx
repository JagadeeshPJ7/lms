"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";
import { allowed, available, fields, isRole, maxLength, options, taskFields, tasks, type Field, type Role, type Task, type Values } from "../../lib/assistant/catalog";
import { findGuides } from "../../lib/assistant/guide";
import { maxNotes, studyNotes, type Point } from "../../lib/assistant/study";
import { deviceAnswer, deviceReady, localRequest } from "../../lib/assistant/local";
import type { Message } from "../../lib/assistant/chat";
import styles from "./assistant.module.css";

type Props = { account: { id: string; role: string; cloudChat: boolean }; roleLabel: string;
  items: { label: string; href: string }[]; onOpen: () => void };
type Reply = { text?: string; task?: Task; values?: Values; error?: string; cloudUnavailable?: boolean; review?: string;
  confirmation?: string; preview?: boolean; result?: string };
type Panel = "Chat" | "Tasks" | "Study";
const localSamples: Record<Role,string> = {
  student: "Show my grades", parent: "Check my child’s attendance", instructor: "Record attendance",
  institute_admin: "Show people and roles", admin: "Create a course", super_admin: "Show recent activity", business: "Show applications",
};
const suggestions: Record<Role, [string, Task]> = {
  student: ["Explain black holes with an everyday example.", "deadlines"],
  instructor: ["Draft a five-question quiz on photosynthesis with an answer key.", "addAssignment"],
  parent: ["How can I help my child build a study habit?", "progress"],
  institute_admin: ["Draft a welcome message for new families.", "linkFamily"],
  admin: ["Make a checklist for launching a new course.", "people"],
  super_admin: ["Draft a plan for onboarding a new institute.", "organizations"],
  business: ["Write an inclusive job description for a junior developer.", "jobs"],
};
function Spark() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
    <path d="M10 3.5C11.7 10 12 10.3 18.5 12 12 13.7 11.7 14 10 20.5 8.3 14 8 13.7 1.5 12 8 10.3 8.3 10 10 3.5ZM19 0l1.2 3.8L24 5l-3.8 1.2L19 10l-1.2-3.8L14 5l3.8-1.2ZM19 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>
  </svg>;
}
function Study() {
  const [notes, setNotes] = useState("");
  const [points, setPoints] = useState<Point[] | null>(null);
  return <section className={styles.section}>
    <h2>Practice from your notes</h2>
    <p>Paste a few sentences to make up to five practice cards. Your notes stay on this device.</p>
    <textarea aria-label="Study notes" className={styles.notes} maxLength={maxNotes} rows={6} placeholder="Paste your notes here…"
      value={notes} onChange={e => { setNotes(e.target.value); setPoints(null); }} />
    <button type="button" className={styles.primary} disabled={!notes.trim()} onClick={() => setPoints(studyNotes(notes))}>Make practice cards</button>
    {points?.length === 0 && <p role="status">Try a few complete sentences with more detail.</p>}
    {points?.map(p => <div className={styles.card} key={p.source}>
      <small>Sentence {p.source}</small><p>{p.question}</p>
      <details><summary>Reveal answer</summary><p><b>{p.answer}</b> · {p.sentence}</p></details>
    </div>)}
  </section>;
}

function TaskMenu({ role, items, choose }: { role: Role; items: Props["items"]; choose: (task: Task) => void }) {
  const [search, setSearch] = useState("");
  const guides = search.trim() ? findGuides(items, search) : [];
  const matches = available(role).filter(t => tasks[t].title.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className={styles.section}>
    <h2>What would you like to do?</h2>
    <p>Tasks use your INAVAP permissions. Form entries and results stay out of AI chat.</p>
    <input type="search" aria-label="Search tasks" placeholder="Search tasks and help" value={search} onChange={e => setSearch(e.target.value)}/>
    {guides.map(g => <div key={g.href} className={styles.card}><b>{g.label}</b><p>{g.answer}</p><a href={g.href}>Open {g.label} ↗</a></div>)}
    {(!matches.length && !guides.length) && <p>No matching tasks. Try a shorter search.</p>}
    {[false,true].map(write => {
      const group = matches.filter(t => tasks[t].write === write);
      return !!group.length && <div key={String(write)} className={styles.group}>
        <h3>{write ? "Prepare a change" : "Look up records"}</h3>
        {group.map(task => <button type="button" key={task} className={styles.option} onClick={() => choose(task)}>
          {tasks[task].title}<span aria-hidden="true">→</span></button>)}
      </div>;
    })}
  </section>;
}
function Input({ field, role, required, value, set }: { field: Field; role: Role; required: boolean; value: string; set: (s: string) => void }) {
  const values = options(role, field);
  const due = field === "due";
  const number = field === "score" || field === "maxScore";
  const props = { value, required, onChange: (e: { target: { value: string } }) => set(e.target.value) };
  return <label>{fields[field]}{!required && <span> (optional)</span>}
    {values ? <select {...props}><option value="">Select…</option>{values.map(opt => <option key={opt} value={opt}>{opt.replaceAll("_"," ")}</option>)}</select> :
      maxLength(field) > 250 ? <textarea rows={4} {...props} maxLength={maxLength(field)}/> :
      <input {...props} maxLength={maxLength(field)} type={field === "date" ? "date" : due ? "datetime-local" : number ? "number" : "text"}
        min={number ? 0 : undefined} step={number ? "0.01" : undefined}/>}
  </label>;
}

export function Assistant({ account, roleLabel, items, onOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const conversation = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [panel, setPanel] = useState<Panel>("Chat");
  const [history, setHistory] = useState<(Message & { href?:string; label?:string; localOnly?: boolean })[]>([]);
  const [device, setDevice] = useState(false);
  const [cloud, setCloud] = useState(account.cloudChat);
  const general = cloud || device;
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [task, setTask] = useState<Task | null>(null);
  const [values, setValues] = useState<Values>({});
  const [review, setReview] = useState<Reply | null>(null);
  const [result, setResult] = useState("");
  const role = account.role;
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (conversation.current) conversation.current.scrollTop = conversation.current.scrollHeight;
  }, [history, sending, panel, error]);
  if (!isRole(role)) return null;
  const [example, quick] = suggestions[role];
  const sample = general ? example : localSamples[role];

  async function request(body: { mode: string; [key:string]: unknown }, signal: AbortSignal): Promise<Reply> {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session || data.session.user.id !== account.id) throw new Error("Sign in again to continue.");
    const response = await fetch("/api/assistant", {
      method: "POST", cache: "no-store", signal, redirect: "error",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token },
      body: JSON.stringify({ ...body, account: account.id, role }),
    });
    const dataOut: Reply = await response.json().catch(() => ({}));
    if (body.mode === "chat" && response.status === 503 && dataOut.cloudUnavailable === true) return dataOut;
    if (!response.ok) throw new Error(dataOut.error || "INAVAP could not complete that request.");
    return dataOut;
  }
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError("");
    try { await work(controller.signal); }
    catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); setSending(""); }
    }
  }
  function resetTask() { setTask(null); setResult(""); setValues({}); setReview(null); setError(""); }
  function newChat() {
    setHistory([]); setCloud(account.cloudChat); setQuestion(""); setPanel("Chat"); resetTask();
    requestAnimationFrame(() => composer.current?.focus());
  }
  async function openTask(id: Task, initial: Values = {}, signal?: AbortSignal) {
    if (!isRole(role) || !allowed(role, id)) return;
    resetTask(); setPanel("Tasks"); setTask(id);
    const local = { ...initial };
    if (local.due && Number.isFinite(Date.parse(local.due))) {
      const when = new Date(local.due);
      local.due = new Date(+when - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    setValues(local);
    if (!tasks[id].write && tasks[id].required.every(k => initial[k])) {
      const lookup = async (signal: AbortSignal) => {
        const reply = await request({ mode: "review", task: id, values: initial }, signal);
        setResult(reply.result || "No records found.");
      };
      if (signal) await lookup(signal);
      else await run(lookup);
    }
  }
  function ask(e: FormEvent) {
    e.preventDefault();
    const prompt = question.trim();
    if (!prompt || busy || !isRole(role)) return;
    void run(async signal => {
      setSending(prompt);
      const local = localRequest(role, items, prompt);
      const turn = { role: "user" as const, content: prompt, localOnly: !!local };
      const next: Message[] = [...history.filter(m => !m.localOnly).slice(-8), turn];
      while (next.reduce((n, m) => n + m.content.length, 0) > 20000) next.splice(0, 2);
      const messages = next.map(({role,content}) => ({role, content}));
      let reply: Reply;
      if (local) reply = local;
      else if (!cloud) reply = { text: await deviceAnswer(messages, signal) };
      else {
        reply = await request({ mode: "chat", messages }, signal);
        if (signal.aborted) return;
        if (reply.cloudUnavailable) {
          // Stay on this device until New chat clears the local conversation.
          setCloud(false);
          const ready = await deviceReady();
          if (signal.aborted) return;
          setDevice(ready);
          if (!ready) throw new Error(reply.error);
          reply = { text: await deviceAnswer(messages, signal) };
        }
      }
      if (signal.aborted) return;
      setQuestion("");
      if (reply.task && isRole(role) && allowed(role, reply.task)) {
        setHistory([...history.slice(-98), { ...turn, localOnly: true }, { role: "assistant", content: "Opened in Tasks · " + tasks[reply.task].title, localOnly: true }]);
        await openTask(reply.task, reply.values, signal);
      } else if (reply.text) {
        setHistory([...history.slice(-98), turn, { role: "assistant", content: reply.text, href: local?.href, label: local?.label, localOnly: !!local }]);
        requestAnimationFrame(() => composer.current?.focus());
      } else throw new Error("I couldn’t process that. Please try again.");
    });
  }
  function perform(confirm: boolean) {
    if (!task || busy || (confirm && !review?.confirmation)) return;
    void run(async signal => {
      const payload = { ...values };
      if (payload.due) payload.due = new Date(payload.due).toISOString();
      setResult("");
      const reply = await request({ task, values: payload, mode: confirm ? "confirm" : "review",
        confirmation: confirm ? review?.confirmation : undefined }, signal);
      setReview(reply.review ? reply : null);
      setResult(reply.result || "");
    });
  }

  return <>
    <button type="button" aria-label="Open INAVAP AI" aria-haspopup="dialog" className={styles.launcher}
      onClick={() => { onOpen(); if (!cloud) void deviceReady().then(setDevice); dialog.current?.showModal(); }}><Spark/><span>Ask AI</span></button>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby="inavap-ai-title"
      onClose={() => { resetTask(); setPanel("Chat"); }}
      onCancel={e => { if (busy && panel === "Tasks") e.preventDefault(); }}
      onClick={e => { if (e.target === dialog.current && !busy) dialog.current?.close(); }}>
      <div className={styles.shell}>
        <div className={styles.top}>
          <span className={styles.mark}><Spark/></span>
          <div><strong id="inavap-ai-title">INAVAP AI</strong><small>{roleLabel}</small></div>
          <button type="button" className={styles.link} disabled={busy} onClick={newChat}>New chat</button>
          <button type="button" className={styles.close} aria-label="Close assistant" disabled={busy && panel === "Tasks"}
            onClick={() => { pending.current?.abort(); dialog.current?.close(); }}>×</button>
        </div>
        <div className={styles.tabs} role="group" aria-label="Assistant tools">
          {(["Chat", "Tasks", "Study"] as const).map(name => <button type="button" key={name}
            aria-pressed={panel === name} disabled={busy} onClick={() => { setPanel(name); setError(""); }}>{name}</button>)}
        </div>
        {panel === "Chat" && <>
          <div className={styles.scroll} ref={conversation}>
            {!history.length && !sending && <section className={styles.welcome}>
              <span className={styles.star}><Spark/></span>
              <h2>{general ? "What’s on your mind?" : "How can I help?"}</h2>
              <p>{general ? "Explore any topic or get something done in your workspace." : "Check a record, prepare a change or find your way around INAVAP."}</p>
              <button type="button" className={styles.suggest} onClick={() => {setQuestion(sample); composer.current?.focus();}}>
                <small>{general ? "Ask a question" : "Try a request"}</small>{sample}</button>
              <button type="button" className={styles.suggest} onClick={() => void openTask(quick)}>
                <small>In your workspace</small>{tasks[quick].title} →</button>
              <button type="button" className={styles.suggest} onClick={() => setPanel("Study")}>
                <small>Study on this device</small>Turn notes into practice cards →</button>
            </section>}
            <div role="log" aria-label="Chat messages" aria-live="polite">
              {history.map((m,i) => <div key={i} className={m.role === "user" ? styles.bubble : styles.answer}>
                {m.role === "assistant" && <b><Spark/> INAVAP AI</b>}{m.content}{m.href && <p><a href={m.href}>Open {m.label} ↗</a></p>}</div>)}
              {sending && <><div className={styles.bubble}>{sending}</div><p role="status">Thinking…</p></>}
            </div>
            {error && <p role="alert" className={styles.error}>{error}</p>}
          </div>
          <form className={styles.composer} onSubmit={ask}>
            <div><textarea ref={composer} rows={2} maxLength={4000} value={sending ? "" : question}
              placeholder={general ? "Ask anything or request a task…" : "Ask about your workspace…"} aria-label="Message INAVAP AI" disabled={busy}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}/>
              {busy ? <button type="button" aria-label="Stop answering" onClick={() => pending.current?.abort()}>■</button> :
                <button type="submit" aria-label="Send message" disabled={!question.trim()}>↑</button>}
            </div>
            <small>{cloud ? "Chat sends your text and role to an AI provider. Use Tasks for private details. Check important answers."
              : account.cloudChat ? (device ? "Using on-device AI. " : "Workspace requests are available. ") + "Start a new chat to retry cloud AI."
              : device ? "General questions use your device’s AI. Check important answers." : "Workspace requests are available. General AI chat isn’t connected on this device."}</small>
          </form>
        </>}
        {panel !== "Chat" && <div className={styles.scroll} key={String(task) + panel}>
          {panel === "Study" ? <Study/> : !task ? <TaskMenu role={role} items={items} choose={t => void openTask(t)}/> :
          <section className={styles.section}>
            <button type="button" className={styles.link} disabled={busy} onClick={resetTask}>← All tasks</button>
            <h2>{tasks[task].title}</h2>
            {review ? <>
              <div className={styles.record}>{review.review}</div>
              <p>{review.preview ? "Preview only. No records were changed." : "Check the details. This confirmation expires in two minutes."}</p>
              <div className={styles.buttons}>
                {review.confirmation && <button type="button" disabled={busy} className={styles.primary} onClick={() => perform(true)}>Confirm change</button>}
                <button type="button" className={styles.secondary} disabled={busy} onClick={() => {setReview(null); setError("");}}>Edit details</button>
                <button type="button" className={styles.link} disabled={busy} onClick={resetTask}>Cancel</button>
              </div>
            </> : <>
              {(!result || !tasks[task].write) && <form onSubmit={e => { e.preventDefault(); perform(false); }}>
                {taskFields(role, task).map(f => <Input key={f} field={f} role={role} required={tasks[task].required.includes(f)}
                  value={values[f] ?? ""} set={s => { setValues({ ...values, [f]: s }); setResult(""); setError(""); }}/>)}
                {task === "addQuiz" && <p>Start with the question, then enter one choice per line. Mark the correct choice with *. Leave a blank line between questions.</p>}
                {task === "submit" && <p>Enter your own answer. The assistant cannot submit a generated response.</p>}
                {task === "moveUser" && <p>Enter an exact organization name, or “none” to remove the institute link.</p>}
                {task === "assignTeacher" && <p>Enter an exact instructor name, email or “none” to remove the assignment.</p>}
                {task === "addAssignment" && <p>Due time uses your device’s local time zone. Review shows UTC.</p>}
                <button className={styles.primary} type="submit" disabled={busy}>{tasks[task].write ? "Review change" : result ? "Refresh results" : "Show results"}</button>
              </form>}
              {result && <div className={styles.record} role="status">{result}</div>}
            </>}
            {busy && <p role="status">Checking INAVAP…</p>}
            {error && <p role="alert" className={styles.error}>{error}</p>}
          </section>}
        </div>}
      </div>
    </dialog>
  </>;
}
