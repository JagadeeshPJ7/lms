"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@supabase/supabase-js";
import {Brand} from "../../components/brand";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
type Course = {id:string; title:string};
type Student = {id:string; full_name:string|null; email:string|null};

export default function InstructorAttendance() {
  const [courses,setCourses] = useState<Course[]>([]);
  const [courseId,setCourseId] = useState("");
  const [date,setDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [students,setStudents] = useState<Student[]>([]);
  const [statuses,setStatuses] = useState<Record<string,string>>({});
  const [message,setMessage] = useState("");
  const [loaded,setLoaded] = useState("");
  const [saving,setSaving] = useState(false);

  useEffect(() => {
    async function loadCourses() {
      const {data:{user}} = await db.auth.getUser();
      if (!user) { location.href="/login"; return; }
      const {data:profile,error} = await db.from("profiles").select("role").eq("id",user.id).single();
      if (error || !["admin","instructor","super_admin"].includes(profile?.role)) {
        setMessage(error?.message ?? "Instructor access required."); return;
      }
      let query = db.from("courses").select("id,title").order("title");
      if (profile?.role === "instructor") query = query.eq("instructor_id",user.id);
      const response = await query;
      if (response.error) setMessage(response.error.message);
      else setCourses(response.data ?? []);
    }
    void loadCourses();
  }, []);

  useEffect(() => {
    let active = true;
    setLoaded(""); setStudents([]); setStatuses({});
    if (!courseId || !date) return;
    setMessage("");
    async function loadRoster() {
      const [roster,attendance] = await Promise.all([
        db.from("enrollments").select("student_id").eq("course_id",courseId),
        db.from("attendance").select("student_id,status").eq("course_id",courseId).eq("attendance_date",date)
      ]);
      if (!active) return;
      if (roster.error || attendance.error) {setMessage((roster.error ?? attendance.error)!.message); return;}
      const ids = (roster.data ?? []).map(r => r.student_id);
      const profiles = ids.length ? await db.from("profiles").select("id,full_name,email").in("id",ids) : {data:[],error:null};
      if (!active) return;
      if (profiles.error) {setMessage(profiles.error.message); return;}
      const names = new Map((profiles.data ?? []).map(p => [p.id,p]));
      setStudents(ids.map(id => names.get(id) ?? {id,full_name:null,email:null}));
      setStatuses(Object.fromEntries((attendance.data ?? []).map(r => [r.student_id,r.status])));
      setLoaded(courseId+date);
    }
    void loadRoster();
    return () => { active = false; };
  }, [courseId,date]);

  async function save() {
    if (!students.length || loaded !== courseId+date || saving) return;
    setSaving(true);
    const rows = students.map(s => ({student_id:s.id,course_id:courseId,attendance_date:date,status:statuses[s.id] ?? "present"}));
    const {error} = await db.from("attendance").upsert(rows,{onConflict:"student_id,course_id,attendance_date"});
    setMessage(error?.message ?? "Attendance saved."); setSaving(false);
  }

  return <main className="container"><nav className="nav"><Link className="brand" href="/instructor"><Brand/></Link><Link className="btn" href="/dashboard">Dashboard</Link></nav>
    <section className="page-head"><h1>Attendance</h1><p>Record attendance for the selected course and date.</p></section>
    <section className="card"><label>Course<select disabled={saving} value={courseId} onChange={e=>setCourseId(e.target.value)}><option value="">Select course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
    <label>Date<input type="date" disabled={saving} value={date} onChange={e=>setDate(e.target.value)}/></label></section>
    {loaded === courseId+date && <section className="card"><h2>Course roster</h2>{students.length ? students.map(s=><label key={s.id}>{s.full_name || s.email || s.id}
      <select disabled={saving} value={statuses[s.id] ?? "present"} onChange={e=>setStatuses({...statuses,[s.id]:e.target.value})}>{["present","absent","late","excused"].map(v=><option key={v}>{v}</option>)}</select></label>) : <p>No enrolled students.</p>}
      {!!students.length && <button className="btn primary" disabled={saving} onClick={save}>Save attendance</button>}</section>}
    {message && <p className="notice" role="status">{message}</p>}</main>;
}
