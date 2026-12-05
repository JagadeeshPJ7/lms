"use client";
import {Brand, platformName} from "../components/brand";
import {useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@supabase/supabase-js";
const supabase=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
type Course={id:string;title:string;description:string|null;category:string|null;level:string};
export default function CoursesPage(){const[courses,setCourses]=useState<Course[]>([]);const[loading,setLoading]=useState(true);
useEffect(()=>{(async()=>{const{data:{user}}=await supabase.auth.getUser();if(!user){location.href="/login";return;}const{data}=await supabase.from("courses").select("id,title,description,category,level").order("created_at",{ascending:false});setCourses(data??[]);setLoading(false)})()},[]);
return <main className="app-shell inavap-home"><div className="ambient"/><div className="container"><nav className="nav"><Link href="/dashboard" className="brand"><Brand/></Link><Link href="/dashboard" className="btn">Dashboard</Link></nav><section className="page-head"><div className="eyebrow">Learning</div><h1>Courses</h1><p>Explore the courses available in {platformName}.</p></section>{loading?<div className="card">Loading courses...</div>:<div className="grid">{courses.map(c=><article className="card" key={c.id}><div className="tag">{c.category??"Course"} · {c.level}</div><h3>{c.title}</h3><p>{c.description??"Course description coming soon."}</p><Link className="btn primary" href={"/courses/"+c.id} style={{marginTop:18}}>Open course</Link></article>)}{!courses.length&&<div className="card"><h3>No courses yet</h3><p>Your instructor or administrator can add courses here.</p></div>}</div>}</div></main>}