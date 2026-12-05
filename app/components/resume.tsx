"use client";
import {useState} from "react";

export type ResumeData = {name:string; email:string; headline:string; bio:string; education:string; experience:string; skills:string};
const sections = [
  ["headline", "Professional headline"], ["bio", "Summary"], ["education", "Education"],
  ["experience", "Experience"], ["skills", "Skills"],
] as const;

export function Resume({initial,onSave}:{initial:ResumeData;onSave?:(data:ResumeData)=>Promise<void>}) {
  const [data,setData] = useState(initial);
  const [message,setMessage] = useState("");
  const [saving,setSaving] = useState(false);
  async function save() {
    if (!onSave) return;
    setSaving(true);setMessage("");
    try {await onSave(data);setMessage("Candidate profile saved.");}
    catch (e) {setMessage(e instanceof Error ? e.message : "Could not save the profile.");}
    finally {setSaving(false);}
  }
  return <div className="stack">
    <section className="card resume-editor"><h2>Edit resume</h2>
      {sections.map(([key,label])=><label key={key}>{label}<textarea value={data[key]} maxLength={6000}
        onChange={e=>setData({...data,[key]:e.target.value})}/></label>)}
      <div className="actions">{onSave&&<button className="btn" onClick={save} disabled={saving}>Save candidate profile</button>}
      <button className="btn primary" onClick={()=>window.print()}>Print or save PDF</button></div>
      {onSave&&<p>Saving makes these details available to authorized recruiters.</p>}
      {message&&<p role="status">{message}</p>}</section>
    <article className="card resume-document" aria-label="Resume preview"><h1>{data.name}</h1><p>{data.email}</p><h2>{data.headline}</h2>
      {sections.slice(1).filter(([key])=>data[key].trim()).map(([key,label])=><section key={key}><h3>{label}</h3><p>{data[key]}</p></section>)}</article>
  </div>;
}
