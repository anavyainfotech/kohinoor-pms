"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { recoveryMailer, resetPassword, sendResetLink } from "@/lib/password-recovery";

export async function requestReset(_previous: string, form: FormData) {
  const email = form.get("email");
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return "Enter your website admin email address.";
  }

  const mailer = recoveryMailer();
  if (!mailer) return "Email recovery is unavailable. Please contact the hotel account owner.";

  after(async () => {
    try {
      await sendResetLink(email.trim().toLowerCase(), mailer);
    } catch {
      console.error("PMS password reset email could not be delivered.");
    }
  });
  return "If this is an admin email, a reset link will be sent. The link expires in 15 minutes.";
}

export async function applyReset(_previous: string, form: FormData) {
  const token = form.get("token");
  const password = form.get("password");
  if (typeof token !== "string" || !token) return "This reset link is invalid or expired.";
  if (typeof password !== "string" || password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    return "Use at least 16 characters and no more than 72 bytes.";
  }
  if (password !== form.get("confirm")) return "The passwords do not match.";

  try {
    if (!(await resetPassword(token, password))) return "This reset link is invalid or expired. Request a new one.";
  } catch {
    console.error("PMS could not update the admin password.");
    return "Could not reset your password. Please try again.";
  }
  redirect("/login?reset=success");
}
