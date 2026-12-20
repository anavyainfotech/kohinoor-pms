import type { Metadata } from "next";
import { AuthScreen } from "../login/auth-screen";
import { RecoveryForm } from "../login/recovery-form";

export const metadata: Metadata = { referrer: "no-referrer" };

export default async function ResetPasswordPage({
  searchParams,
}: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;

  return (
    <AuthScreen heading="Reset password" description="This password applies to both the website admin and the PMS.">
      <RecoveryForm token={typeof token === "string" ? token : ""} />
    </AuthScreen>
  );
}
