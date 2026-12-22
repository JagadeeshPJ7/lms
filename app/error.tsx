"use client";
import Link from "next/link";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="container">
      <section className="page-head">
        <div className="eyebrow">Something went wrong</div>
        <h1>This page could not be shown.</h1>
        <p>Please try again. If it keeps happening, sign out and back in.</p>
        <div className="actions"><button className="btn primary" onClick={() => reset()}>Try again</button><Link className="btn" href="/dashboard">Go to my workspace</Link></div>
      </section>
    </main>
  );
}
