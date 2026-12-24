import { business, course, deny, invalid, person, rows, type Context, type Row } from "./access";
import { allowed, tasks, type Task, type Values } from "./catalog";

const date = (value: string) => new Date(value).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const list = (lines: string[]) => lines.length ? lines.slice(0, 20).map(x => "• " + x).join("\n") +
  (lines.length > 20 ? "\nShowing the first 20 matches. Open the module to see more." : "") : "No matching records found.";
const match = (v: Values, ...parts: unknown[]) => !v.search || parts.join(" ").toLowerCase().includes(v.search.toLowerCase());
const title = (row: Row) => row.courses?.title || "Course";
const display = (p: Row) => p?.full_name || p?.email || "Unnamed account";
const metrics = (data: Row[]) => {
  const present = data.filter(a => a.status === "present").length;
  return data.length ? present + " of " + data.length + " recorded sessions present (" + Math.round(present * 100 / data.length) + "%)." : "No attendance recorded.";
};
const grade = (records: Row[]) => {
  const pts = records.filter(a => a.submission?.score != null && Number(a.max_score) > 0);
  const total = pts.reduce((sum, a) => sum + Number(a.max_score), 0);
  const earned = pts.reduce((sum, a) => sum + Number(a.submission.score), 0);
  return total ? earned + " / " + total + " points (" + Math.round(earned * 100 / total) + "%) on graded work." : "No graded work yet.";
};

// Do not turn a truncated query into a misleading grade or attendance percentage.
function complete(records: Row[]) {
  if (records.length > 500) invalid("Too many records to summarize here. Open the full module.");
  return records;
}

async function academic(ctx: Context, task: Task, v: Values) {
  const { db, role, id } = ctx;
  let student = id;
  let heading = "";
  if (role === "parent") {
    const ids = complete(await rows(db.from("parent_student_links").select("student_id").eq("parent_id", id).limit(501))).map(l => l.student_id);
    if (!ids.length) return "No student is linked to your account. Ask your institute administrator to link the correct student.";
    const children = await rows(db.from("profiles").select("id,full_name").in("id", ids).eq("role", "student").limit(501));
    if (!v.student && children.length > 1) return "Choose a linked student by name in Tasks.\n" + list(children.map(display));
    const child = v.student ? await person(ctx, v.student, "student", ids) : children[0];
    if (!child || !ids.includes(child.id)) deny();
    student = child.id;
    heading = display(child) + "\n";
  }
  if (task === "certificates") {
    const certs = await rows(db.from("certificates").select("certificate_number,issued_at,courses(title)")
      .eq("student_id", student).order("issued_at", { ascending: false }).limit(21));
    return heading + list(certs.map(c => title(c) + " · " + c.certificate_number + " · " + date(c.issued_at)));
  }
  const enrollment = complete(await rows(db.from("enrollments").select("course_id,courses(title)")
    .eq("student_id", student).eq("status", "active").limit(501)));
  const ids = enrollment.map(row => row.course_id);
  if (!ids.length) return heading + "No active enrollments.";
  const courseTitle = (id: string) => title(enrollment.find(r => r.course_id === id) ?? {});
  const attendance = task === "progress" || task === "attendance"
    ? complete(await rows(db.from("attendance").select("course_id,status,attendance_date").eq("student_id", student)
      .in("course_id", ids).order("attendance_date", { ascending: false }).limit(501))) : [];
  if (task === "attendance") return heading + metrics(attendance) + (attendance.length ? "\n" +
    list(attendance.map(a => date(a.attendance_date) + " · " + courseTitle(a.course_id) + " · " + a.status)) : "");
  const [work, submitted] = await Promise.all([
    rows(db.from("assignments").select("id,course_id,title,due_at,max_score").in("course_id", ids)
      .order("due_at", { ascending: true, nullsFirst: false }).limit(501)),
    rows(db.from("submissions").select("assignment_id,score,feedback").eq("student_id", student).limit(501)),
  ]);
  const byAssignment = new Map(complete(submitted).map(s => [s.assignment_id, s]));
  const items: Row[] = complete(work).map(a => ({ ...a, submission: byAssignment.get(a.id) }));
  const pending = items.filter(a => !a.submission);
  if (task === "grades") {
    const graded = items.filter(a => a.submission?.score != null);
    return heading + grade(graded) + (graded.length ? "\n" + list(graded.map(a =>
      courseTitle(a.course_id) + " · " + a.title + " · " + a.submission.score + "/" + a.max_score +
      (a.submission.feedback ? "\n" + a.submission.feedback.slice(0, 500) : ""))) : "");
  }
  if (task === "deadlines") return heading + (pending.length ? list(pending.map(a =>
    courseTitle(a.course_id) + " · " + a.title + " · " + (a.due_at ?
      (Date.parse(a.due_at) < Date.now() ? "Past due " : "Due ") + new Date(a.due_at).toISOString().slice(0,16).replace("T"," ") + " UTC" : "No deadline"))) : "No pending assignments.");
  return heading + [ids.length + " active course(s). " + pending.length + " pending assignment(s).", metrics(attendance), grade(items),
    list(enrollment.map(c => title(c) + " · " + grade(items.filter(a => a.course_id === c.course_id))))].join("\n");
}

