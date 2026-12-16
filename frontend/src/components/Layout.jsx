import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { UserButton } from "@clerk/react";
import {
  Bell,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Plus,
  Search,
  Settings,
  Users,
  X,
} from "lucide-react";
import { useRole } from "./RequireRole";

// "roles" decides who SEES each menu item. The server enforces access separately.
const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["doctor", "receptionist", "admin"] },
  { to: "/new-case", label: "New Patient Case", icon: Plus, roles: ["doctor"] },
  { to: "/patients", label: "Patients", icon: Users, roles: ["doctor", "receptionist", "admin"] },
  { to: "/documents", label: "Documents", icon: FileText, roles: ["doctor"] },
  { to: "/history", label: "Case History", icon: ClipboardList, roles: ["doctor"] },
  { to: "/settings", label: "Settings", icon: Settings, roles: ["doctor", "receptionist", "admin"] },
];

const ROLE_LABEL = { doctor: "Doctor", receptionist: "Receptionist", admin: "Administrator" };

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { role, user } = useRole();

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <HeartPulse size={20} />
          </div>
          <div>
            <strong>PatientBook</strong>
            <small>Clinical case preparation</small>
          </div>
          <button className="icon-button close-menu" onClick={() => setOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <nav className="nav">
          {navItems
            .filter((item) => item.roles.includes(role))
            .map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                onClick={() => setOpen(false)}
              >
                <Icon size={18} />
                {label}
              </NavLink>
            ))}
        </nav>

        <div className="sidebar-footer">PatientBook 2.1</div>
      </aside>

      {open && <div className="backdrop" onClick={() => setOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setOpen(true)}>
            <Menu size={21} />
          </button>

          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search patients or case ID..." />
          </div>

          <button className="icon-button" title="Notifications">
            <Bell size={19} />
          </button>

          <div className="doctor-chip">
            <UserButton />
            <span>
              {user?.firstName || "Account"} · {ROLE_LABEL[role]}
            </span>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
