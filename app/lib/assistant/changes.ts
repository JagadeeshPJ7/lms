import { business, course, deny, invalid, one, pattern, person, platform, Problem, rows, type Context, type Row } from "./access";
import { allowed, fields, taskFields, tasks, type Field, type Task, type Values } from "./catalog";

type Mutation = PromiseLike<{ data: unknown; error: unknown }>;
export type Plan = {
  review: string;
  targets: unknown[];
  apply: (requestId: string) => Mutation;
};
function points(value: string) {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(value)) invalid("Enter a valid score with at most two decimal places.");
  return Number(value);
}
function validDate(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}
function pick(values: Values, fields: Field[]) {
  const out: Row = {};
  for (const field of fields) if (values[field]) out[field] = values[field];
  if (!Object.keys(out).length) invalid("Enter at least one field to update.");
  return out;
}
function skills(input: string) {
  return [...new Set(input.split(",").map(x => x.trim()).filter(Boolean))];
}
function name(p: Row) { return [p.full_name, p.email].filter(Boolean).join(" · "); }

// A human-readable quiz format lets faculty check the key before publishing.
// The existing database function stores the key privately and assigns scores.
function parseQuiz(input: string) {
  const blocks = input.trim().split(/\r?\n\s*\r?\n/);
  if (blocks.length > 30) invalid("Use at most 30 questions.");
  return blocks.map((block, i) => {
    const [prompt, ...answers] = block.split(/\r?\n/).map(line => line.trim());
    const options = answers.map(s => s.replace(/^\*\s*/, ""));
    const correct = answers.filter(s => s.startsWith("*"));
    if (!prompt || prompt.length > 2000 || options.length < 2 || options.length > 6 || correct.length !== 1 ||
        options.some(s => !s || s.length > 500) || new Set(options.map(s => s.toLowerCase())).size !== options.length)
      invalid("Check question " + (i + 1) + ". Use 2–6 distinct answers and mark one with *.");
    return { prompt, options, correct_index: answers.indexOf(correct[0]) };
  });
}

