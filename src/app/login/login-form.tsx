"use client";

import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { PasswordField } from "./password-field";
import styles from "./login.module.css";

export function LoginForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      const result = await fetch("/api/auth/sign-in/website-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: data.get("identifier"),
          password: data.get("password"),
        }),
      });

      if (result.ok) {
        window.location.replace("/");
        return;
      }
      setError(result.status === 429
        ? "Too many sign-in attempts. Wait up to 15 minutes before trying again."
        : "Sign-in failed. Check your admin credentials.");
    } catch {
      setError("Could not sign in. Please try again.");
    }
    setPending(false);
  }

  return (
    <form className={styles.form} onSubmit={submit} method="post">
      <label>
        Email or mobile number
        <input name="identifier" autoComplete="username" autoCapitalize="none" required maxLength={254} />
      </label>
      <PasswordField />
      <Link className={styles.textLink} href="/forgot-password">Forgot password?</Link>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={"button " + styles.signInButton} type="submit" disabled={pending} aria-busy={pending}>
        {pending && <LoaderCircle className={styles.spinner} size={17} aria-hidden="true" />}
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
