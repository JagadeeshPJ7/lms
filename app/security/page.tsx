"use client";
import { FormEvent, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Factor={id:string;friendly_name?:string;status:string;factor_type:string};
type Pending={id:string;qr:string;secret:string};
export default function SecurityPage(){
  const [factors,setFactors]=useState<Factor[]>([]);
  const [pending,setPending]=useState<Pending|null>(null);
  const [code,setCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [removeId,setRemoveId]=useState("");
  const [retry,setRetry]=useState(0);
  async function readFactors(){
    const {data,error}=await supabase.auth.mfa.listFactors();
    if(error||!data)throw new Error();
    return data.all as Factor[];
  }
  useEffect(()=>{
    let active=true;setLoading(true);setError("");
    void readFactors().then(f=>{if(active)setFactors(f);}).catch(()=>{if(active)setError("Unable to check security settings. Please retry.");}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[retry]);
  const verified=factors.filter(f=>f.status==="verified"&&f.factor_type==="totp");
  const incomplete=factors.filter(f=>f.status!=="verified"&&f.factor_type==="totp");
  async function start(){
    if(busy||pending)return;setBusy(true);setError("");setNotice("");
    try{
      // Clean up only abandoned, never verified, authenticator enrollments.
      for(const f of incomplete){const {error}=await supabase.auth.mfa.unenroll({factorId:f.id});if(error)throw error;}
      const {data,error}=await supabase.auth.mfa.enroll({factorType:"totp",friendlyName:"INAVAP authenticator "+new Date().toISOString()});
      if(error||!data)throw new Error();
      const qr=data.totp.qr_code;
      if(!(qr.startsWith("data:image/svg+xml")||qr.trimStart().startsWith("<svg")))throw new Error();
      setPending({id:data.id,qr:qr.startsWith("data:")?qr:"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(qr),secret:data.totp.secret});
      setCode("");
    }catch{setError("Unable to start setup. Please retry; your existing verified authenticators are unchanged.");}
    finally{setBusy(false);}
  }
  async function cancel(){
    if(!pending||busy)return;setBusy(true);setError("");
    try{const {error}=await supabase.auth.mfa.unenroll({factorId:pending.id});if(error)throw error;setPending(null);setCode("");setFactors(await readFactors());}
    catch{setError("Unable to cancel setup. Please retry.");}finally{setBusy(false);}
  }
  async function verify(e:FormEvent){
    e.preventDefault();if(!pending||busy||!/^\d{6}$/.test(code))return;setBusy(true);setError("");setNotice("");
    try{
      const {error}=await supabase.auth.mfa.challengeAndVerify({factorId:pending.id,code});if(error)throw error;
      const {data,error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(aalError||data?.currentLevel!=="aal2")throw new Error();
      setPending(null);setCode("");setFactors(await readFactors());setNotice("Two-step verification is enabled. Your next sign-in will require your authenticator.");
    }catch{setError("Unable to verify setup. Check your authenticator and try a fresh code.");setCode("");}
    finally{setBusy(false);}
  }
  async function remove(){
    if(!removeId||busy)return;setBusy(true);setError("");setNotice("");
    try{
      const {data,error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(aalError||data?.currentLevel!=="aal2")throw new Error();
      // Auth also requires AAL2 to remove a verified factor.
      const {error}=await supabase.auth.mfa.unenroll({factorId:removeId});if(error)throw error;
      setRemoveId("");setFactors(await readFactors());setNotice("Authenticator removed.");
    }catch{setError("Unable to remove this authenticator. Sign in again with two-step verification and retry.");}
    finally{setBusy(false);}
  }
  return <main className="container">
    <section className="page-head"><div className="eyebrow">Account</div><h1>Account security</h1><p>Protect your account with an authenticator app.</p></section>
    <section className="card" style={{maxWidth:680}}>
      <h2>Two-step verification</h2>
      {loading?<p role="status">Checking security settings…</p>:<>
        <p><span className="tag">{verified.length?"Enabled":"Not enabled"}</span></p>
        <p>Use a time-based authenticator app to add a second layer of protection. Keep a backup authenticator on a secure device before removing an existing one.</p>
        {verified.map((f,i)=><div key={f.id} style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",padding:"12px 0",borderTop:"1px solid var(--border)"}}>
          <strong>{f.friendly_name||"Authenticator "+(i+1)}</strong>
          <button type="button" className="btn" disabled={busy||!!pending} onClick={()=>{setRemoveId(f.id);setError("");setNotice("");}}>Remove</button>
          {removeId===f.id&&<div style={{width:"100%"}}><p role="alert">{verified.length===1?"Removing your last authenticator disables two-step verification.":"Remove this authenticator from your account?"}</p><button className="btn primary" disabled={busy} onClick={remove}>Confirm removal</button> <button className="btn" disabled={busy} onClick={()=>setRemoveId("")}>Keep it</button></div>}
        </div>)}
        {pending?<form onSubmit={verify} style={{marginTop:18}}>
          <h3>Set up your authenticator</h3>
          <p>Scan this QR code in your authenticator app. Do not share the code or setup key.</p>
          {/* The QR is supplied by Auth and stays in memory, never in a URL or server log. */}
          <img src={pending.qr} width={200} height={200} alt="Authenticator setup QR code" style={{display:"block",background:"white",padding:12,borderRadius:12,maxWidth:"100%",height:"auto"}}/>
          <details style={{margin:"12px 0"}}><summary>Enter the setup key manually</summary><p><code style={{overflowWrap:"anywhere"}}>{pending.secret}</code></p></details>
          <label htmlFor="setup-code">Six-digit code</label>
          <input id="setup-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required disabled={busy} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/>
          <button className="btn primary" disabled={busy||code.length!==6}>{busy?"Please wait…":"Verify and enable"}</button> <button type="button" className="btn" disabled={busy} onClick={cancel}>Cancel setup</button>
        </form>:<button type="button" className="btn primary" disabled={busy||!!removeId||!!error&&factors.length===0} onClick={start}>{busy?"Please wait…":verified.length?"Add backup authenticator":"Set up two-step verification"}</button>}
      </>}
      {error&&<div className="error" role="alert">{error}<button type="button" className="btn" disabled={busy||!!pending} onClick={()=>setRetry(n=>n+1)}>Retry</button></div>}
      {notice&&<p role="status">{notice}</p>}
    </section>
  </main>;
}
