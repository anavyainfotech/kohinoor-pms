import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { AuthScreen } from "./auth-screen";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ reset?: string }>;
}) {
  if (await getAdmin()) redirect("/");
  const { reset } = await searchParams;

  return (
    <AuthScreen
      heading="Staff sign in"
      description="Use your website admin account to sign in."
      illustrationSrc="/login-hotel-illustration.jpg"
    >
      {reset === "success" && <p role="status">Password updated. Sign in with your new password.</p>}
      <LoginForm />
      <p className={styles.poweredBy}>Powered by Anavya Infotech</p>
    </AuthScreen>
  );
}
