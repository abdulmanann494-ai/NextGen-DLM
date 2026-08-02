"use client";

import { Icon } from "@iconify/react";
import { solarIcons } from "../data/iconify-icons";

const aliases: Record<string, string> = {
  add: "add-circle-bold-duotone",
  archive: "archive-bold-duotone",
  arrowDown: "alt-arrow-down-bold-duotone",
  arrowLeft: "arrow-left-bold-duotone",
  /* Plain glyphs, not the `round-`/`-square` duotone variants: those draw an
     enclosing grey circle or square as part of the icon itself. */
  arrowRight: "alt-arrow-right-bold",
  book: "book-2-bold-duotone",
  briefcase: "case-round-bold-duotone",
  bug: "bug-bold-duotone",
  check: "check-circle-bold-duotone",
  clipboard: "clipboard-check-bold-duotone",
  close: "close-circle-bold-duotone",
  copy: "copy-bold-duotone",
  database: "database-bold-duotone",
  download: "download-minimalistic-bold",
  file: "file-bold-duotone",
  fileCheck: "file-check-bold-duotone",
  files: "folder-with-files-bold-duotone",
  global: "global-bold-duotone",
  handshake: "hand-shake-bold-duotone",
  heart: "heart-bold-duotone",
  eye: "magnifer-bold-duotone",
  home: "home-2-bold-duotone",
  listCheck: "list-check-bold-duotone",
  lock: "lock-keyhole-bold-duotone",
  magic: "magic-stick-3-bold-duotone",
  mail: "letter-bold-duotone",
  microphone: "user-check-bold-duotone",
  menu: "hamburger-menu-bold-duotone",
  moon: "moon-stars-bold-duotone",
  question: "question-circle-bold-duotone",
  restart: "restart-bold-duotone",
  search: "magnifer-bold-duotone",
  /* Crisp stroke magnifier for search inputs — the duotone variant reads as a grey blob at small sizes. */
  searchBar: "magnifer-linear",
  searchSolid: "magnifer-bold",
  bolt: "bolt-bold-duotone",
  boltCircle: "bolt-circle-bold-duotone",
  tuning: "tuning-2-bold-duotone",
  layers: "layers-minimalistic-bold-duotone",
  cursor: "cursor-bold-duotone",
  medal: "medal-star-bold-duotone",
  rocket: "rocket-2-bold-duotone",
  arrowUpRight: "arrow-right-up-linear",
  chart: "chart-2-bold-duotone",
  code: "code-bold-duotone",
  link: "link-bold-duotone",
  clock: "history-bold-duotone",
  calendar: "calendar-bold-duotone",
  send: "plain-2-bold-duotone",
  settings: "settings-bold-duotone",
  shield: "shield-check-bold-duotone",
  slider: "slider-horizontal-bold-duotone",
  sparkle: "star-shine-bold-duotone",
  target: "tuning-2-bold-duotone",
  phone: "smartphone-2-bold-duotone",
  linkedin: "link-circle-bold-duotone",
  trash: "trash-bin-2-bold-duotone",
  upload: "upload-minimalistic-bold",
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
