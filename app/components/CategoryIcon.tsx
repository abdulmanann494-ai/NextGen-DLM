import { AppIcon } from "./AppIcon";

export function CategoryIcon({ name, size = 24 }: { name: string; size?: number }) {
  return <AppIcon name={name} size={size} />;
}
