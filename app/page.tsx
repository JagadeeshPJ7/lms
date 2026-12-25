import Image from "next/image";
import Link from "next/link";
import { Brand, platformName } from "./components/brand";

const features = [
  ["01", "Courses and lessons", "Organize courses into modules and lessons, and see each learner's progress."],
  ["02", "Attendance", "Take attendance by course and date. Students and families see it right away."],
  ["03", "Assignments and grading", "Publish assignments, collect submissions and return scores with feedback."],
  ["04", "Certificates", "Learners claim a certificate as soon as they finish every lesson in a course."],
  ["05", "Families and institutes", "Parents follow their linked students. Institutes manage their own people and courses."],
  ["06", "Career launchpad", "Students compare their skills with openings, build a resume and apply to employers."],
];

export default function Home() {
  return (
    <main className="inavap-home">
      <nav className="nav container">
        <Link href="/" className="brand"><Brand /><small> / LEARNING OS</small></Link>
        <Link className="btn" href="/login">Sign in ↗</Link>
      </nav>
      <section className="container nova-hero">
        <div>
          <div className="eyebrow">Learning reimagined</div>
          <h1>Build skills.<br /><span>Shape your future.</span></h1>
          <p>One workspace for students, families, instructors, institutes and employers, from the first lesson to the first job.</p>
          <div className="actions">
            <Link className="btn primary" href="/login">Enter your workspace →</Link>
            <Link className="btn secondary" href="/demo">Try a sample role</Link>
          </div>
        </div>
        <aside className="nova-preview" aria-label="Illustration of a learning journey">
          <div className="nova-caption">WORKSPACE CONCEPT</div>
          <h2>Your learning journey</h2>
          <div className="nova-orbit" aria-hidden="true">
            <div><Image src="/icon.svg" width={84} height={84} alt="" unoptimized /></div>
          </div>
          <div className="nova-mini"><span>01 / Discover</span><span>02 / Learn</span><span>03 / Grow</span></div>
          <p>Designed around your next milestone.</p>
        </aside>
      </section>
      <section id="features" className="container nova-features">
        <div className="eyebrow">THE PLATFORM</div>
        <h2>Everything in one place.</h2>
        <div className="grid">
          {features.map(([n, title, description]) => (
            <article className="card" key={n}>
              <span className="nova-number">{n} /</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
      <footer className="container nova-footer">
        <span>© {new Date().getFullYear()} {platformName}</span>
        <span className="actions" style={{ margin: 0 }}>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/demo">Try a sample role</Link>
          <Link href="/login">Open workspace →</Link>
        </span>
      </footer>
    </main>
  );
}
