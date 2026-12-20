import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer-smtp";
import { accounts } from "./accounts";
import { clearAccountAttempts, takeAccountAttempt } from "./login-limits";

const validityMs = 15 * 60_000;

function signature(payload: string, passwordHash: string) {
  const secret = process.env.BETTER_AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is required");
  return createHmac("sha256", secret)
    .update("kohinoor-pms-password-reset:")
    .update(payload)
    .update(":")
    .update(passwordHash)
    .digest();
}

export function recoveryMailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const baseUrl = process.env.BETTER_AUTH_URL ?? process.env.NEXTAUTH_URL;
  const port = Number(SMTP_PORT ?? "587");
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !SMTP_FROM || !baseUrl ||
      !Number.isInteger(port) || port < 1 || port > 65535) return null;

  return {
    from: SMTP_FROM,
    baseUrl,
    transport: nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 15_000,
    }),
  };
}

export async function sendResetLink(email: string, mailer: NonNullable<ReturnType<typeof recoveryMailer>>) {
  const { rows: [user] } = await accounts().query<{ id: string; email: string; password: string }>(
    "SELECT id, email, password FROM users WHERE LOWER(email) = $1 AND role = 'ADMIN' LIMIT 1",
    [email],
  );
  if (!user || !await takeAccountAttempt("reset:" + user.id, 3)) return;

  const payload = Buffer.from(JSON.stringify({ id: user.id, expires: Date.now() + validityMs, nonce: randomBytes(16).toString("base64url") })).toString("base64url");
  const url = new URL("/reset-password", mailer.baseUrl);
  url.searchParams.set("token", payload + "." + signature(payload, user.password).toString("base64url"));
  await mailer.transport.sendMail({
    from: { name: "Hotel Kohinoor", address: mailer.from },
    to: { address: user.email },
    subject: "Reset your Hotel Kohinoor admin password",
    text: "Use this link to reset your shared website and PMS admin password. It expires in 15 minutes.\n\n" +
      url.toString() + "\n\nIf you did not request this, you can ignore this email.",
  });
}

export async function resetPassword(token: string, password: string) {
  if (!/^[\w-]{1,512}\.[\w-]{43}$/.test(token)) return false;
  const [payload, mac] = token.split(".");
  let request: { id?: unknown; expires?: unknown } | null;

  try {
    request = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return false;
  }
  if (!request || typeof request.id !== "string" ||
      typeof request.expires !== "number" || !Number.isFinite(request.expires) || request.expires <= Date.now()) return false;

  const { rows: [user] } = await accounts().query<{ password: string }>(
    "SELECT password FROM users WHERE id = $1 AND role = 'ADMIN' LIMIT 1",
    [request.id],
  );
  if (!user || !timingSafeEqual(Buffer.from(mac, "base64url"), signature(payload, user.password))) return false;

  const nextHash = await bcrypt.hash(password, 12);
  if (request.expires <= Date.now()) return false;

  const { rowCount } = await accounts().query(
    `WITH changed AS (
       UPDATE public.users SET password = $1 WHERE id = $2 AND role = 'ADMIN' AND password = $3 RETURNING id
     ), revoked AS (
       DELETE FROM public.pms_auth_session WHERE "userId" IN (SELECT id FROM changed)
     )
     SELECT id FROM changed`,
    [nextHash, request.id, user.password],
  );
  if (rowCount === 1) await clearAccountAttempts("admin:" + request.id);
  return rowCount === 1;
}
