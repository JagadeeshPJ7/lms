import Image from "next/image";

export const platformName = "INAVAP";

export function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <Image
      className="brand-logo"
      src={onDark ? "/brand/inavap-white.svg" : "/brand/inavap-light.svg"}
      width={162}
      height={54}
      alt={platformName}
      loading="eager"
      unoptimized
    />
  );
}
