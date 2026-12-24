"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent,useCallback,useEffect,useState } from "react";
import { supabase } from "../../../lib/supabase";

type Quiz={id:string;title:string;description:string|null;created_at:string};
type Question={id:string;prompt:string;options:string[];position:number};
type Attempt={id:string;student_id:string;score:number;total:number;submitted_at:string;profiles?:{full_name:string|null}|null};
type Draft={prompt:string;options:string[];correct_index:number};
const emptyQuestion=():Draft=>({prompt:"",options:["","","",""],correct_index:0});
export default function CourseQuizzes(){
  const {id}=useParams<{id:string}>();
  const [title,setTitle]=useState("");
  const [coursePublished,setCoursePublished]=useState(false);
  const [manage,setManage]=useState(false);
  const [allowed,setAllowed]=useState(false);
  const [quizzes,setQuizzes]=useState<Quiz[]>([]);
  const [selected,setSelected]=useState("");
  const [questions,setQuestions]=useState<Question[]>([]);
  const [attempts,setAttempts]=useState<Attempt[]>([]);
  const [answers,setAnswers]=useState<Record<string,number>>({});
  const [loading,setLoading]=useState(true);
  const [detailLoading,setDetailLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [draftTitle,setDraftTitle]=useState("");
  const [description,setDescription]=useState("");
  const [draft,setDraft]=useState<Draft[]>([emptyQuestion()]);
  const [creating,setCreating]=useState(false);
  const [retry,setRetry]=useState(0);
  const [detailRetry,setDetailRetry]=useState(0);
  const load=useCallback(async()=>{
    setLoading(true);setError("");setAllowed(false);
    try{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user){location.replace("/login");return;}
      const [p,c,e]=await Promise.all([
        supabase.from("profiles").select("role,organization_id").eq("id",user.id).maybeSingle(),
        supabase.from("courses").select("title,status,instructor_id,organization_id").eq("id",id).maybeSingle(),
        supabase.from("enrollments").select("id").eq("course_id",id).eq("student_id",user.id).eq("status","active").maybeSingle()
      ]);
      if(p.error||c.error||e.error)throw new Error();
      if(!p.data||!c.data){setError("This course is unavailable.");return;}
      const canManage=["admin","super_admin"].includes(p.data.role)||(p.data.role==="instructor"&&c.data.instructor_id===user.id)||(p.data.role==="institute_admin"&&!!c.data.organization_id&&c.data.organization_id===p.data.organization_id);
      if(!canManage&&!(p.data.role==="student"&&!!e.data)){setError("An active course enrollment or course management role is required.");return;}
      setTitle(c.data.title);setCoursePublished(c.data.status==="published");setManage(canManage);
      const list=await supabase.from("quizzes").select("id,title,description,created_at").eq("course_id",id).order("created_at",{ascending:false});
      if(list.error)throw new Error();
      setQuizzes(list.data??[]);setAllowed(true);
    }catch{setError("Unable to load quizzes. Please retry.");}
    finally{setLoading(false);}
  },[id]);
  useEffect(()=>{void load();},[load,retry]);
  useEffect(()=>{
    if(!selected||!allowed){setQuestions([]);setAttempts([]);return;}
    let active=true;
    setDetailLoading(true);setError("");setAnswers({});setQuestions([]);setAttempts([]);
    async function detail(){
      try{
        const [q,a]=await Promise.all([
          supabase.from("quiz_questions").select("id,prompt,options,position").eq("quiz_id",selected).order("position"),
          supabase.from("quiz_attempts").select("id,student_id,score,total,submitted_at,profiles(full_name)").eq("quiz_id",selected).order("submitted_at",{ascending:false})
        ]);
        if(q.error||a.error)throw new Error();
        if(active){setQuestions((q.data??[]) as Question[]);setAttempts((a.data??[]) as unknown as Attempt[]);}
      }catch{if(active)setError("Unable to load this quiz. Please retry.");}
      finally{if(active)setDetailLoading(false);}
    }
    void detail();return()=>{active=false;};
  },[selected,allowed,detailRetry]);
  function editQuestion(i:number,change:Partial<Draft>){setDraft(old=>old.map((q,j)=>i===j?{...q,...change}:q));}
  async function publish(e:FormEvent){
    e.preventDefault();if(busy||!manage||!coursePublished)return;
    if(draft.some(q=>!q.prompt.trim()||q.options.some(o=>!o.trim())||new Set(q.options.map(o=>o.trim().toLowerCase())).size!==q.options.length)){setError("Complete each question with four distinct answer choices.");return;}
    setBusy(true);setError("");setNotice("");
    try{
      const {data,error}=await supabase.rpc("create_course_quiz",{p_course:id,p_title:draftTitle.trim(),p_description:description.trim()||null,p_questions:draft});
      if(error||!data)throw new Error();
      setDraftTitle("");setDescription("");setDraft([emptyQuestion()]);setCreating(false);setNotice("Quiz published.");await load();setSelected(data as string);
    }catch{setError("Quiz could not be published. Check the questions and your course permissions.");}
    finally{setBusy(false);}
  }
  async function submit(e:FormEvent){
    e.preventDefault();if(busy||manage||!selected||!questions.length||questions.some(q=>answers[q.id]===undefined))return;
    setBusy(true);setError("");setNotice("");
    try{
      const {data,error}=await supabase.rpc("submit_course_quiz",{p_quiz:selected,p_responses:answers});
      if(error||!data){if(error?.code==="23505"){setNotice("This quiz has already been submitted.");setDetailRetry(n=>n+1);return;}throw new Error();}
      setNotice("Quiz submitted. Score: "+data.score+" / "+data.total+".");setAnswers({});setDetailRetry(n=>n+1);
    }catch{setError("Unable to submit your quiz. Check enrollment and try again.");}
    finally{setBusy(false);}
  }
  const current=quizzes.find(q=>q.id===selected);
  return <main className="container">
    <section className="page-head"><Link href={"/courses/"+id} className="text-link">← Back to course</Link><div className="eyebrow">Assessments</div><h1>Course quizzes</h1><p>{title}</p></section>
    {error&&<div className="error" role="alert">{error} <button type="button" className="btn" disabled={busy} onClick={()=>allowed?setDetailRetry(n=>n+1):setRetry(n=>n+1)}>Retry</button></div>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    {loading?<div className="card" role="status">Loading quizzes…</div>:allowed&&<>
      {manage&&coursePublished&&!creating&&<div className="actions"><button className="btn primary" onClick={()=>{setCreating(true);setSelected("");setNotice("");setError("");}}>Create quiz</button></div>}
      {creating&&manage&&<form className="card inline-form" onSubmit={publish}>
        <h2>New quiz</h2><p>Each question has four choices and one correct answer. Students receive the total score after one submitted attempt. Published questions are fixed.</p>
        <label htmlFor="quiz-title">Quiz title</label><input id="quiz-title" required maxLength={200} value={draftTitle} onChange={e=>setDraftTitle(e.target.value)} disabled={busy}/>
        <label htmlFor="quiz-description">Instructions (optional)</label><textarea id="quiz-description" maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)} disabled={busy}/>
        {draft.map((q,i)=><fieldset key={i} style={{border:"1px solid var(--border)",borderRadius:14,padding:16,margin:"12px 0",minWidth:0}} disabled={busy}>
          <legend><b>Question {i+1}</b></legend><label htmlFor={"prompt-"+i}>Question</label><textarea id={"prompt-"+i} maxLength={2000} required value={q.prompt} onChange={e=>editQuestion(i,{prompt:e.target.value})}/>
          {q.options.map((o,j)=><div key={j}><label htmlFor={"option-"+i+"-"+j}>Choice {String.fromCharCode(65+j)}</label><input id={"option-"+i+"-"+j} required maxLength={500} value={o} onChange={e=>editQuestion(i,{options:q.options.map((x,k)=>k===j?e.target.value:x)})}/></div>)}
          <label htmlFor={"correct-"+i}>Correct choice</label><select id={"correct-"+i} value={q.correct_index} onChange={e=>editQuestion(i,{correct_index:Number(e.target.value)})}>{q.options.map((_,j)=><option key={j} value={j}>Choice {String.fromCharCode(65+j)}</option>)}</select>
          {draft.length>1&&<button type="button" className="btn" onClick={()=>setDraft(old=>old.filter((_,j)=>j!==i))}>Remove question</button>}
        </fieldset>)}
        <div className="actions"><button type="button" className="btn" disabled={busy||draft.length>=30} onClick={()=>setDraft(old=>[...old,emptyQuestion()])}>+ Add question</button><button className="btn primary" disabled={busy}>{busy?"Publishing…":"Publish quiz"}</button><button type="button" className="btn" disabled={busy} onClick={()=>setCreating(false)}>Cancel</button></div>
      </form>}
      {!creating&&<>
        {!quizzes.length?<div className="card"><p>{manage?"Publish your first quiz for this course.":"No quizzes have been published yet."}</p></div>:<div className="grid" style={{marginTop:20}}>
          {quizzes.map(q=><article className="card" key={q.id}><h3>{q.title}</h3>{q.description&&<p>{q.description}</p>}<button type="button" className={"btn "+(selected===q.id?"primary":"")} onClick={()=>{setSelected(q.id);setNotice("");setError("");}} disabled={busy}>{manage?"View results":"Open quiz"}</button></article>)}
        </div>}
        {current&&<section className="card" style={{marginTop:24}}>
          <h2>{current.title}</h2>
          {detailLoading?<p role="status">Loading assessment…</p>:manage?<>
            <p>{questions.length} question{questions.length!==1?"s":""} · {attempts.length} submitted attempt{attempts.length!==1?"s":""}</p>
            {attempts.length?<div className="table-wrap"><table><thead><tr><th>Student</th><th>Score</th><th>Submitted</th></tr></thead><tbody>{attempts.map(a=><tr key={a.id}><td>{a.profiles?.full_name||"Student"}</td><td>{a.score} / {a.total}</td><td>{new Date(a.submitted_at).toLocaleString()}</td></tr>)}</tbody></table></div>:<p>No student attempts yet.</p>}
          </>:attempts.length?<div role="status"><h3>Quiz completed</h3><p>Score: <strong>{attempts[0].score} / {attempts[0].total}</strong></p><p>Submitted {new Date(attempts[0].submitted_at).toLocaleString()}</p></div>:
          questions.length?<form onSubmit={submit}>
            {questions.map((q,i)=><fieldset key={q.id} disabled={busy} style={{border:"1px solid var(--border)",borderRadius:14,padding:16,margin:"12px 0",minWidth:0}}><legend><b>{i+1}. {q.prompt}</b></legend>
              {q.options.map((option,index)=><label key={index} style={{display:"flex",gap:10,alignItems:"center",padding:"8px 0"}}><input type="radio" name={q.id} required checked={answers[q.id]===index} onChange={()=>setAnswers(old=>({...old,[q.id]:index}))} style={{width:"auto",margin:0}}/>{option}</label>)}
            </fieldset>)}
            <p>Review your answers before submitting. Only one attempt is allowed.</p><button className="btn primary" disabled={busy||questions.some(q=>answers[q.id]===undefined)}>{busy?"Submitting…":"Submit quiz"}</button>
          </form>:<p>No questions available.</p>}
        </section>}
      </>}
    </>}
  </main>;
}
