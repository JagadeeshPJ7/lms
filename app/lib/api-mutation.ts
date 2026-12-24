import { supabase } from "./supabase";
// Browser requests use the caller's authentic session. Never pass a service key.
export async function apiMutation(resource:"enrollments"|"assignments"|"submissions",method:"POST"|"PATCH",payload:Record<string,unknown>):Promise<{error:{message:string}|null}> {
  try{
    const {data:{session},error}=await supabase.auth.getSession();
    if(error||!session){location.replace("/login");return{error:{message:"Sign in to continue."}};}
    const response=await fetch("/api/v1/"+resource,{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify(payload),cache:"no-store"});
    if(response.status===401){location.replace("/login");return{error:{message:"Your session expired."}};}
    if(!response.ok){const result=await response.json().catch(()=>null);return{error:{message:result?.error?.message||"Unable to save. Please try again."}};}
    return{error:null};
  }catch{return{error:{message:"Unable to connect. Please try again."}};}
}
