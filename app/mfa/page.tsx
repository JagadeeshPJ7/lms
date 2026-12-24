"use client";
import { FormEvent, useEffect, useState } from "react";
import { Brand } from "../components/brand";
import { supabase } from "../lib/supabase";

type Factor = { id: string; friendly_name?: string };
export default function MfaPage() {
  const [factors,setFactors]=useState<Factor[]>([]);
  const [factorId,setFactorId]=useState("");
  const [code,setCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    async function load(){
      setLoading(true);setError("");
      try {
        const {data:{user},error:authError}=await supabase.auth.getUser();
        if(!active)return;
        if(authError||!user){location.replace("/login");return;}
        const {data:aal,error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if(!active)return;
        if(aalError||!aal||!aal.currentLevel)throw new Error();
        if(aal.currentLevel==="aal2"||aal.nextLevel!=="aal2"){location.replace("/dashboard");return;}
        const {data,error:listError}=await supabase.auth.mfa.listFactors();
        if(!active)return;
        if(listError||!data?.totp.length)throw new Error();
        setFactors(data.totp);setFactorId(data.totp[0].id);
      } catch {if(active)setError("Unable to load your authenticator. Retry or contact your administrator.");}
      finally {if(active)setLoading(false);}
    }
    void load();return()=>{active=false;};
  },[retry]);
  async function verify(e:FormEvent){
    e.preventDefault();if(busy||!factorId||!/^\d{6}$/.test(code))return;
    setBusy(true);setError("");
    try {
      const {error}=await supabase.auth.mfa.challengeAndVerify({factorId,code});
      if(error)throw error;
      const {data,error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(aalError||data?.currentLevel!=="aal2")throw new Error();
      location.replace("/dashboard");
    }catch{setError("Unable to verify the code. Use a fresh six-digit code and try again.");setCode("");}
    finally{setBusy(false);}
  }
  async function exit(){await supabase.auth.signOut({scope:"local"});location.replace("/login");}
  return <main className="container"><section className="form-card">
    <Brand/><h2>Two-step verification</h2><p>Enter the current six-digit code from your authenticator app.</p>
    {loading?<p role="status">Checking your account…</p>:factors.length?<form onSubmit={verify}>
      {factors.length>1&&<><label htmlFor="factor">Authenticator</label><select id="factor" value={factorId} disabled={busy} onChange={e=>setFactorId(e.target.value)}>{factors.map((f,i)=><option key={f.id} value={f.id}>{f.friendly_name||"Authenticator "+(i+1)}</option>)}</select></>}
      <label htmlFor="mfa-code">Verification code</label>
      <input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} disabled={busy}/>
      <button className="btn primary full" disabled={busy||code.length!==6}>{busy?"Verifying…":"Verify and continue"}</button>
    </form>:<button className="btn full" onClick={()=>setRetry(n=>n+1)}>Retry</button>}
    {error&&<div className="error" role="alert">{error}</div>}
    <p>Lost access to your authenticator? Contact your administrator for assistance.</p>
    <button className="btn full" type="button" disabled={busy} onClick={exit}>Sign out</button>
  </section></main>;
}
