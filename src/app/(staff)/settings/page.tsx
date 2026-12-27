import { PendingSubmit } from "@/components/pending-submit";
﻿import { requireAdmin } from "@/lib/auth";
import { accounts as pool } from "@/lib/accounts";
import { getBillingSettings, validGstin } from "@/lib/billing";
import { BillingSettingsForm } from "../billing/forms";
import { toggleStaffBanAction, updateStaffRoleAction } from "./staff-actions";
import { listOtaFeeds } from "@/lib/ota-sync";
import { OtaSyncPanel } from "./ota-sync-panel";
import styles from "../billing/billing.module.css";

export default async function SettingsPage() {
  const session = await requireAdmin();
  const data = await getBillingSettings().then((settings) => ({ settings })).catch(() => null);
  const otaFeeds = await listOtaFeeds().catch(() => []);
  const upiId = await pool()
    .query<{ upi_id: string | null }>("SELECT upi_id FROM public.pms_payment_settings WHERE id = 'default' LIMIT 1")
    .then((r) => r.rows[0]?.upi_id ?? "")
    .catch(() => "");
  const staffRows = await pool()
    .query<{ id: string; name: string; email: string; role: string | null }>(
      "SELECT id, name, email, role FROM public.users WHERE role = 'ADMIN' ORDER BY name ASC, email ASC",
    )
    .then((r: { rows: { id: string; name: string; email: string; role: string | null }[] }) => r.rows)
    .catch(() => []);

  return (
    <section id="billing-settings" className={`${styles.page} ${styles.settingsSection}`} aria-labelledby="billing-settings-heading">
      <h2 id="billing-settings-heading">Billing Settings</h2>
      {data ? <BillingSettingsForm settings={data.settings} gstinIssue={Boolean(data.settings && !validGstin(data.settings.gstin))} />
        : <p role="alert">Billing settings could not be loaded. Refresh to retry.</p>}

      <h2 style={{ marginTop: 32 }}>Staff Accounts &amp; Permissions</h2>
      {staffRows.length === 0 ? (
        <p>No staff accounts found.</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {staffRows.map((u: { id: string; name: string; email: string; role: string | null }) => {
                const isSelf = u.email === session.email;
                const isAdmin = u.role === "ADMIN";
                return (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>{isAdmin ? "Admin" : "Guest"}</td>
                    <td>{isAdmin ? "Active" : "Disabled"}</td>
                    <td>
                      {isSelf ? (
                        <span>Current user</span>
                      ) : (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <form action={updateStaffRoleAction}>
                            <input type="hidden" name="userId" value={u.id} />
                            <input type="hidden" name="role" value={isAdmin ? "GUEST" : "ADMIN"} />
                            <PendingSubmit style={{ background: "none", border: "1px solid #d6d3d1", borderRadius: 6, padding: "4px 8px", font: "inherit", cursor: "pointer" }}>
                              {isAdmin ? "Set Guest" : "Set Admin"}
                            </PendingSubmit>
                          </form>
                          <form action={toggleStaffBanAction}>
                            <input type="hidden" name="userId" value={u.id} />
                            <input type="hidden" name="banned" value={isAdmin ? "true" : "false"} />
                            <PendingSubmit style={{ background: "none", border: "1px solid #fecaca", color: "#991b1b", borderRadius: 6, padding: "4px 8px", font: "inherit", cursor: "pointer" }}>
                              {isAdmin ? "Disable" : "Enable"}
                            </PendingSubmit>
                          </form>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <OtaSyncPanel feeds={otaFeeds} upiId={upiId} />
    </section>
  );
}
