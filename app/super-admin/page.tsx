"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { PlatformOverview, type Org, type InstituteAdmin, type Audit } from "../components/platform-overview";

export default function SuperAdmin() {
  const [access,setAccess]=useState<"loading"|"allowed"|"denied"|"error">("loading");
  const [orgs,setOrgs]=useState<Org[]>([]);
  const [admins,setAdmins]=useState<InstituteAdmin[]>([]);
  const [users,setUsers]=useState<number|string>("—");
  const [orgCount,setOrgCount]=useState<number|undefined>();
  const [adminCount,setAdminCount]=useState<number|string>("—");
  const [audit,setAudit]=useState<Audit[]>([]);
  const [msg,setMsg]=useState("");
  const [loadError,setLoadError]=useState("");
  const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(!user){if(authError&&authError.name!=="AuthSessionMissingError"){setLoadError("Unable to verify your session.");setAccess("error");return;}location.href="/login";return;}
    const {data:p,error:profileError}=await supabase.from("profiles").select("role").eq("id",user.id).maybeSingle();
    if(profileError){setLoadError("Unable to read your platform role.");setAccess("error");return;}
    if(p?.role!=="super_admin"){setAccess("denied");return;}
    const [o,u,l,a]=await Promise.all([
      supabase.from("organizations").select("id,name,type,status,created_at",{count:"exact"}).order("created_at",{ascending:false}),
      supabase.from("profiles").select("id",{count:"exact",head:true}),
      supabase.from("audit_logs").select("id,action,entity_type,created_at").order("created_at",{ascending:false}).limit(8),
      supabase.from("profiles").select("id,full_name,email,status,organization_id,created_at",{count:"exact"}).eq("role","institute_admin").order("created_at",{ascending:false}),
    ]);
    if(o.error||u.error||l.error||a.error){setLoadError("Unable to load platform records. Please try again.");setAccess("error");return;}
    setOrgs(o.data??[]);setOrgCount(o.count??undefined);setUsers(u.count??"—");setAudit(l.data??[]);setAdmins(a.data??[]);setAdminCount(a.count??"—");setAccess("allowed");
  },[]);
  useEffect(()=>{void load();},[load]);

  async function createOrg(name:string,type:string) {
    setBusy(true);
    try {
      const {error}=await supabase.from("organizations").insert({name,type});
      setMsg(error?error.message:"Organization created. Link people to it from People & roles.");
      if(error)return false;
      await load();return true;
    } finally {setBusy(false);}
  }
  async function setStatus(org:Org,status:"active"|"suspended"){
    setBusy(true);
    try{
      const {error}=await supabase.rpc("set_organization_status",{p_org:org.id,p_status:status});
      setMsg(error?error.message:org.name+" is now "+status+".");
      if(!error)await load();
    }finally{setBusy(false);}
  }
  if(access==="loading")return <main className="container"><div className="card"><p role="status">Loading platform overview…</p></div></main>;
  if(access==="denied")return <main className="container"><div className="card"><h2>Super Admin access required</h2><p>This workspace is restricted to platform super administrators.</p></div></main>;
  if(access==="error")return <main className="container"><div className="card"><p role="alert">{loadError}</p><button className="btn" onClick={()=>{setAccess("loading");void load();}}>Try again</button></div></main>;
  return <main className="container"><PlatformOverview orgs={orgs} admins={admins} audit={audit} organizationCount={orgCount} users={users} adminCount={adminCount} busy={busy} message={msg} onCreate={createOrg} onStatus={setStatus}/></main>;
}
