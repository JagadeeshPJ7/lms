"use client";
import {FormEvent,useEffect,useState} from "react";
import {createClient} from "@supabase/supabase-js";

const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
type Person={id:string;full_name:string|null;email:string|null;role:string};
type FamilyLink={parent_id:string;student_id:string;relationship:string|null};

export function FamilyLinks({organization}:{organization:string}){
  const [people,setPeople]=useState<Person[]>([]);
  const [links,setLinks]=useState<FamilyLink[]>([]);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let active=true;
    async function load(){
      const profiles=await db.from("profiles").select("id,full_name,email,role").eq("organization_id",organization).in("role",["parent","student"]).order("full_name");
      if(!active)return;
      if(profiles.error){setMessage(profiles.error.message);return;}
      const parents=profiles.data.filter(p=>p.role==="parent").map(p=>p.id);
      const records=parents.length?await db.from("parent_student_links").select("parent_id,student_id,relationship").in("parent_id",parents):{data:[],error:null};
      if(!active)return;
      if(records.error){setMessage(records.error.message);return;}
      setPeople(profiles.data);setLinks(records.data??[]);setReady(true);
    }
    void load();return()=>{active=false;};
  },[organization]);
  const name=(p:Person)=>p.full_name||p.email||p.id;
  const label=(id:string)=>{const person=people.find(p=>p.id===id);return person?name(person):"Unavailable profile";};
  async function link(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    const record={parent_id:String(fields.get("parent")),student_id:String(fields.get("student")),relationship:String(fields.get("relationship")).trim()||"Parent"};
    setBusy(true);
    const result=await db.from("parent_student_links").upsert(record,{onConflict:"parent_id,student_id"}).select("parent_id,student_id,relationship").single();
    setBusy(false);
    if(result.error){setMessage(result.error.message);return;}
    setLinks(prev=>[...prev.filter(l=>l.parent_id!==record.parent_id||l.student_id!==record.student_id),result.data]);
    setMessage("Parent access updated.");
  }
  return <section className="card"><h2>Parent access</h2><p>Link a parent to a student at this institute to share academic progress.</p>
    {ready&&<form onSubmit={link}>{(["parent","student"] as const).map(role=><label key={role}>{role==="parent"?"Parent":"Student"}<select required name={role} defaultValue="">
      <option value="" disabled>Select {role}</option>{people.filter(p=>p.role===role).map(p=><option key={p.id} value={p.id}>{name(p)}</option>)}</select></label>)}
      <label>Relationship<input name="relationship" placeholder="Parent or guardian" maxLength={100}/></label>
      <button className="btn primary" disabled={busy}>Link parent and student</button></form>}
    {links.length>0&&<ul>{links.map(l=><li key={l.parent_id+l.student_id}>{label(l.parent_id)} · {l.relationship||"Parent"} of {label(l.student_id)}</li>)}</ul>}
    {message&&<p role="status">{message}</p>}</section>;
}
