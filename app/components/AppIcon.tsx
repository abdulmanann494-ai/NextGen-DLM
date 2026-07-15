"use client";

import { Icon } from "@iconify/react";
import { solarIcons } from "../data/iconify-icons";

const aliases: Record<string, string> = {
  add: "add-circle-bold-duotone",
  archive: "archive-bold-duotone",
  arrowDown: "alt-arrow-down-bold-duotone",
  arrowLeft: "arrow-left-bold-duotone",
  arrowRight: "round-alt-arrow-right-bold-duotone",
  book: "book-2-bold-duotone",
  bug: "bug-bold-duotone",
  check: "check-circle-bold-duotone",
  clipboard: "clipboard-check-bold-duotone",
  close: "close-circle-bold-duotone",
  copy: "copy-bold-duotone",
  database: "database-bold-duotone",
  download: "download-square-bold-duotone",
  file: "file-bold-duotone",
  fileCheck: "file-check-bold-duotone",
  files: "folder-with-files-bold-duotone",
  global: "global-bold-duotone",
  handshake: "hand-shake-bold-duotone",
  heart: "heart-bold-duotone",
  home: "home-2-bold-duotone",
  listCheck: "list-check-bold-duotone",
  lock: "lock-keyhole-bold-duotone",
  magic: "magic-stick-3-bold-duotone",
  mail: "letter-bold-duotone",
  menu: "hamburger-menu-bold-duotone",
  moon: "moon-stars-bold-duotone",
  question: "question-circle-bold-duotone",
  restart: "restart-bold-duotone",
  search: "magnifer-bold-duotone",
  send: "plain-2-bold-duotone",
  settings: "settings-bold-duotone",
  shield: "shield-check-bold-duotone",
  slider: "slider-horizontal-bold-duotone",
  sparkle: "star-shine-bold-duotone",
  trash: "trash-bin-2-bold-duotone",
  upload: "upload-square-bold-duotone",
  userCheck: "user-check-bold-duotone",
  warning: "danger-triangle-bold-duotone",
  widget: "widget-5-bold-duotone",
  window: "window-frame-bold-duotone",
};

export function AppIcon({ name, size = 24, className, label }: { name: string; size?: number; className?: string; label?: string }) {
  const iconName = aliases[name] ?? name;
  const icon = solarIcons[iconName] ?? solarIcons["widget-5-bold-duotone"];
  return <Icon icon={icon} width={size} height={size} className={["app-icon", className].filter(Boolean).join(" ")} data-icon-name={iconName} aria-hidden={label ? undefined : true} aria-label={label} />;
}
