import {
  Archive,
  AudioLines,
  Calculator,
  Code2,
  FileText,
  Files,
  ImageIcon,
  Type,
  Video,
} from "lucide-react";

const icons = {
  archive: Archive,
  "audio-lines": AudioLines,
  calculator: Calculator,
  "code-2": Code2,
  "file-text": FileText,
  files: Files,
  image: ImageIcon,
  type: Type,
  video: Video,
};

export function CategoryIcon({ name, size = 24 }: { name: string; size?: number }) {
  const Icon = icons[name as keyof typeof icons] ?? Files;
  return <Icon aria-hidden="true" size={size} strokeWidth={1.9} />;
}
