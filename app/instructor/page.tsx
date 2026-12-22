"use client";
import {supabase} from "../lib/supabase";
import {Brand} from "../components/brand";
import {useEffect,useState} from "react";import Link from "next/link";export default function Instructor(){const[courses,setCourses]=useState<any[]>([]);const[access,setAccess]=useState<"loading"|"allowed"|"denied"|"error">("loading");const[loadError,setLoadError]=useState("");const[editing,setEditing]=useState<any>(null);const[message,setMessage]=useState("");
async function load() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user && (!authError || authError.name === "AuthSessionMissingError")) {
    location.href = "/login";
    return;
  }
  if (authError || !user) {
    setLoadError("Unable to verify your session.");
    setAccess("error");
    return;
  }

  const profile = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile.error) {
    setLoadError("Unable to load your profile.");
    setAccess("error");
    return;
  }
  if (!profile.data || !["admin", "super_admin", "instructor"].includes(profile.data.role)) {
    setAccess("denied");
    return;
  }

  let query = supabase.from("courses").select("id,title,description,category,level,status,organization_id").order("created_at", { ascending: false });
  if (profile.data.role === "instructor") query = query.eq("instructor_id", user.id);
  const { data, error } = await query;
  if (error) {
    setLoadError("Unable to load your courses.");
    setAccess("error");
    return;
  }
  setCourses(data ?? []);
  setAccess("allowed");
}
useEffect(()=>{load()},[]);
async function save(){if(!editing)return;const{error}=await supabase.from("courses").update({title:editing.title,description:editing.description,category:editing.category,level:editing.level}).eq("id",editing.id);setMessage(error?error.message:"Course details saved.");if(!error){setEditing(null);load()}}
return <main className="app-shell"><div className="ambient"/><div className="container"><nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav>{access==="loading"?<p role="status">Loading teaching workspace…</p>:access==="error"?<div className="card"><p role="alert">{loadError}</p><button className="btn" onClick={()=>{setAccess("loading");void load()}}>Try again</button></div>:access==="allowed"?<><section className="page-head"><div className="eyebrow">Instructor · Course Studio</div><h1>Teaching Workspace</h1><p>Open a course to add lessons, assignments and announcements. Record attendance and grade work from the buttons below.</p></section><div className="actions"><Link className="btn" href="/instructor/attendance">Attendance</Link><Link className="btn" href="/instructor/grades">Grading</Link></div><div className="grid">{courses.map(c=><article className="card" key={c.id}><div className="tag">{c.status} · {c.level}</div><h3>{c.title}</h3><p>{c.description}</p><div className="actions"><Link href={"/courses/"+c.id} className="btn primary">Open course</Link><button className="btn" onClick={()=>setEditing({...c})}>Edit details</button></div></article>)}{!courses.length&&<div className="card"><h3>No assigned courses</h3><p>An administrator can assign courses to your instructor account.</p></div>}</div>{editing&&<div className="card" style={{marginTop:24}}><div className="tag">Course editor</div><h3>Edit course details</h3><input aria-label="Course title" value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/><textarea aria-label="Course description" value={editing.description??""} onChange={e=>setEditing({...editing,description:e.target.value})}/><input aria-label="Category" placeholder="Category" value={editing.category??""} onChange={e=>setEditing({...editing,category:e.target.value})}/><select aria-label="Level" value={editing.level} onChange={e=>setEditing({...editing,level:e.target.value})}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select><div className="actions"><button className="btn primary" onClick={save}>Save changes</button><button className="btn" onClick={()=>setEditing(null)}>Cancel</button></div></div>}{message&&<div className="notice">{message}</div>}</>:<div className="card" style={{marginTop:50}}><h2>Instructor access required</h2><p>This workspace is available to instructors and administrators.</p></div>}</div></main>}
