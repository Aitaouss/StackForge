import { Breadcrumbs } from "@/components/breadcrumbs";
import { DocsContent } from "@/components/docs-content";
import { contributingSections } from "@/data/contributing";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";

export const metadata = pageMetadata("/contributing");

const groups = [{
  title: "Maintainer guide",
  sections: contributingSections.map(({ id, title }) => ({ id, title })),
}];

export default function ContributingPage() {
  return (
    <main id="main-content" className="sf-shell sf-inner-page">
      <Breadcrumbs label="Contributing" path="/contributing" />
      <header className="sf-page-heading">
        <div>
          <h1 className="sf-page-title">Contributing</h1>
          <p className="sf-lead">Maintainer notes for the StackForge CLI and website.</p>
        </div>
        <Link href="/docs" className="sf-action">User documentation</Link>
      </header>
      <DocsContent sections={contributingSections} groups={groups} />
    </main>
  );
}
