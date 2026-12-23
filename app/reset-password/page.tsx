"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { Brand } from "../components/brand";

// Opened from the password reset email. The link signs the person in for this step only.
export default function ResetPassword() {
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady("yes");
    });
    const timer = setTimeout(async () => {
      const { data: s } = await supabase.auth.getSession();
      setReady((r) => (r === "yes" || s.session ? "yes" : "no"));
    }, 1500);
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) setError("Unable to change your password. It may not meet the password requirements, or your session may have expired.");
    else {setPassword("");setConfirm("");setDone(true);}
  }

  return (
    <main className="container">
      <div className="form-card">
        <Link href="/">← <Brand /></Link>
        <h2>Choose a new password</h2>
        {done ? (
          <>
            <p role="status">Your password has been changed.</p>
            <Link className="btn primary full" href="/dashboard">Go to my workspace</Link>
          </>
        ) : ready === "checking" ? (
          <p role="status">Checking your reset link…</p>
        ) : ready === "no" ? (
          <>
            <p role="alert">This reset link is missing or has expired. Ask for a new one from the sign-in page.</p>
            <Link className="btn full" href="/login">Back to sign in</Link>
          </>
        ) : (
          <form onSubmit={save}>
            <label htmlFor="password">New password (at least 12 characters)</label>
            <input id="password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
            <label htmlFor="confirm">Repeat new password</label>
            <input id="confirm" type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            {error && <div className="error" role="alert">{error}</div>}
            <button className="btn primary full" disabled={saving}>{saving ? "Saving…" : "Save new password"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
