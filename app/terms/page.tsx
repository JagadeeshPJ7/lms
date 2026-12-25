import Link from "next/link";
import { Brand } from "../components/brand";

export const metadata = { title: "Terms of Service | INAVAP" };

const sections = [
  [
    "Your account",
    "Use an account assigned to you or register with accurate details. Keep your password and verification codes private. Report unexpected access to INAVAP Solutions and your institution promptly."
  ],
  [
    "Learning and family access",
    "Follow your institution’s rules for coursework, assessment and academic integrity. Instructors and institutions manage grades, attendance and course requirements. Ask your instructor about a disputed result. Parents may view records only for students they are authorized to follow."
  ],
  [
    "Responsible use",
    "Use only the accounts, courses and records your role permits. Do not impersonate others, bypass access controls, disrupt the service, harass people or share private records without permission. Administrators must check role assignments and family links."
  ],
  [
    "Course materials and submissions",
    "Upload only work you have permission to share. You retain the rights you hold in your work. You allow INAVAP Solutions to store and display it as needed to provide the features you use, including sharing submissions with authorized reviewers. Respect the rights of course authors and other learners."
  ],
  [
    "Career tools and AI",
    "Employers must post genuine opportunities and use application information only for authorized recruiting. A skills match or certificate does not guarantee a job. Where AI tools are available, check their output, follow your institution’s rules and keep confidential information out of prompts."
  ],
  [
    "Service access and responsibility",
    "Access can change when your enrollment, role or account status changes. Access may be restricted to address misuse or protect users. Contact us if you believe a restriction is incorrect. Service interruptions can occur. Keep copies of important work. These terms preserve rights and remedies that applicable law does not allow you to waive."
  ]
];

export default function LegalPage() {
  return (
    <main className="container" style={{ maxWidth: 800, paddingBottom: 48, overflowWrap: "anywhere" }}>
      <nav className="nav" aria-label="Main">
        <Link href="/" className="brand"><Brand /></Link>
        <Link href="/login" className="text-link">Sign in</Link>
      </nav>
      <article className="card" style={{ padding: "clamp(18px, 5vw, 48px)" }}>
        <p className="eyebrow">INAVAP Solutions</p>
        <h1 style={{ fontSize: "clamp(30px, 6vw, 48px)", lineHeight: 1.15 }}>Terms of Service</h1>
        <p>Last updated <time dateTime="2026-12-25">December 25, 2026</time></p>
        <p style={{ marginTop: 20 }}>These terms cover your use of INAVAP, the learning and career platform operated by INAVAP Solutions.</p>
        {sections.map(([heading, body]) => (
          <section key={heading}>
            <h2 style={{ margin: "28px 0 8px", fontSize: 21 }}>{heading}</h2>
            <p>{body}</p>
          </section>
        ))}
        <h2 style={{ margin: "28px 0 8px", fontSize: 21 }}>Contact INAVAP Solutions</h2>
        <a style={{ color: "var(--primary)", textDecoration: "underline" }} href="mailto:INAVAP.solutions@gmail.com">INAVAP.solutions@gmail.com</a>
      </article>
      <footer className="nova-footer">
        <Link href="/">Back to INAVAP</Link>
        <Link href="/privacy">Privacy Policy</Link>
      </footer>
    </main>
  );
}
