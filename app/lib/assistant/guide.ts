// Restrict retrieval and destinations to the same navigation items as the
// signed-in workspace. Never follow URLs supplied by a user or a model.
type Module = { label: string; href: string };
type Guide = { question: string; answer: string; terms: string };
const guides: Record<string, Guide> = {
  "/security": {
    question: "How do I set up an authenticator?",
    terms: "security MFA TOTP login sign verification password authenticator factor two 2FA",
    answer: "Open Account security to manage your authenticator. Enter verification codes only on the secure sign-in or setup screen. Never paste a code or recovery secret into chat.",
  },
  "/courses": {
    question: "How do I enroll in a course?",
    terms: "join class classes registration lessons learn register modules study video",
    answer: "Choose Open course, then Enroll in course. Expand a module to see its lessons. Mark each lesson complete as you finish it.",
  },
  "/assignments": {
    question: "Where do I submit my work?",
    terms: "assignment homework deadlines due date project submission upload edit update answer feedback scores grade marks",
    answer: "Find the assignment and check its due date. Enter your answer under Your submission, then choose Submit assignment. You can update it until it’s graded. Scores and feedback appear on the same page.",
  },
  "/attendance": {
    question: "Where can I check my attendance?",
    terms: "presence absent absence late dates missed sessions present percentage",
    answer: "Open Attendance to review each date, course, status and notes. Overview shows the percentage of recorded sessions marked present. Ask your instructor about a missing or incorrect entry.",
  },
  "/certificates": {
    question: "How do I get my certificate?",
    terms: "award claim proof achievement completion finish diploma credentials",
    answer: "Mark every lesson in your enrolled course complete. Choose Claim my certificate on the course page, then open Certificates to see your issued certificates.",
  },
  "/career": {
    question: "How do I build a résumé?",
    terms: "jobs job internships skills apply application CV resume employment opportunities career",
    answer: "Choose Build my resume in Career launchpad to prepare a résumé. You can also search openings by job title, location or skill and track applications there.",
  },
  "/announcements": {
    question: "Where are course updates?",
    terms: "announcement news notices messages bulletin",
    answer: "Open Announcements for general updates and posts from the courses you can access.",
  },
  "/instructor": {
    question: "How do I add an assignment?",
    terms: "teach lesson module course class homework create post publish announcement lessons",
    answer: "In Teaching workspace, open the course you teach. Use its lesson, assignment or announcement form. Review the text and any due date before you publish.",
  },
  "/instructor/attendance": {
    question: "How do I record attendance?",
    terms: "roll call roster class presence absent present late excused date",
    answer: "Select the course and date, then review each student’s status in Course roster. New entries default to present. Check them before choosing Save attendance.",
  },
  "/instructor/grades": {
    question: "How do I give feedback?",
    terms: "grading score grade submission submissions mark marks assess review graded ungraded",
    answer: "Open Grading to see ungraded submissions first. Review the work, enter a score within the displayed maximum and add feedback. Choose Save grade when you’re ready.",
  },
  "/parent": {
    question: "Where can I see my child’s grades?",
    terms: "link linked student child progress family attendance lessons assignments scores feedback grade certificates",
    answer: "Open Student progress and select your linked student. Check Assignments & grades for feedback or the summary for attendance. This view is read-only. Your institute administrator can help if a student is missing.",
  },
  "/business": {
    question: "How do I publish a job?",
    terms: "posting company opening vacancy hire hiring shortlist talent candidates applications recruitment internship applicants",
    answer: "Open Recruitment and complete Post a job. Review the details, then choose Publish job. Use Candidate applications to review applicants for your openings.",
  },
  "/institute": {
    question: "How do I link a parent and student?",
    terms: "parents students family relationship child connect",
    answer: "In Institute center, find Parent access. Choose the parent, student and relationship. Verify both accounts belong to your institute before choosing Link parent and student.",
  },
  "/admin": {
    question: "Where can I review user roles?",
    terms: "person users accounts profile access permissions role status students administrators people",
    answer: "Use Find a person in People & roles to check their institute, role and status. Institute administrators have review access. Only super administrators can manage platform administrator accounts.",
  },
  "/admin/courses": {
    question: "How do I assign an instructor?",
    terms: "create course teacher teach catalog operations archive restore visibility publish",
    answer: "Open Course operations. Choose an instructor when creating a course or use the instructor selector on an existing course. Check the course’s institute and visibility.",
  },
  "/super-admin": {
    question: "How do I set up an organization?",
    terms: "organizations institute business new onboard oversight platform activity audit",
    answer: "Choose New organization in Platform overview and enter its name and type. After creation, link accounts from People & roles. Review changes in Activity.",
  },
};

export function workspaceGuides(items: Module[]) {
  return items.flatMap(item => guides[item.href] ? [{ ...item, ...guides[item.href] }] : []);
}

function tokens(text: string) {
  return new Set(text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[a-z0-9]+/g)
    ?.filter(t => t.length > 2 && !/^(how|who|where|what|when|why|can|the|are|and|for|find|see|about|check|get|add|this|with|give|have|review|that|does|all|from|show|please|your)$/.test(t))
    .map(t => t.replace(/s$/, "")) ?? []);
}

// Rank guide entries by inverse document frequency. Ambiguous queries can
// surface two relevant modules. An out-of-scope query gets no invented answer.
export function findGuides(items: Module[], query: string) {
  const docs = workspaceGuides(items).map(guide => ({
    guide, words: tokens([guide.label, guide.question, guide.terms].join(" ")),
  }));
  const search = [...tokens(query)];
  return docs.map(({ guide, words }) => {
    const score = search.reduce((sum, token) => {
      if (!words.has(token)) return sum;
      const count = docs.filter(doc => doc.words.has(token)).length;
      return sum + Math.log(1 + docs.length / count);
    }, 0);
    return { guide, score };
  }).filter(hit => hit.score > 0).sort((a, b) => b.score - a.score).slice(0, 2).map(hit => hit.guide);
}
