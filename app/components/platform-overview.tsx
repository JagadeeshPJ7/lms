"use client";
import { FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";

export type Org = {id:string;name:string;type:string;status:string;created_at:string};
export type InstituteAdmin = {id:string;full_name:string|null;email:string|null;status:string|null;organization_id:string|null;created_at:string};
export type Audit = {id:string;action:string|null;entity_type:string|null;created_at:string};
const dateLabel=(value:string)=>{const d=new Date(value);return Number.isNaN(d.getTime())?"—":d.toLocaleDateString("en-US",{day:"numeric",month:"short",year:"numeric"});};
const cap=(value:string)=>value.charAt(0).toUpperCase()+value.slice(1);
function Avatar({name}:{name:string}){return <span className="overview-row-avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase()||"?"}</span>;}
export function MetricCards({items}:{items:{label:string;value:number|string;icon:string;tone:"blue"|"violet"|"green"|"pink";detail?:string}[]}) {
  return <div className="overview-metrics">{items.map(item=><article className="overview-metric" key={item.label}><span className={"overview-icon "+item.tone} aria-hidden="true">{item.icon}</span><div><p>{item.label}</p><strong>{item.value}</strong>{item.detail&&<small>{item.detail}</small>}</div></article>)}</div>;
}
export function PlatformOverview({orgs,admins,audit,users,adminCount,organizationCount,busy=false,message,onCreate,onStatus,demo=false}:{orgs:Org[];admins:InstituteAdmin[];audit:Audit[];users:number|string;adminCount:number|string;organizationCount?:number;busy?:boolean;message?:string;onCreate:(name:string,type:string)=>Promise<boolean>|boolean;onStatus:(org:Org,status:"active"|"suspended")=>void;demo?:boolean}) {
  const [tab,setTab]=useState<"orgs"|"admins"|"audit">("orgs");
  const [query,setQuery]=useState("");
  const [showForm,setShowForm]=useState(false);
  const [name,setName]=useState("");
  const [type,setType]=useState("institute");
  const nameRef=useRef<HTMLInputElement>(null);
  const institutes=orgs.filter(o=>o.type==="institute").length;
  const active=orgs.filter(o=>o.status==="active").length;
  const orgNames=useMemo(()=>new Map(orgs.map(o=>[o.id,o.name])),[orgs]);
  const q=query.trim().toLowerCase();
  const shownOrgs=orgs.filter(o=>[o.name,o.type,o.status].some(v=>v.toLowerCase().includes(q)));
  const shownAdmins=admins.filter(a=>[a.full_name,a.email,orgNames.get(a.organization_id||"")].some(v=>v?.toLowerCase().includes(q)));
  const shownAudit=audit.filter(a=>[a.action,a.entity_type].some(v=>v?.toLowerCase().includes(q)));
  function choose(next:typeof tab){setTab(next);setQuery("");}
  async function submit(e:FormEvent){e.preventDefault();if(!name.trim()||busy)return;const ok=await onCreate(name.trim(),type);if(ok){setName("");setType("institute");setShowForm(false);choose("orgs");}}
  return <section id="platform-overview" className="overview">
    <header className="overview-header"><div><p className="overview-kicker">Platform management</p><h1>Platform Overview</h1><p>Manage organizations and administrators across INAVAP.</p></div><div className="overview-actions"><button type="button" className="btn primary" onClick={()=>{setShowForm(true);choose("orgs");setTimeout(()=>nameRef.current?.focus(),0);}}>+ New organization</button>{demo?<button className="btn overview-amber" onClick={()=>choose("admins")}>Institute admins</button>:<Link className="btn overview-amber" href="/admin">People &amp; roles</Link>}</div></header>
    <MetricCards items={[
      {label:"Organizations",value:organizationCount??orgs.length,icon:"🏢",tone:"blue",detail:active+" active in view"},
      {label:"Institute admins",value:adminCount,icon:"👤",tone:"violet"},
      {label:"Institutes",value:institutes,icon:"🎓",tone:"green",detail:"In this organization view"},
      {label:"Platform users",value:users,icon:"👥",tone:"pink"},
    ]}/>
    {message&&<div className="notice" role="status">{message}</div>}
    {showForm&&<form className="card overview-create" onSubmit={submit}><div className="section-title"><h2>New organization</h2><button type="button" className="btn" onClick={()=>setShowForm(false)}>Cancel</button></div><div className="split"><div><label htmlFor="overview-org-name">Organization name</label><input ref={nameRef} id="overview-org-name" value={name} required maxLength={200} onChange={e=>setName(e.target.value)}/></div><div><label htmlFor="overview-org-type">Organization type</label><select id="overview-org-type" value={type} onChange={e=>setType(e.target.value)}><option value="institute">Institute</option><option value="business">Business</option><option value="platform">Platform team</option></select></div></div><div className="actions"><button disabled={busy} className="btn primary" type="submit">{busy?"Saving…":"Create organization"}</button></div></form>}
    <section className="overview-table-card">
      <div className="overview-table-toolbar"><div className="overview-tabs" aria-label="Platform records">
        <button className={tab==="orgs"?"is-active":""} onClick={()=>choose("orgs")} aria-pressed={tab==="orgs"}>Organizations <span>{organizationCount??orgs.length}</span></button>
        <button className={tab==="admins"?"is-active":""} onClick={()=>choose("admins")} aria-pressed={tab==="admins"}>Admins <span>{adminCount}</span></button>
        <button className={tab==="audit"?"is-active":""} onClick={()=>choose("audit")} aria-pressed={tab==="audit"}>Activity</button>
      </div><div className="overview-filter"><label className="sr-only" htmlFor="overview-search">Search {tab==="orgs"?"organizations":tab==="admins"?"administrators":"activity"}</label><input id="overview-search" type="search" placeholder={tab==="orgs"?"Search organizations…":tab==="admins"?"Search admins…":"Search activity…"} value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
      {tab==="orgs"&&<div className="overview-table-scroll"><table className="overview-table"><thead><tr><th scope="col">Organization</th><th scope="col">Type</th><th scope="col">Status</th><th scope="col">Created</th><th scope="col" className="overview-right">Actions</th></tr></thead><tbody>{shownOrgs.map(o=><tr key={o.id}><td data-label="Organization"><div className="overview-identity"><Avatar name={o.name}/><strong>{o.name}</strong></div></td><td data-label="Type"><span className="overview-chip">{cap(o.type)}</span></td><td data-label="Status"><span className={"overview-status "+(o.status==="active"?"active":"paused")}><span/>{cap(o.status)}</span></td><td data-label="Created">{dateLabel(o.created_at)}</td><td data-label="Actions" className="overview-right"><button type="button" className="btn overview-row-action" disabled={busy} onClick={()=>onStatus(o,o.status==="active"?"suspended":"active")}>{o.status==="active"?"Suspend":"Reactivate"}</button></td></tr>)}{!shownOrgs.length&&<tr><td colSpan={5} className="overview-empty">{q?"No organizations match your search.":"No organizations yet. Create your first organization to get started."}</td></tr>}</tbody></table></div>}
      {tab==="admins"&&<div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Administrator</th><th>Organization</th><th>Status</th><th>Joined</th></tr></thead><tbody>{shownAdmins.map(a=><tr key={a.id}><td data-label="Administrator"><div className="overview-identity"><Avatar name={a.full_name||a.email||"Admin"}/><div><strong>{a.full_name||"Unnamed administrator"}</strong><small>{a.email||"—"}</small></div></div></td><td data-label="Organization">{orgNames.get(a.organization_id||"")||"Unassigned"}</td><td data-label="Status"><span className="overview-chip">{cap(a.status||"active")}</span></td><td data-label="Joined">{dateLabel(a.created_at)}</td></tr>)}{!shownAdmins.length&&<tr><td colSpan={4} className="overview-empty">{q?"No administrators match your search.":"No institute administrators yet."}</td></tr>}</tbody></table></div>}
      {tab==="audit"&&<div className="overview-table-scroll"><table className="overview-table"><thead><tr><th>Action</th><th>Entity</th><th>Occurred</th></tr></thead><tbody>{shownAudit.map(a=><tr key={a.id}><td data-label="Action"><strong>{a.action||"Activity"}</strong></td><td data-label="Entity">{a.entity_type||"—"}</td><td data-label="Occurred">{new Date(a.created_at).toLocaleString()}</td></tr>)}{!shownAudit.length&&<tr><td colSpan={3} className="overview-empty">{q?"No activity matches your search.":"No audit activity recorded yet."}</td></tr>}</tbody></table></div>}
      <footer className="overview-table-footer">{tab==="orgs"?shownOrgs.length+" organizations shown":tab==="admins"?shownAdmins.length+" administrators shown":shownAudit.length+" recent events shown"}{!demo&&<Link href="/admin/courses">Course operations ↗</Link>}</footer>
    </section>
  </section>;
}
