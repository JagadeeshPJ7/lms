"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@supabase/supabase-js";
import {Brand} from "../../components/brand";
import {Resume,type ResumeData} from "../../components/resume";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

export default function ResumePage() {
  const [uid,setUid]=useState("");
  const [initial,setInitial]=useState<ResumeData|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    async function load(){
      const {data:{user}}=await db.auth.getUser();
      if(!user){location.href="/login";return;}
      const [profile,candidate]=await Promise.all([
        db.from("profiles").select("full_name").eq("id",user.id).single(),
        db.from("candidate_profiles").select("headline,bio,education,experience,skills").eq("profile_id",user.id).maybeSingle(),
      ]);
      if(profile.error||candidate.error){setError("Could not load your candidate profile.");return;}
      const c=candidate.data;setUid(user.id);setInitial({name:profile.data.full_name||user.email||"Resume",email:user.email??"",
        headline:c?.headline??"",bio:c?.bio??"",education:c?.education??"",experience:c?.experience??"",skills:(c?.skills??[]).join(", ")});
    }
    void load();
  },[]);
  async function save(data:ResumeData){
    const {error}=await db.from("candidate_profiles").upsert({profile_id:uid,headline:data.headline.trim(),bio:data.bio.trim(),
      education:data.education.trim(),experience:data.experience.trim(),skills:Array.from(new Set(data.skills.split(",").map(s=>s.trim()).filter(Boolean)))},{onConflict:"profile_id"});
    if(error)throw new Error(error.message);
  }
  return <main className="container"><nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/career" className="btn">Career launchpad</Link></nav>
    <header className="page-head"><h1>Resume builder</h1></header>{error?<p role="alert">{error}</p>:initial?<Resume initial={initial} onSave={save}/>:<p role="status">Loading resume…</p>}</main>;
}
