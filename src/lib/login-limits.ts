import { accounts } from "./accounts";

export async function takeAccountAttempt(key: string, max: number) {
  const result = await accounts().query(
    `INSERT INTO public.pms_auth_attempts (key, attempts, expires_at)
     VALUES ($1, 1, NOW() + INTERVAL '15 minutes')
     ON CONFLICT (key) DO UPDATE
     SET attempts = CASE WHEN pms_auth_attempts.expires_at <= NOW()
                        THEN 1 ELSE pms_auth_attempts.attempts + 1 END,
         expires_at = CASE WHEN pms_auth_attempts.expires_at <= NOW()
                          THEN EXCLUDED.expires_at ELSE pms_auth_attempts.expires_at END
     WHERE pms_auth_attempts.expires_at <= NOW() OR pms_auth_attempts.attempts < $2`,
    [key, max],
  );
  return result.rowCount === 1;
}

export async function clearAccountAttempts(key: string) {
  await accounts().query("DELETE FROM public.pms_auth_attempts WHERE key = $1", [key]);
}
