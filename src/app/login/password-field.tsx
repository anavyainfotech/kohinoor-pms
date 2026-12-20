"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useState } from "react";
import styles from "./login.module.css";

export function PasswordField({ label = "Password", name = "password", isNew = false }: {
  label?: string;
  name?: string;
  isNew?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), 10_000);
    return () => window.clearTimeout(timer);
  }, [visible]);

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.password}>
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          required
          minLength={isNew ? 16 : undefined}
          maxLength={isNew ? 72 : 1024}
        />
        <button
          className={styles.passwordToggle}
          type="button"
          aria-label={visible ? "Hide " + label.toLowerCase() : "Show " + label.toLowerCase()}
          aria-controls={id}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
