import Image from "next/image";

export function BrandLogo() {
  return (
    <span className="sf-wordmark" role="img" aria-label="StackForge">
      <Image src="/brand/wordmark-dark.png" className="sf-wordmark-dark" alt="" width={960} height={250} unoptimized />
      <Image src="/brand/wordmark-light.png" className="sf-wordmark-light" alt="" width={960} height={250} unoptimized />
    </span>
  );
}
