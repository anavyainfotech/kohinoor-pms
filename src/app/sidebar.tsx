"use client";

import {
  BedDouble, CalendarDays, ChartNoAxesCombined, ChevronDown, Gem, LayoutDashboard,
  MessageSquare, PanelLeftClose, PanelLeftOpen, PartyPopper, Receipt, Tags, Warehouse,
  Settings, Sparkles, Users, Wrench,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LinkPending } from "@/components/link-pending";
import { hotelModules } from "./modules";

const moduleIcons = {

  housekeeping: Sparkles,
  maintenance: Wrench,
  guests: Users,
  enquiries: MessageSquare,
  billing: Receipt,
  banquet: PartyPopper,
  reports: ChartNoAxesCombined,
  settings: Settings,
};

const links = [
  { href: "/", label: "Front desk", icon: LayoutDashboard },
  { href: "/reservations", label: "Reservations", icon: CalendarDays },

];

const inventoryLinks = [
  { href: "/rooms", label: "Rooms", icon: BedDouble },
  { href: "/rates", label: "Rates", icon: Tags },
];

const operationLinks = hotelModules.map(({ slug, label }) => ({ href: `/${slug}`, label, icon: moduleIcons[slug] }));

export function Sidebar() {

  const [collapsed, setCollapsed] = useState(false);
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <aside className="sidebar" data-collapsed={collapsed}>
      <div className="sidebar-heading">
        <Link className="brand" href="/">
          <span className="brand-icon"><Gem size={20} aria-hidden="true" /></span>
          <span>Hotel Kohinoor <small>PMS</small></span>
        </Link>
        <button
          className="sidebar-toggle"
          type="button"
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={!collapsed}
          aria-controls="sidebar-navigation"
          onClick={() => setCollapsed((value) => !value)}
        >
          <ToggleIcon size={19} aria-hidden="true" />
        </button>
      </div>
      <Navigation id="sidebar-navigation" collapsed={collapsed} />
    </aside>
  );
}

export function Navigation({ id, collapsed = false, onNavigate }: {
  id?: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const inventoryActive = inventoryLinks.some(({ href }) => href === pathname);

  const renderLink = ({ href, label, icon: Icon }: typeof links[number]) => (
    <Link
      key={href}
      href={href}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      aria-current={pathname === href ? "page" : undefined}
      onClick={onNavigate}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{label}</span>
      <LinkPending />
    </Link>
  );

  return (
    <nav id={id} aria-label="Staff workspace">
      {links.map(renderLink)}
      <details className="inventory-menu" open={inventoryActive || undefined}>
        <summary aria-label="Inventory" title={collapsed ? "Inventory" : undefined}>
          <Warehouse size={18} aria-hidden="true" />
          <span>Inventory</span>
          <ChevronDown className="inventory-chevron" size={15} aria-hidden="true" />
        </summary>
        <div className="inventory-links">{inventoryLinks.map(renderLink)}</div>
      </details>
      {operationLinks.map(renderLink)}
    </nav>
  );
}
