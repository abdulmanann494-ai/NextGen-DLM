import fs from "node:fs";
import path from "node:path";

const collection = JSON.parse(fs.readFileSync("node_modules/@iconify-json/solar/icons.json", "utf8"));
const names = `
gallery-wide-bold-duotone
document-text-bold-duotone
video-frame-play-horizontal-bold-duotone
music-notes-bold-duotone
documents-bold-duotone
code-square-bold-duotone
text-field-focus-bold-duotone
calculator-bold-duotone
hashtag-square-bold-duotone
archive-bold-duotone
minimize-square-3-bold-duotone
restart-square-bold-duotone
flip-horizontal-bold-duotone
radial-blur-bold-duotone
pen-new-square-bold-duotone
lock-password-bold-duotone
chart-square-bold-duotone
qr-code-bold-duotone
palette-bold-duotone
key-square-2-bold-duotone
clock-circle-bold-duotone
calendar-bold-duotone
play-circle-bold-duotone
pause-circle-bold-duotone
volume-loud-bold-duotone
bill-list-bold-duotone
chat-round-dots-bold-duotone
link-circle-bold-duotone
widget-5-bold-duotone
arrow-right-bold-duotone
arrow-left-bold-duotone
alt-arrow-right-bold-duotone
alt-arrow-down-bold-duotone
check-circle-bold-duotone
close-circle-bold-duotone
hamburger-menu-bold-duotone
moon-stars-bold-duotone
home-2-bold-duotone
book-2-bold-duotone
question-circle-bold-duotone
letter-bold-duotone
shield-check-bold-duotone
star-shine-bold-duotone
upload-minimalistic-bold-duotone
download-minimalistic-bold-duotone
magnifer-bold-duotone
magnifer-linear
magnifer-bold
alt-arrow-right-bold
download-minimalistic-bold
upload-minimalistic-bold
bolt-bold-duotone
bolt-circle-bold-duotone
tuning-2-bold-duotone
layers-minimalistic-bold-duotone
gallery-round-bold-duotone
cursor-bold-duotone
medal-star-bold-duotone
rocket-2-bold-duotone
arrow-right-up-linear
settings-minimalistic-bold-duotone
file-check-bold-duotone
lock-keyhole-bold-duotone
restart-bold-duotone
clipboard-check-bold-duotone
copy-bold-duotone
trash-bin-minimalistic-bold-duotone
danger-triangle-bold-duotone
magic-stick-3-bold-duotone
heart-bold-duotone
bug-bold-duotone
hand-shake-bold-duotone
cloud-minus-bold-duotone
global-bold-duotone
folder-with-files-bold-duotone
database-bold-duotone
window-frame-bold-duotone
user-check-bold-duotone
case-round-bold-duotone
slider-horizontal-bold-duotone
close-square-bold-duotone
add-circle-bold-duotone
file-bold-duotone
list-check-bold-duotone
plain-2-bold-duotone
smartphone-2-bold-duotone
upload-square-bold-duotone
download-square-bold-duotone
settings-bold-duotone
trash-bin-2-bold-duotone
round-alt-arrow-right-bold-duotone
`.trim().split(/\s+/);

const missing = names.filter((name) => !collection.icons[name]);
if (missing.length) throw new Error(`Missing Solar icons: ${missing.join(", ")}`);

const subset = Object.fromEntries(names.map((name) => [name, { width: collection.width ?? 24, height: collection.height ?? 24, ...collection.icons[name] }]));
const output = `/* Generated from the Solar icon set distributed by Iconify. Do not hand-edit. */\nimport type { IconifyIcon } from "@iconify/react";\n\nexport const solarIcons = ${JSON.stringify(subset, null, 2)} as Record<string, IconifyIcon>;\n`;
fs.mkdirSync(path.join("app", "data"), { recursive: true });
fs.writeFileSync(path.join("app", "data", "iconify-icons.ts"), output);
console.log(`Generated ${names.length} bundled Iconify icons.`);