export async function prepare(ctx: Context, task: Task, values: Values): Promise<Plan> {
  const { id, role, org, db } = ctx;
  if (!allowed(role, task) || !tasks[task].write) deny();
  const v = values as Record<Field, string>;
  for (const f of tasks[task].required) if (!v[f]) invalid("Enter " + fields[f].toLowerCase() + ".");
  const targets: unknown[] = [taskFields(role, task).map(f => [f, values[f]])];
  const details = taskFields(role, task).filter(f => v[f]).map(f => fields[f] + " · " + v[f]);
  function plan(apply: Plan["apply"], note?: string): Plan {
    return { targets, review: [tasks[task].title, ...details, note].filter(Boolean).join("\n"), apply };
  }
  const insert = (table: string, data: Row, note?: string) => plan(requestId =>
    db.from(table).insert({ ...data, id: requestId }).select("id").single(), note);
  const findOrg = async () => one(await rows(db.from("organizations").select("id,name,status")
    .ilike("name", pattern(v.organization)).limit(2)), "organization");
  const findNamed = async (table: string, label: string, title: string, courseId: string) =>
    one(await rows(db.from(table).select(table === "assignments" ? "id,title,max_score" : "id,title")
      .eq("course_id", courseId).ilike("title", pattern(title)).limit(2)), label);

  switch (task) {
    case "createOrg":
      return insert("organizations", { name: v.organization, type: v.type });
    case "setOrgStatus": {
      const o = await findOrg();
      if (o.status === v.orgStatus) invalid("This organization already has that status.");
      targets.push(o.id, o.status);
      return plan(() => db.rpc("set_organization_status", { p_org: o.id, p_status: v.orgStatus }),
        "Current status · " + o.status + "\nThis affects access for the entire organization.");
    }
    case "changeRole": case "moveUser": {
      const p = await person(ctx, v.person);
      if (p.id === id || (role !== "super_admin" && (platform(p.role) || (v.accountRole && platform(v.accountRole as Context["role"]))))) deny();
      targets.push(p.id, p.role, p.organization_id);
      const update = task === "changeRole" ? { role: v.accountRole } :
        { organization_id: v.organization.toLowerCase() === "none" ? null : (await findOrg()).id };
      targets.push(update);
      if (update.role === p.role || ("organization_id" in update && update.organization_id === p.organization_id)) invalid("This account already has that setting.");
      return plan(() => db.from("profiles").update(update).eq("id", p.id).eq("role", p.role).select("id").single(),
        "Account · " + name(p) + "\nCurrent role · " + p.role + "\nThis changes the user’s access.");
    }
    case "linkFamily": {
      if (!org) deny();
      const [parent, student] = await Promise.all([person(ctx, v.parent, "parent"), person(ctx, v.student, "student")]);
      if (parent.organization_id !== org || student.organization_id !== org) deny();
      targets.push(parent.id, student.id);
      return plan(() => db.from("parent_student_links").upsert({ parent_id: parent.id, student_id: student.id,
        relationship: v.relationship }, { onConflict: "parent_id,student_id" }).select("id").single(),
        name(parent) + " will be able to view academic records for " + name(student) + ".");
    }
    case "resume": {
      const data = pick(values, ["headline", "bio", "education", "experience", "skills"]);
      if (data.skills) data.skills = skills(data.skills);
      return plan(() => db.from("candidate_profiles").upsert({ profile_id: id, ...data },
        { onConflict: "profile_id" }).select("profile_id").single(), "Authorized recruiters may see your updated profile.");
    }
    case "postJob": {
      const organization_id = await business(ctx);
      targets.push(organization_id);
      return insert("job_postings", { organization_id, posted_by: id, title: v.title, description: v.description,
        location: v.location || null, employment_type: v.employment, skills: skills(v.skills ?? ""), status: "open" });
    }
    case "apply": case "moveApplication": {
      let q = db.from("job_postings").select("id,title,status,expires_at,organization_id").ilike("title", pattern(v.job));
      if (task === "moveApplication") q = q.eq("organization_id", await business(ctx));
      else q = q.eq("status", "open");
      const job = one(await rows(q.limit(2)), "job");
      targets.push(job.id, job.status);
      if (task === "apply") {
        if (job.status !== "open" || (job.expires_at && Date.parse(job.expires_at) <= Date.now())) invalid("This job is closed.");
        return insert("job_applications", { candidate_id: id, job_id: job.id, status: "submitted" },
          "The employer will receive your application and can view your candidate profile.");
      }
      const applicant = await person(ctx, v.candidate);
      const app = one(await rows(db.from("job_applications").select("id,status").eq("job_id", job.id)
        .eq("candidate_id", applicant.id).limit(2)), "application");
      targets.push(app.id, app.status);
      return plan(() => db.from("job_applications").update({ status: v.stage }).eq("id", app.id)
        .eq("status", app.status).select("id").single(), name(applicant) + " · currently " + app.status);
    }
    case "createCourse": {
      const organization_id = role === "institute_admin" ? org :
        v.organization ? (await findOrg()).id : null;
      if (role === "institute_admin" && !organization_id) deny();
      const teacher = v.instructor ? await person(ctx, v.instructor, "instructor") : null;
      if (teacher && organization_id && teacher.organization_id !== organization_id) deny();
      targets.push(organization_id, teacher?.id);
      return insert("courses", { title: v.title, description: v.description || null, category: v.category || null,
        level: v.level, status: "published", instructor_id: teacher?.id ?? null, organization_id },
        organization_id ? "Visible to the selected institute." : "Visible to everyone on INAVAP.");
    }
  }

  const c = await course(ctx, v.course, task === "enroll");
  targets.push(c.id, c.status, c.instructor_id, c.organization_id);
  if (task !== "courseStatus" && c.status === "archived") invalid("Restore this course before making changes.");
  const course_id = c.id;
  switch (task) {
    case "enroll": return insert("enrollments", { course_id, student_id: id, status: "active" });
    case "claim":
      return plan(() => db.rpc("issue_course_certificate", { p_student: id, p_course: course_id }),
        "INAVAP will verify completion before issuing the certificate.");
    case "markLesson": {
      const lesson = await findNamed("lessons", "lesson", v.lesson, course_id);
      const completed = v.progress === "complete";
      targets.push(lesson.id);
      return plan(() => db.from("lesson_progress").upsert({ student_id: id, lesson_id: lesson.id, completed,
        completed_at: completed ? new Date().toISOString() : null }, { onConflict: "student_id,lesson_id" }).select("id").single());
    }
    case "addModule": case "addLesson": {
      const moduleId = task === "addLesson" ? (await findNamed("course_modules", "module", v.module, course_id)).id : null;
      const table = moduleId ? "lessons" : "course_modules";
      let q = db.from(table).select("sort_order").eq("course_id", course_id).order("sort_order", { ascending: false, nullsFirst: false });
      if (moduleId) q = q.eq("module_id", moduleId);
      const last = await rows(q.limit(1));
      const sort_order = (last[0]?.sort_order ?? 0) + 1;
      targets.push(moduleId, sort_order);
      if (v.video && !/^https?:\/\/[^\s]+$/i.test(v.video)) invalid("Use an HTTP or HTTPS video link.");
      return insert(table, { course_id, title: v.title, sort_order, ...(moduleId ?
        { module_id: moduleId, content: v.text || null, video_url: v.video || null } : { description: v.description || null }) });
    }
    case "addQuiz": {
      if (c.status !== "published") deny();
      if (v.description && v.description.length > 4000) invalid("Limit the quiz description to 4,000 characters.");
      const questions = parseQuiz(v.questions);
      return plan(() => db.rpc("create_course_quiz", { p_course: course_id, p_title: v.title,
        p_description: v.description || null, p_questions: questions }),
        "Check every answer marked * before publishing. Enrolled students get one attempt.");
    }
    case "addAssignment": {
      if (c.status !== "published") deny();
      const max_score = points(v.maxScore);
      if (!max_score || max_score > 100000) invalid("Enter a maximum above zero and no more than 100,000.");
      if (v.due && (!validDate(v.due.slice(0,10)) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(v.due) ||
        !Number.isFinite(Date.parse(v.due)))) invalid("Choose a valid due date and time.");
      return insert("assignments", { course_id, title: v.title, description: v.description || null,
        due_at: v.due ? new Date(v.due).toISOString() : null, max_score });
    }
    case "announce":
      return insert("announcements", { course_id, title: v.title, message: v.text, created_by: id }, "Visible to people with access to this course.");
    case "editCourse": case "courseStatus": case "assignTeacher": {
      let update: Row;
      if (task === "editCourse") update = pick(values, ["title", "description", "level", "category"]);
      else if (task === "courseStatus") update = { status: v.courseStatus };
      else {
        const teacher = v.instructor.toLowerCase() === "none" ? null : await person(ctx, v.instructor, "instructor");
        if (teacher && c.organization_id && c.organization_id !== teacher.organization_id) deny();
        update = { instructor_id: teacher?.id ?? null };
      }
      targets.push(update);
      return plan(() => db.from("courses").update(update).eq("id", course_id).eq("status", c.status).select("id").single(),
        "Course · " + c.title + " · " + c.status);
    }
    case "submit": case "recordAttendance": case "grade": {
      const student = task === "submit" ? null : await person(ctx, v.student, "student");
      const student_id = student?.id ?? id;
      if (student) {
        if (c.organization_id && student.organization_id !== c.organization_id) deny();
        one(await rows(db.from("enrollments").select("id").eq("student_id", student_id).eq("course_id", course_id)
          .eq("status", "active").limit(2)), "active enrollment");
      }
      targets.push(student_id);
      if (task === "recordAttendance") {
        if (!validDate(v.date)) invalid("Enter a valid attendance date.");
        const current = await rows(db.from("attendance").select("id,status").eq("student_id", student_id)
          .eq("course_id", course_id).eq("attendance_date", v.date).limit(1));
        targets.push(current[0]);
        return plan(() => db.from("attendance").upsert({ course_id, student_id, status: v.attendance, attendance_date: v.date },
          { onConflict: "student_id,course_id,attendance_date" }).select("id").single(),
          name(student!) + " · " + (current[0] ? "replaces " + current[0].status : "new entry"));
      }
      const a = await findNamed("assignments", "assignment", v.assignment, course_id);
      const found = await rows(db.from("submissions").select("id,score,feedback,submitted_at,submission_text")
        .eq("student_id", student_id).eq("assignment_id", a.id).limit(2));
      targets.push(a.id, a.max_score, found[0]);
      if (task === "submit") {
        if (found[0]?.score != null) invalid("This submission is already graded.");
        if (found.length) return plan(() => db.from("submissions").update({ submission_text: v.text })
          .eq("id", found[0].id).eq("student_id", id).is("score", null).select("id").single(), "Replaces your existing ungraded answer.");
        return insert("submissions", { assignment_id: a.id, student_id: id, submission_text: v.text });
      }
      const s = one(found, "submission");
      const score = points(v.score);
      if (score > Number(a.max_score ?? 100)) invalid("Score exceeds the maximum of " + (a.max_score ?? 100) + ".");
      return plan(() => db.from("submissions").update({ score, ...(v.feedback ? { feedback: v.feedback } : {}) })
        .eq("id", s.id).eq("assignment_id", a.id).eq("student_id", student_id).select("id").single(),
        name(student!) + " · previous score " + (s.score ?? "ungraded") + " · maximum " + (a.max_score ?? 100));
    }
    default: deny();
  }
}

export async function execute(plan: Plan, requestId: string) {
  const { error } = await plan.apply(requestId);
  if (error) throw new Problem(409, "The change couldn’t be confirmed. Refresh the module to check the record and your permissions before retrying.");
}
