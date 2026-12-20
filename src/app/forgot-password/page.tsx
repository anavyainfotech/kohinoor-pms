import { AuthScreen } from "../login/auth-screen";
import { RecoveryForm } from "../login/recovery-form";

export default function ForgotPasswordPage() {
  return (
    <AuthScreen
      heading="Forgot password"
      description="Enter the email on your website admin account."
      illustrationSrc="/login-hotel-illustration.jpg"
    >
      <RecoveryForm />
    </AuthScreen>
  );
}
