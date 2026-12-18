import type { SVGProps } from "react";

export type IconName =
  | "chat"
  | "conversations"
  | "models"
  | "settings"
  | "memory"
  | "files"
  | "system"
  | "nodes"
  | "tools"
  | "skills"
  | "agents"
  | "supporters"
  | "backup"
  | "updates"
  | "logs"
  | "security"
  | "license";

type IconProps = SVGProps<SVGSVGElement> & { name: IconName };

const paths: Record<IconName, string> = {
  chat: "M4 5.5h16v10H8l-4 3v-13Zm4 4h8m-8 3h5",
  conversations: "M5 5h14v10H9l-4 3V5Zm3 4h8m-8 3h5",
  models: "M4 6h16v12H4V6Zm4 4h8m-8 3h5",
  settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-5v2m0 13v2m9-8h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6",
  memory: "M5 5h14v14H5V5Zm4 0v14m-4-5h4m5-4h3m-3 4h3",
  files: "M5 4h9l5 5v11H5V4Zm9 0v5h5",
  system: "M4 5h16v14H4V5Zm3 4h2m2 0h6M7 13h10m-10 3h6",
  nodes: "M6 6h4v4H6V6Zm8 8h4v4h-4v-4ZM14 6h4v4h-4V6ZM6 14h4v4H6v-4Zm4-6h4m-2 2v4m-4 2h4",
  tools: "M14.5 5.5a4 4 0 0 0-5 5L4 16l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-2.5 2.5-3Z",
  skills: "M12 4l2.2 4.5L19 9.2l-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8L5 9.2l4.8-.7L12 4Z",
  agents: "M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 20a7 7 0 0 1 14 0M4 12h3m10 0h3M12 2v2",
  supporters: "M5 6h14v12H5V6Zm3 4h8m-8 3h5",
  backup: "M12 4v10m0 0-4-4m4 4 4-4M5 19h14",
  updates: "M6 8a7 7 0 0 1 12-2l1 2m0-4v4h-4M18 16a7 7 0 0 1-12 2l-1-2m0 4v-4h4",
  logs: "M6 4h12v16H6V4Zm3 4h6m-6 4h6m-6 4h4",
  security: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Zm-3 9 2 2 4-4",
  license: "M7 4h10a2 2 0 0 1 2 2v9l-4 5H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm1 4h8M8 12h5m-5 3h3",
};

export function Icon({ name, ...props }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
