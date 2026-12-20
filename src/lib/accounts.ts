import { readFileSync } from "node:fs";
import { Pool } from "pg";

let pool: Pool | undefined;

export function accounts() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  return pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_CA_FILE
      ? { ca: readFileSync(process.env.DATABASE_CA_FILE, "utf8") }
      : true,
    max: 5,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
  });
}
