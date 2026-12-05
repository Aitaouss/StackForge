import Link from "next/link";
import { DocsContent } from "@/components/docs-content";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { documentationSections } from "@/data/documentation";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/docs");

const groups = [
  { title: "Getting started", ids: ["introduction", "quick-start", "requirements", "run-local", "run-docker"] },
  { title: "CLI and project", ids: ["non-interactive", "cli-flags", "presets", "stackforge-cli", "resource-generation", "generated-structure"] },
  { title: "Going live", ids: ["authorization", "security-remediation", "seo-launch", "troubleshooting"] },
].map(({ title, ids }) => ({
  title,
  sections: ids.flatMap((id) => documentationSections.filter((section) => section.id === id)),
}));

export default function DocsPage() {
  return (
    <main id="main-content" className="sf-shell sf-inner-page">
      <Breadcrumbs label="Documentation" path="/docs" />
      <header className="sf-page-heading">
        <div>
          <h1 className="sf-page-title">Documentation</h1>
          <p className="sf-lead">The guide to the create-stackforge-app CLI and generated workspaces.</p>
        </div>
        <Link href="/build" className="sf-action">Build your command</Link>
      </header>
      <DocsContent
        sections={groups.flatMap(({ sections }) => sections)}
        groups={groups.map(({ title, sections }) => ({
          title,
          sections: sections.map(({ id, title: sectionTitle }) => ({ id, title: sectionTitle })),
        }))}
      />
      <p className="sf-doc-related"><Link href="/contributing" className="sf-link">Maintainer and contribution guide</Link></p>
    </main>
  );
}
