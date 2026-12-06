import Link from "next/link";
import { siteUrl } from "@/lib/seo";
import { JsonLd } from "./json-ld";

type Crumb = { label: string; path: string };

export function Breadcrumbs({ label, path, parent }: Crumb & { parent?: Crumb }) {
  const crumbs = [{ label: "Home", path: "/" }, ...(parent ? [parent] : []), { label, path }];
  return (
    <>
      <nav aria-label="Breadcrumb" className="sf-breadcrumbs">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="hover:text-[var(--foreground)]">Home</Link>
          </li>
          {parent && <li>
            <span aria-hidden="true" className="mr-2">/</span>
            <Link href={parent.path} className="hover:text-[var(--foreground)]">{parent.label}</Link>
          </li>}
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
          itemListElement: crumbs.map((crumb, index) => ({
            "@type": "ListItem", position: index + 1, name: crumb.label, item: new URL(crumb.path, siteUrl).href,
          })),
        }}
      />
    </>
  );
}
