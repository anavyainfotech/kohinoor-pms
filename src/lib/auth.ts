import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { betterAuth } from "better-auth";
import { APIError, createAuthEndpoint, formCsrfMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { accounts } from "./accounts";
import { clearAccountAttempts, takeAccountAttempt } from "./login-limits";

export const authSecret = process.env.BETTER_AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
export const authUrl = process.env.BETTER_AUTH_URL ?? process.env.NEXTAUTH_URL;

function credentialVersion(passwordHash: string) {
  if (!authSecret) throw new Error("BETTER_AUTH_SECRET is required");
  return createHmac("sha256", authSecret)
    .update("kohinoor-pms-session:")
    .update(passwordHash)
    .digest("hex");
}

type WebsiteUser = { id: string; name: string; email: string; password: string; role: string };

export const auth = betterAuth({
  appName: "Hotel Kohinoor PMS",
  baseURL: authUrl,
  secret: authSecret,
  database: accounts(),
  advanced: { cookiePrefix: "kohinoor-pms" },
  rateLimit: { enabled: true, customRules: { "/sign-in/website-admin": { window: 60, max: 15 } } },
  user: { modelName: "pms_auth_user" },
  account: { modelName: "pms_auth_account" },
  verification: { modelName: "pms_auth_verification" },
  session: {
    modelName: "pms_auth_session",
    expiresIn: 8 * 60 * 60,
    disableSessionRefresh: true,
    additionalFields: {
      credentialVersion: { type: "string", required: true, input: false, returned: false },
    },
  },
  plugins: [{
    id: "website-admin",
    endpoints: {
      signInWebsiteAdmin: createAuthEndpoint("/sign-in/website-admin", {
        method: "POST",
        requireHeaders: true,
        use: [formCsrfMiddleware],
        body: z.object({
          identifier: z.string().trim().toLowerCase().min(1).max(254),
          password: z.string().min(1).max(1024),
        }),
      }, async (ctx) => {
        const { identifier, password } = ctx.body;
        const { rows: [user] } = await accounts().query<WebsiteUser>(
          "SELECT id, name, email, password, role FROM public.users WHERE phone = $1 OR LOWER(email) = $1 LIMIT 1",
          [identifier],
        );
        if (user?.role !== "ADMIN") {
          throw new APIError("UNAUTHORIZED", { message: "Invalid admin credentials" });
        }
        const key = "admin:" + user.id;
        if (!await takeAccountAttempt(key, 5)) {
          throw new APIError("TOO_MANY_REQUESTS", { message: "Too many sign-in attempts" });
        }
        if (!(await bcrypt.compare(password, user.password))) {
          throw new APIError("UNAUTHORIZED", { message: "Invalid admin credentials" });
        }
        await clearAccountAttempts(key);

        const { rows: [identity] } = await accounts().query<{
          id: string; name: string; email: string; emailVerified: boolean;
          createdAt: Date; updatedAt: Date; image: string | null;
        }>(
          `INSERT INTO public.pms_auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, false, NOW(), NOW())
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, "updatedAt" = NOW()
           RETURNING *`,
          [user.id, user.name, user.email],
        );
        const session = await ctx.context.internalAdapter.createSession(user.id, false, {
          credentialVersion: credentialVersion(user.password),
        });
        await setSessionCookie(ctx, { session, user: identity });
        return ctx.json({ ok: true });
      }),
    },
  }],
});

export const getAdmin = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { rows: [user] } = await accounts().query<WebsiteUser & { credentialVersion: string }>(
    `SELECT u.id, u.name, u.email, u.password, u.role, s."credentialVersion"
     FROM public.users u
     JOIN public.pms_auth_session s ON s."userId" = u.id
     WHERE u.id = $1 AND u.role = 'ADMIN' AND s.id = $2 AND s."expiresAt" > NOW()`,
    [session.user.id, session.session.id],
  );
  if (!user || user.credentialVersion !== credentialVersion(user.password)) return null;
  return { id: user.id, name: user.name || "Hotel Kohinoor Admin", email: user.email };
});

export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/login");
  return admin;
}
