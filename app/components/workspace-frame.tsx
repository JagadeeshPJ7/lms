"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { Brand } from "./brand";
import { Assistant } from "./assistant/assistant";
import { supabase } from "../lib/supabase";

export type NavItem = { label: string; href: string; symbol: string };
const overview = { label: "Overview", href: "/dashboard", symbol: "▦" };
const navigation: Record<string, NavItem[]> = {
  student: [
    { label: "Courses", href: "/courses", symbol: "▤" },
    { label: "Attendance", href: "/attendance", symbol: "✓" },
    { label: "Assignments", href: "/assignments", symbol: "▧" },
    { label: "Certificates", href: "/certificates", symbol: "✦" },
    { label: "Announcements", href: "/announcements", symbol: "◉" },
    { label: "Career launchpad", href: "/career", symbol: "↗" },
  ],
  instructor: [
    { label: "Teaching workspace", href: "/instructor", symbol: "▤" },
    { label: "Attendance", href: "/instructor/attendance", symbol: "✓" },
    { label: "Grading", href: "/instructor/grades", symbol: "▧" },
    { label: "Announcements", href: "/announcements", symbol: "◉" },
  ],
  parent: [{ label: "Student progress", href: "/parent", symbol: "▦" }, { label: "Announcements", href: "/announcements", symbol: "◉" }],
  business: [{ label: "Recruitment", href: "/business", symbol: "↗" }],
  institute_admin: [{ label: "Institute center", href: "/institute", symbol: "▤" }, { label: "People & roles", href: "/admin", symbol: "◎" }, { label: "Course operations", href: "/admin/courses", symbol: "▧" }, { label: "Announcements", href: "/announcements", symbol: "◉" }],
  admin: [{ label: "People & roles", href: "/admin", symbol: "◎" }, { label: "Course operations", href: "/admin/courses", symbol: "▧" }, { label: "Teaching workspace", href: "/instructor", symbol: "▤" }],
  super_admin: [{ label: "Platform overview", href: "/super-admin", symbol: "▦" }, { label: "People & roles", href: "/admin", symbol: "◎" }, { label: "Course operations", href: "/admin/courses", symbol: "▧" }],
};
function roleName(role: string) {
  return ({super_admin:"Super administrator",institute_admin:"Institute administrator",admin:"Administrator",student:"Student",instructor:"Instructor",parent:"Parent",business:"Business"} as Record<string,string>)[role] || "Workspace";
}

export function WorkspaceFrame({ children, items, roleLabel, displayName, current, demo = false, onExit, account }: {
  children: ReactNode; items: NavItem[]; roleLabel: string; displayName: string; current: string; demo?: boolean; onExit?: () => void; account?: {id: string; role: string; cloudChat: boolean};
}) {
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sampleCurrent,setSampleCurrent]=useState(current);
  const activePath=demo?sampleCurrent:current;
  const active = useMemo(() => items.filter(item => activePath === item.href || (item.href !== "/dashboard" && activePath.startsWith(item.href + "/"))).sort((a,b) => b.href.length-a.href.length)[0], [items, activePath]);
  const matches = items.filter(item => item.label.toLowerCase().includes(query.toLowerCase().trim()));
  const initials = displayName.trim().split(/[ .@_-]+/).filter(Boolean).slice(0,2).map(word => word[0]?.toUpperCase()).join("") || "IN";
  useEffect(() => { setMenu(false); setSearchOpen(false); setQuery(""); setSampleCurrent(current); }, [current]);
  return <div className="workspace-frame">
    <aside className={"workspace-sidebar" + (menu ? " is-open" : "")} aria-label="Workspace navigation">
      <Link className="workspace-brand" href={demo ? "/demo" : "/dashboard"}><span className="workspace-mark" aria-hidden="true">✦</span><span><Brand/><small>Learning workspace</small></span></Link>
      <span className="workspace-nav-label">Workspace</span>
      <nav aria-label="Workspace modules">{items.map(item => <Link key={item.href} href={item.href} onClick={() => {setMenu(false);if(demo)setSampleCurrent(item.href);}} className={"workspace-nav-item"+(active?.href === item.href ? " is-active" : "")} aria-current={active?.href === item.href ? "page" : undefined}><span aria-hidden="true">{item.symbol}</span>{item.label}</Link>)}</nav>
      <div className="workspace-side-bottom"><div className="workspace-role"><span className="workspace-role-dot"/><span>{roleLabel}<small>{demo ? "Fictional sample" : "Signed-in workspace"}</small></span></div>{onExit && <button className="workspace-exit" onClick={onExit}>{demo ? "Switch sample role" : "Sign out"} <span aria-hidden="true">↗</span></button>}</div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-topbar">
        <div className="workspace-top-left"><button className="workspace-menu" aria-label={menu ? "Close navigation" : "Open navigation"} aria-expanded={menu} onClick={() => setMenu(!menu)}><span aria-hidden="true">{menu ? "×" : "☰"}</span></button><div><span className="workspace-top-caption">{demo ? "Sample workspace" : "Dashboard"}</span><strong>{active?.label || roleLabel}</strong></div></div>
        <div className="workspace-top-actions">
          {!demo && account && <Assistant key={account.id + account.role} account={account} roleLabel={roleLabel} items={items}
            onOpen={() => { setMenu(false); setSearchOpen(false); }} />}
          <button type="button" className="workspace-icon-button" aria-label="Search workspace modules" aria-expanded={searchOpen} onClick={() => {setSearchOpen(!searchOpen);setQuery("");}}><span className="workspace-search-icon" aria-hidden="true"/></button><span className="workspace-avatar" title={displayName}>{initials}</span></div>
      </header>
      {searchOpen && <section className="workspace-search-panel" aria-label="Search workspace navigation"><label htmlFor="workspace-module-search">Find a module</label><input autoFocus id="workspace-module-search" value={query} placeholder="Search modules…" onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"){setSearchOpen(false);setQuery("");}}}/><div className="workspace-search-results">{matches.map(item=><Link key={item.href} href={item.href} onClick={()=>{setSearchOpen(false);if(demo)setSampleCurrent(item.href);}}>{item.label} <span>↗</span></Link>)}{!matches.length&&<p>No modules match.</p>}</div></section>}
      <div className="workspace-content">{children}</div>
    </div>
  </div>;
}

