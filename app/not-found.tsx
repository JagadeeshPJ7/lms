import Link from "next/link";
import { Brand } from "./components/brand";

export default function NotFound() {
  return (
    <main className="container">
      <nav className="nav"><Link href="/" className="brand"><Brand /></Link></nav>
      <section className="page-head">
        <div className="eyebrow">Page not found</div>
        <h1>We could not find that page.</h1>
        <p>The link may be old or mistyped.</p>
        <div className="actions"><Link className="btn primary" href="/dashboard">Go to my workspace</Link><Link className="btn" href="/">Home</Link></div>
      </section>
    </main>
  );
}
