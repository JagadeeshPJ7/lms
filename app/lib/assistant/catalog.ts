// The model can propose an entry in this catalogue. It cannot specify a URL,
// database query, user ID, authorization scope or confirmation token.
export const roles = ["student", "parent", "instructor", "institute_admin", "admin", "super_admin", "business"] as const;
export type Role = typeof roles[number];
export function isRole(s: unknown): s is Role {
  return typeof s === "string" && roles.some(r => r === s);
}
const learners: Role[] = ["student", "parent"];
const admins: Role[] = ["institute_admin", "admin", "super_admin"];
const platform: Role[] = ["admin", "super_admin"];
const teachers: Role[] = ["instructor", ...admins];
const classStaff: Role[] = ["instructor", ...platform];

export const fields = {
  course: "Course title", title: "Title", description: "Description", text: "Text",
  student: "Student name or email", parent: "Parent name or email", person: "Account name or email",
  organization: "Exact organization name", instructor: "Instructor name or email",
  module: "Module title", lesson: "Lesson title", assignment: "Assignment title",
  category: "Category", level: "Course level", due: "Due date and time", maxScore: "Maximum points",
  score: "Score", feedback: "Feedback", date: "Attendance date", attendance: "Attendance status",
  progress: "Lesson status", courseStatus: "Course status", orgStatus: "Organization status",
  accountRole: "New role", relationship: "Relationship", type: "Organization type",
  job: "Job title", skills: "Skills, separated by commas", employment: "Employment type",
  location: "Location", candidate: "Candidate name or email", stage: "Application status",
  headline: "Headline", bio: "Summary", experience: "Experience", education: "Education",
  search: "Search term", video: "Video link", questions: "Questions and answers",
};
export type Field = keyof typeof fields;
export type Values = Partial<Record<Field, string>>;
export const choices: Partial<Record<Field, readonly string[]>> = {
  level: ["Beginner", "Intermediate", "Advanced"],
  attendance: ["present", "absent", "late", "excused"],
  progress: ["complete", "incomplete"], courseStatus: ["published", "archived"],
  orgStatus: ["active", "suspended"], accountRole: roles, type: ["institute", "business", "platform"],
  employment: ["Full-time", "Part-time", "Contract", "Internship"],
  stage: ["submitted", "reviewing", "shortlisted", "rejected", "hired"],
};
type Spec = { title: string; roles: Role[]; write: boolean; required: Field[]; optional: Field[] };
function read(title: string, roles: Role[], optional: Field[] = [], required: Field[] = []): Spec {
  return { title, roles, write: false, required, optional };
}
function change(title: string, roles: Role[], required: Field[], optional: Field[] = []): Spec {
  return { title, roles, write: true, required, optional };
}
export const tasks = {
  progress: read("Show academic progress", learners, ["student"]),
  deadlines: read("List pending assignments", learners, ["student"]),
  grades: read("Show grades and feedback", learners, ["student"]),
  attendance: read("Check attendance", learners, ["student"]),
  certificates: read("Find certificates", learners, ["student"]),
  courses: read("Find courses", ["student", ...teachers], ["search"]),
  announcements: read("Show announcements", [...learners, ...teachers]),
  lessons: read("Show course lessons", ["student", ...teachers], [], ["course"]),
  quizzes: read("Show quizzes and scores", ["student", ...teachers], [], ["course"]),
  jobs: read("Find jobs", ["student", "business"], ["search"]),
  applications: read("Track job applications", ["student", "business"]),
  roster: read("List enrolled students", classStaff, [], ["course"]),
  submissions: read("Review submissions", classStaff, [], ["course"]),
  people: read("Find people and roles", admins, ["search"]),
  organizations: read("List organizations", ["super_admin"], ["search"]),
  activity: read("Review recent activity", ["super_admin"]),
  candidates: read("Find applicants", ["business"], ["search"]),
  enroll: change("Enroll in a course", ["student"], ["course"]),
  markLesson: change("Update lesson progress", ["student"], ["course", "lesson", "progress"]),
  claim: change("Claim my certificate", ["student"], ["course"]),
  submit: change("Submit my own work", ["student"], ["course", "assignment", "text"]),
  apply: change("Apply for a job", ["student"], ["job"]),
  resume: change("Update career profile", ["student"], [], ["headline", "bio", "education", "experience", "skills"]),
  addModule: change("Add a course module", teachers, ["course", "title"], ["description"]),
  addLesson: change("Add a lesson", teachers, ["course", "module", "title"], ["text", "video"]),
  addQuiz: change("Publish a quiz", teachers, ["course", "title", "questions"], ["description"]),
  addAssignment: change("Publish an assignment", teachers, ["course", "title", "maxScore"], ["description", "due"]),
  announce: change("Post a course announcement", teachers, ["course", "title", "text"]),
  editCourse: change("Edit course details", classStaff, ["course"], ["title", "description", "level", "category"]),
  recordAttendance: change("Record attendance", classStaff, ["course", "student", "date", "attendance"]),
  grade: change("Grade a submission", classStaff, ["course", "assignment", "student", "score"], ["feedback"]),
  createCourse: change("Create a course", admins, ["title", "level"], ["description", "category", "organization", "instructor"]),
  assignTeacher: change("Assign an instructor", admins, ["course", "instructor"]),
  courseStatus: change("Archive or restore a course", admins, ["course", "courseStatus"]),
  linkFamily: change("Link parent and student", ["institute_admin"], ["parent", "student", "relationship"]),
  changeRole: change("Change a user’s role", platform, ["person", "accountRole"]),
  moveUser: change("Change a user’s institute", platform, ["person", "organization"]),
  createOrg: change("Create an organization", ["super_admin"], ["organization", "type"]),
  setOrgStatus: change("Suspend or reactivate an organization", ["super_admin"], ["organization", "orgStatus"]),
  postJob: change("Publish a job", ["business"], ["title", "description", "employment"], ["location", "skills"]),
  moveApplication: change("Change application status", ["business"], ["job", "candidate", "stage"]),
};
export type Task = keyof typeof tasks;
export function allowed(role: Role, task: unknown): task is Task {
  return typeof task === "string" && Object.hasOwn(tasks, task) && tasks[task as Task].roles.includes(role);
}
export function available(role: Role) {
  return (Object.keys(tasks) as Task[]).filter(id => allowed(role, id));
}
export function taskFields(role: Role, task: Task) {
  const spec = tasks[task];
  return [...spec.required, ...spec.optional].filter(field =>
    !(role === "student" && field === "student") &&
    !(role === "institute_admin" && field === "organization"));
}
export function options(role: Role, field: Field) {
  return field === "accountRole" && role !== "super_admin"
    ? roles.filter(r => r !== "admin" && r !== "super_admin") : choices[field];
}
export function maxLength(field: Field) {
  if (field === "title") return 200;
  if (field === "questions") return 12000;
  return ["text", "description", "feedback", "bio", "experience", "education"].includes(field) ? 6000 : 250;
}
export function pickValues(role: Role, task: Task, input: unknown): Values | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const keys = taskFields(role, task);
  const values: Values = {};
  for (const [key, value] of Object.entries(input)) {
    const field = keys.find(k => k === key);
    if (!field || typeof value !== "string" || value.length > maxLength(field)) return null;
    if (!value.trim()) continue;
    if (options(role, field) && !options(role, field)!.includes(value.trim())) return null;
    values[field] = value.trim();
  }
  return values;
}
