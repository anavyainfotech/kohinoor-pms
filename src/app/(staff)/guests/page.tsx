import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listGuests } from "@/lib/guests";
import styles from "./guests.module.css";

export default async function GuestsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";

  const guests = await listGuests(query).catch((error: unknown) => {
    console.error("Could not load guests", error);
    return null;
  });

  if (!guests) {
    return (
      <section className={styles.page} aria-label="Guests">
        <p role="alert">Guests could not be loaded. Refresh to retry.</p>
      </section>
    );
  }

  const repeatCount = guests.filter((g) => g.stays_count > 1).length;
  const totalStays = guests.reduce((sum, g) => sum + g.stays_count, 0);

  return (
    <section className={styles.page} aria-label="Guest directory">
      <div className={styles.metrics}>
        <div className={styles.metric}>
          <small>Guests shown</small>
          <strong>{guests.length}</strong>
        </div>
        <div className={styles.metric}>
          <small>Repeat guests</small>
          <strong>{repeatCount}</strong>
        </div>
        <div className={styles.metric}>
          <small>Total stays</small>
          <strong>{totalStays}</strong>
        </div>
      </div>

      <div className={styles.toolbar}>
        <form method="get" className={styles.search}>
          <input
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search name, phone, or email"
            aria-label="Search guests"
          />
          <button type="submit" className={"button " + styles.button}>Search</button>
          {query && <Link className={styles.link} href="/guests">Clear</Link>}
        </form>
      </div>

      {guests.length === 0 ? (
        <p className={styles.empty}>No guests found.</p>
      ) : (
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Guests">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Guest</th>
                <th scope="col">Phone</th>
                <th scope="col">Email</th>
                <th scope="col">Stays</th>
                <th scope="col">Last check-in</th>
                <th scope="col">ID / KYC</th>
                <th scope="col">Latest</th>
              </tr>
            </thead>
            <tbody>
              {guests.map((g) => (
                <tr key={g.guest_key}>
                  <td><strong>{g.guest_name || "Guest"}</strong></td>
                  <td>{g.guest_phone ?? "—"}</td>
                  <td>{g.guest_email ?? "—"}</td>
                  <td>{g.stays_count}</td>
                  <td>{g.last_check_in}</td>
                  <td>{g.kyc_label ? g.kyc_label.replace("_", " ") : "—"}</td>
                  <td><Link className={styles.link} href={"/reservations?booking=" + g.last_booking_id}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
