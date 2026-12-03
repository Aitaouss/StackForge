import Link from "next/link";
import { siteUrl } from "@/lib/seo";
import { JsonLd } from "./json-ld";

export function Breadcrumbs({ label, path }: { label: string; path: string }) {
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-zinc-400">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/" className="hover:text-emerald-300">Home</Link>
          </li>
          <li aria-current="page">
            <span aria-hidden="true" className="mr-2">/</span>
            {label}
          </li>
        </ol>
      </nav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: new URL("/", siteUrl).href },
            { "@type": "ListItem", position: 2, name: label, item: new URL(path, siteUrl).href },
          ],
        }}
      />
    </>
  );
}
