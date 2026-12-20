"use client";

import { useActionState } from "react";
import Link from "next/link";
import { applyReset, requestReset } from "./recovery-actions";
import { PasswordField } from "./password-field";
import styles from "./login.module.css";

export function RecoveryForm({ token }: { token?: string }) {
  const resetting = token !== undefined;
  const [status, action, pending] = useActionState(resetting ? applyReset : requestReset, "");

  return (
    <form action={action} className={styles.form}>
      {resetting ? (
        <>
          <input type="hidden" name="token" value={token} />
          <PasswordField label="New password" isNew />
          <PasswordField label="Confirm password" name="confirm" isNew />
        </>
      ) : (
        <label>
          Admin email
          <input type="email" name="email" autoComplete="email" maxLength={254} required />
        </label>
      )}
      <button className="button" type="submit" disabled={pending} aria-busy={pending}>
        {resetting ? (pending ? "Updating password…" : "Set new password") : (pending ? "Sending…" : "Send reset link")}
      </button>
      {status && <p role="status">{status}</p>}
      <Link className={styles.textLink} href={resetting ? "/forgot-password" : "/login"}>
        {resetting ? "Request a new link" : "Back to sign in"}
      </Link>
    </form>
  );
}
