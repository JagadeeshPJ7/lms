import Link from "next/link";
import { Brand } from "../components/brand";

export const metadata = { title: "Privacy Policy | INAVAP" };

const sections = [
  [
    "Account and session information",
    "When you register, you provide a name, email address and password. Supabase handles authentication, including password resets and optional authenticator verification. Browser storage can keep your session active. Sign out on shared devices. Clearing site data may sign you out."
  ],
  [
    "Learning records",
    "You and your institution provide information such as your role, enrollment, lessons completed, attendance, submissions, quiz results, grades and certificates. INAVAP uses these details to deliver courses, record progress and show relevant results to authorized users."
  ],
  [
    "Who can see records",
    "Instructors and administrators use records within their assigned responsibilities. Linked parents can view student progress. If your institution manages your account, ask it about enrollment, access permissions or corrections to official academic records."
  ],
  [
    "Career features",
    "You can enter skills and résumé details. Skills help you compare your profile with openings. Applying creates a record linking your account to a job and tracks application status. The recruiting organization can review applications for its openings. Ask the employer how it handles information it receives."
  ],
  [
    "Hosting and security",
    "Vercel hosts the application and Supabase provides database and authentication services. These services may process technical details such as IP addresses, request times and errors to operate and protect the service. INAVAP uses account and role checks to limit access. No online service can guarantee complete security."
  ],
  [
    "Children and families",
    "If you believe a child’s information was provided without appropriate permission, contact us so we can investigate. A parent or guardian can also ask about access, correction or deletion. For school-managed records, include the institution’s name so we can coordinate with it."
  ],
  [
    "Retention and requests",
    "How long records are needed depends on their purpose, institutional requirements and legal obligations. Closing an account may leave school records intact. To ask about retention or request a copy, correction or deletion, email us with your account email and the type of record. We may need to verify your identity or authority. Do not send passwords, verification codes or student files by email."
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
        <h1 style={{ fontSize: "clamp(30px, 6vw, 48px)", lineHeight: 1.15 }}>Privacy Policy</h1>
        <p>Last updated <time dateTime="2026-12-25">December 25, 2026</time></p>
        <p style={{ marginTop: 20 }}>This policy explains how INAVAP Solutions handles information when you use INAVAP and how to ask about your records.</p>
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
        <Link href="/terms">Terms of Service</Link>
      </footer>
    </main>
  );
}
