"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { Brand, platformName } from "../components/brand";

type Mode = "signin" | "signup" | "reset";

const titles: Record<Mode, [string, string]> = {
  signin: ["Sign in", "Use your account to continue."],
  signup: ["Create student account", "Start your learning journey."],
  reset: ["Reset your password", "We will email you a link to choose a new password."],
};

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  function switchTo(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
    setPassword("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + "/reset-password",
        });
        if (error) throw error;
        setNotice("If an account uses this email, a reset link is on its way. Check your inbox.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin + "/login" },
        });
        if (error) throw error;
        if (data.session) window.location.href = "/dashboard";
        else setNotice("Check your email for a confirmation link before signing in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        window.location.href = "/dashboard";
      }
    } catch (e) {
      setError(mode === "signin" ? "Unable to sign in. Check your credentials or request a password reset." : mode === "reset" ? "Unable to request a reset right now. Please try again later." : "Unable to create an account. Check your details and use a strong password, or try again later.");
    } finally {
      setLoading(false);
    }
  }

  const [title, subtitle] = titles[mode];
  return (
    <main className="container">
      <div className="form-card">
        <Link href="/">← <Brand /></Link>
        <h2>{title}</h2>
        <p>{subtitle}</p>
        <form onSubmit={submit}>
          {mode === "signup" && (
            <>
              <label htmlFor="name">Full name</label>
              <input id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
            </>
          )}
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== "reset" && (
            <>
              <label htmlFor="password">Password{mode === "signup" ? " (at least 12 characters)" : ""}</label>
              <input
                id="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={mode === "signup" ? 12 : undefined}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </>
          )}
          {mode === "signin" && (
            <p style={{ marginTop: 10 }}>
              <button type="button" className="text-link" onClick={() => switchTo("reset")}>Forgot your password?</button>
            </p>
          )}
          {error && <div className="error" role="alert">{error}</div>}
          {notice && <p role="status" className="notice">{notice}</p>}
          <button className="btn primary full" disabled={loading}>
            {loading ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Email me a reset link" : "Sign in"}
          </button>
        </form>
        {mode === "signin" ? (
          <button type="button" className="btn secondary full" disabled={loading} onClick={() => switchTo("signup")}>
            New to {platformName}? Create student account
          </button>
        ) : (
          <button type="button" className="btn full" disabled={loading} onClick={() => switchTo("signin")}>
            Back to sign in
          </button>
        )}
        <Link className="btn full" href="/demo">Try a sample role</Link>
        <nav aria-label="Legal information" className="actions"><Link href="/terms">Terms of Service</Link><Link href="/privacy">Privacy Policy</Link></nav>
      </div>
    </main>
  );
}
