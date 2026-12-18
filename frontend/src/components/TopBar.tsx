import { useEffect, useMemo, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";

const routeTitles: Record<string, string> = {
  "/": "Chat",
  "/conversations": "Conversations",
  "/memory": "Memory",
  "/system": "System",
  "/models": "Models",
  "/nodes": "Nodes",
  "/tools": "Tools",
  "/skills": "Skills",
  "/agents": "Agents",
  "/supporters": "Supporters",
  "/files": "Files",
  "/backup": "Backup",
  "/updates": "Auto Updates",
  "/logs": "Logs",
  "/security": "Security",
  "/settings": "Settings",
};

const routeSubtitles: Record<string, string> = {
  "/": "Workspace for chat, writing, image prompts, and file analysis",
  "/conversations": "Recent sessions and saved context",
  "/models": "Task-based model selection and installs",
  "/settings": "Manage how JAE looks, behaves, and stores your data",
};

const topTabs = [
  { to: "/", label: "Chat", end: true },
  { to: "/conversations", label: "Conversations" },
  { to: "/models", label: "Models" },
  { to: "/settings", label: "Settings" },
];

export function TopBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [now, setNow] = useState<Date>(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const openCommandPalette = () => {
    navigate("/");
    window.setTimeout(() => {
      const composer = document.querySelector<HTMLTextAreaElement>(".chat-input");
      composer?.focus();
    }, 50);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openCommandPalette();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pageTitle = useMemo(() => routeTitles[location.pathname] || "Control Panel", [location.pathname]);
  const pageSubtitle = useMemo(() => routeSubtitles[location.pathname] || "Jaeger Adaptive Engine desktop workspace", [location.pathname]);

  return (
    <header className="topbar">
      <div className="topbar-drag">
        <div className="topbar-product">Local-first AI</div>
        <h2>{pageTitle}</h2>
        <p>{pageSubtitle}</p>
        <div className="topbar-tabs">
          {topTabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) => (isActive ? "topbar-tab active" : "topbar-tab")}
            >
              {tab.label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="topbar-right">
        <div className="topbar-time">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
        <div className="topbar-pill">running locally</div>
        <button type="button" className="topbar-action" onClick={openCommandPalette}>Command Palette (Ctrl+K)</button>
      </div>
    </header>
  );
}