const isWorkspace = (path: string) => ["/dashboard","/super-admin","/admin","/institute","/instructor","/parent","/business","/courses","/attendance","/assignments","/announcements","/certificates","/career","/security"].some(prefix=>path===prefix||path.startsWith(prefix+"/"));
// A client-side access gate prevents protected content from mounting until the
// server-validated user and RLS-visible profile have been verified. The database
// remains the authorization boundary, including after a session has been issued.
export function WorkspaceRouter({children, cloudChat}:{children:ReactNode; cloudChat:boolean}) {
  const current = usePathname() || "/";
  const protectedPage = isWorkspace(current);
  type Access = { path:string; kind:"loading"|"denied"|"error" } | {path:string;kind:"allowed";name:string;role:string;id:string};
  const [access,setAccess] = useState<Access>({path:"",kind:"loading"});
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    if(!protectedPage)return;
    let alive=true;
    let sequence=0;
    async function load(){
      const request=++sequence;
      const currentRequest=()=>alive&&request===sequence;
      try{
        const {data:{user},error:authError}=await supabase.auth.getUser();
        if(!currentRequest())return;
        if(!user){
          if(authError && authError.name!=="AuthSessionMissingError"){
            setAccess({path:current,kind:"error"});return;
          }
          location.replace("/login");return;
        }
        const {data:assurance,error:assuranceError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if(!currentRequest())return;
        if(assuranceError||!assurance||!assurance.currentLevel){setAccess({path:current,kind:"error"});return;}
        if(assurance.nextLevel==="aal2"&&assurance.currentLevel!=="aal2"){location.replace("/mfa");return;}
        const {data,error}=await supabase.from("profiles").select("role,full_name,status").eq("id",user.id).maybeSingle();
        if(!currentRequest())return;
        if(error){setAccess({path:current,kind:"error"});return;}
        if(!data || data.status!=="active" || !navigation[data.role]){
          setAccess({path:current,kind:"denied"});return;
        }
        setAccess({path:current,kind:"allowed",id:user.id,name:data.full_name||user.email||"INAVAP account",role:data.role});
      }catch{if(currentRequest())setAccess({path:current,kind:"error"});}
    }
    void load();
    // Recheck entitlement on return to a tab and periodically during use.
    // Requests are also protected independently by restrictive database policies.
    window.addEventListener("focus",load);
    const timer=window.setInterval(load,60000);
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event)=>{
      if(event==="SIGNED_OUT"&&alive){location.replace("/login");}
    });
    return ()=>{alive=false;window.removeEventListener("focus",load);window.clearInterval(timer);subscription.unsubscribe();};
  },[protectedPage,current,retry]);
  if(!protectedPage)return <>{children}</>;
  async function exit(){await supabase.auth.signOut();location.replace("/login");}
  if(access.path!==current||access.kind==="loading")return <main className="container"><div className="form-card"><p role="status">Verifying workspace access…</p></div></main>;
  if(access.kind==="denied")return <main className="container"><div className="form-card"><h2>Workspace access unavailable</h2><p>Your account or organization may be inactive. Please contact your administrator for assistance.</p><button type="button" className="btn primary full" onClick={exit}>Sign out</button></div></main>;
  if(access.kind==="error")return <main className="container"><div className="form-card"><h2>Unable to verify access</h2><p role="alert">Your workspace is protected until we can verify your account.</p><button type="button" className="btn primary full" onClick={()=>{setAccess({path:current,kind:"loading"});setRetry(n=>n+1);}}>Try again</button><button type="button" className="btn full" onClick={exit}>Sign out</button></div></main>;
  if(access.kind!=="allowed")return null;
  const items=[overview,...(navigation[access.role]||[]),{label:"Account security",href:"/security",symbol:"◇"}];
  return <WorkspaceFrame items={items} current={current} roleLabel={roleName(access.role)} displayName={access.name} account={{id:access.id,role:access.role,cloudChat}} onExit={exit}>{children}</WorkspaceFrame>;
}
