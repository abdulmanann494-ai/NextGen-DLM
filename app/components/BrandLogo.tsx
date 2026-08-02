import Image from "next/image";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
};

export function BrandLogo({ className, priority = false }: BrandLogoProps) {
  return (
    <Image
      className={["brand-logo", className].filter(Boolean).join(" ")}
      src="/brand/main-logo.svg"
      width={1089}
      height={199}
      alt="Nextgen DLM"
      priority={priority}
      unoptimized
    />
  );
}
