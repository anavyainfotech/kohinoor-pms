import { Sidebar } from "../sidebar";
import { Topbar } from "../topbar";
import { ActionToast } from "@/components/action-toast";
import { PmsAssistant } from "@/components/pms-assistant";
import { requireAdmin } from "@/lib/auth";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <div className="workspace">
      <Sidebar />
      <div className="workspace-content">
        <Topbar adminName={admin.name} adminEmail={admin.email} />
        <main>{children}</main>
      </div>
      <PmsAssistant />
      <ActionToast />
    </div>
  );
}