// Only this formatted result goes to the signed-in browser. It never enters the model conversation.
export async function lookup(ctx: Context, task: Task, v: Values) {
  if (!allowed(ctx.role, task) || tasks[task].write) deny();
  const { db, role, id, org } = ctx;
  switch (task) {
    case "attendance": case "grades": case "progress": case "certificates": case "deadlines":
      return academic(ctx, task, v);
    case "courses": {
      let q = db.from("courses").select("id,title,level,status,organization_id,instructor_id").order("title");
      if (role === "instructor") q = org ? q.eq("instructor_id", id).eq("organization_id", org) : q.eq("instructor_id", id).is("organization_id", null);
      if (role === "institute_admin") { if (!org) deny(); q = q.eq("organization_id", org); }
      if (role === "student") q = q.eq("status", "published");
      const data = complete(await rows(q.limit(501))).filter(c => match(v, c.title) &&
        (role !== "student" || !c.organization_id || c.organization_id === org));
      return list(data.map(c => [c.title, c.level, c.status].filter(Boolean).join(" · ")));
    }
    case "announcements": {
      const data = await rows(db.from("announcements").select("title,message,created_at,courses(title)")
        .order("created_at", { ascending: false }).limit(21));
      return list(data.map(a => date(a.created_at) + " · " + a.title + "\n" + a.message.slice(0, 600)));
    }
    case "lessons": case "roster": case "submissions": case "quizzes": {
      if (!v.course) invalid("Enter the course title in Tasks.");
      const c = await course(ctx, v.course);
      if (task === "quizzes") {
        const quizzes = complete(await rows(db.from("quizzes").select("id,title").eq("course_id", c.id)
          .order("created_at", { ascending: false }).limit(501)));
        if (!quizzes.length) return "No quizzes in this course.";
        let q = db.from("quiz_attempts").select("quiz_id,score,total").in("quiz_id", quizzes.map(a => a.id));
        if (role === "student") q = q.eq("student_id", id);
        const scores = complete(await rows(q.limit(501)));
        return list(quizzes.map(quiz => {
          const attempts = scores.filter(a => a.quiz_id === quiz.id);
          const earned = attempts.reduce((sum, a) => sum + a.score, 0);
          const total = attempts.reduce((sum, a) => sum + a.total, 0);
          const summary = role === "student" ? (total ? earned + "/" + total : "Not attempted")
            : attempts.length + " attempts" + (total ? " · " + Math.round(100 * earned / total) + "% average" : "");
          return quiz.title + " · " + summary;
        }));
      }
      if (task === "lessons") {
        const data = await rows(db.from("lessons").select("title,content").eq("course_id", c.id).order("sort_order").limit(21));
        return list(data.map(l => l.title + (l.content ? "\n" + l.content.slice(0, 500) : "")));
      }
      const ids = complete(await rows(db.from("enrollments").select("student_id")
        .eq("course_id", c.id).eq("status", "active").limit(501))).map(e => e.student_id);
      if (!ids.length) return "No active enrollments.";
      const students = await rows(db.from("profiles").select("id,full_name,email").in("id", ids).eq("role","student").limit(501));
      if (task === "roster") return list(students.map(display));
      const work = complete(await rows(db.from("assignments").select("id,title").eq("course_id", c.id).limit(501)));
      if (!work.length) return "No assignments in this course.";
      const data = await rows(db.from("submissions").select("student_id,assignment_id,submitted_at,score,submission_text")
        .in("student_id", ids).in("assignment_id", work.map(a => a.id)).order("submitted_at", { ascending: false }).limit(21));
      return list(data.map(s => [students.find(p => p.id === s.student_id)?.full_name || "Student",
        work.find(a => a.id === s.assignment_id)?.title, s.score ?? "Ungraded"].join(" · ") + "\n" + (s.submission_text ?? "").slice(0, 400)));
    }
    case "people": {
      let q = db.from("profiles").select("full_name,email,role,status").order("full_name");
      if (role === "institute_admin") { if (!org) deny(); q = q.eq("organization_id", org); }
      const data = complete(await rows(q.limit(501))).filter(p => match(v, p.full_name, p.role, p.email));
      return list(data.map(p => [display(p), p.role.replaceAll("_"," "), p.status].join(" · ")));
    }
    case "organizations": {
      const data = complete(await rows(db.from("organizations").select("name,type,status").order("name").limit(501)));
      return list(data.filter(o => match(v, o.name, o.type, o.status)).map(o => [o.name, o.type, o.status].join(" · ")));
    }
    case "activity": {
      const data = await rows(db.from("audit_logs").select("created_at,action,entity_type").order("created_at", { ascending: false }).limit(21));
      return list(data.map(a => [date(a.created_at), a.action, a.entity_type].join(" · ")));
    }
    case "jobs": case "applications": case "candidates": {
      let q = db.from("job_postings").select("id,title,status,location,skills,expires_at").order("created_at", { ascending: false });
      if (role === "business") q = q.eq("organization_id", await business(ctx));
      if (role === "student" && task === "jobs") q = q.eq("status", "open");
      const jobs = complete(await rows(q.limit(501)));
      if (task === "jobs") return list(jobs.filter(j => match(v, j.title, j.skills, j.location) &&
        (role === "business" || !j.expires_at || Date.parse(j.expires_at) > Date.now()))
        .map(j => [j.title, j.location, j.status, j.skills?.join(", ")].filter(Boolean).join(" · ")));
      if (!jobs.length && role === "business") return "No job postings.";
      let apps = db.from("job_applications").select("job_id,candidate_id,status").order("created_at", { ascending: false });
      apps = role === "student" ? apps.eq("candidate_id", id) : apps.in("job_id", jobs.map(j => j.id));
      const data = complete(await rows(apps.limit(501)));
      const people = role === "business" && data.length ? await rows(db.from("profiles").select("id,full_name")
        .in("id", [...new Set(data.map(a => a.candidate_id))]).limit(501)) : [];
      return list(data.map(a => [people.find(p => p.id === a.candidate_id)?.full_name,
        jobs.find(j => j.id === a.job_id)?.title ?? "Job", a.status].filter(Boolean).join(" · ")).filter(line => match(v, line)));
    }
    default: deny();
  }
}
