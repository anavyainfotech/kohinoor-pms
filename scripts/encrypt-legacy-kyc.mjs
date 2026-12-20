import { readFileSync } from "node:fs";
import nextEnv from "@next/env";
import pg from "pg";
import { encryptGuestId } from "../src/lib/kyc-crypto.mjs";

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
if (Buffer.from(process.env.KYC_ENCRYPTION_KEY ?? "", "base64").length !== 32) {
  throw new Error("Set the same KYC_ENCRYPTION_KEY as the PMS deployment.");
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_CA_FILE ? { ca: readFileSync(process.env.DATABASE_CA_FILE, "utf8") } : true,
});

await client.connect();
try {
  await client.query("BEGIN");
  const { rows } = await client.query(
    "SELECT booking_id, id_type, id_number FROM public.pms_guest_kyc WHERE id_number NOT LIKE 'v1:%' FOR UPDATE",
  );
  for (const row of rows) {
    await client.query("UPDATE public.pms_guest_kyc SET id_number = $2 WHERE booking_id = $1",
      [row.booking_id, encryptGuestId(row.id_number, row.booking_id, row.id_type)]);
  }
  await client.query("COMMIT");
  console.log(`Encrypted ${rows.length} legacy KYC records.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw new Error(`KYC migration rolled back (${error.code ?? "error"}).`);
} finally {
  await client.end();
}
