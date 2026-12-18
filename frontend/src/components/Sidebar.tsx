import { NavLink } from "react-router-dom";
import { useState } from "react";
import { useUiSettings } from "../lib/uiSettings";
import { Icon, type IconName } from "./Icon";
import jaeLogo from "../assets/jae-logo-transparent.png";

type NavItem = { to: string; label: string; icon: IconName };

const coreSections: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Core",
    items: [
      { to: "/", label: "Chat", icon: "chat" },
      { to: "/conversations", label: "Conversations", icon: "conversations" },
      { to: "/models", label: "Models", icon: "models" },
    ],
  },
];

const systemSections: Array<{ title: string; items: NavItem[] }> = [
  { title: "System", items: [{ to: "/settings", label: "Settings", icon: "settings" }, { to: "/license", label: "License", icon: "license" }] },
];

const advancedSections: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Workspace",
    items: [
      { to: "/memory", label: "Memory", icon: "memory" },
      { to: "/files", label: "Files", icon: "files" },
      { to: "/system", label: "System", icon: "system" },
      { to: "/nodes", label: "Nodes", icon: "nodes" },
    ],
  },
  {
    title: "Operations",
    items: [
      { to: "/tools", label: "Tools", icon: "tools" },
      { to: "/skills", label: "Skills", icon: "skills" },
      { to: "/agents", label: "Agents", icon: "agents" },
      { to: "/supporters", label: "Supporters", icon: "supporters" },
      { to: "/backup", label: "Backup", icon: "backup" },
      { to: "/updates", label: "Auto Updates", icon: "updates" },
      { to: "/logs", label: "Logs", icon: "logs" },
      { to: "/security", label: "Security", icon: "security" },
    ],
  },
];

function renderSection(section: { title: string; items: NavItem[] }) {
  return (
    <div key={section.title} className="nav-section">
      <p className="nav-section-title">{section.title}</p>
      {section.items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}
          end={item.to === "/"}
          title={item.label}
        >
          <Icon name={item.icon} />
          <span className="nav-item-label">{item.label}</span>
        </NavLink>
      ))}
    </div>
  );
}

export function Sidebar() {
  const { settings } = useUiSettings();
  const [compact, setCompact] = useState(false);

  return (
    <aside className={`sidebar${compact ? " sidebar-compact" : ""}`}>
      <div className="brand">
        <img className="brand-logo" src={jaeLogo} alt="JAE" />
      </div>
      <button
        type="button"
        className="sidebar-toggle"
        onClick={() => setCompact((current) => !current)}
        aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
        title={compact ? "Expand sidebar" : "Collapse sidebar"}
      >
        {compact ? ">" : "<"}
      </button>
      <nav>
        {coreSections.map(renderSection)}
        {systemSections.map(renderSection)}
        {settings.showAdvancedNavigation && advancedSections.map(renderSection)}
      </nav>
    </aside>
  );
}
