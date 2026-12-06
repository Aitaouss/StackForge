import { Breadcrumbs } from "@/components/breadcrumbs";
import { pageMetadata } from "@/lib/seo";
import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { BuilderModeNav } from "@/components/builder-mode-nav";
import { ResourceBuilder } from "@/components/resource-builder";
import { CLI_VERSION } from "@/data/product";

export const metadata = pageMetadata("/build/resource");

export default function ResourceBuilderPage() {
  return (
    <main id="main-content" className="sf-shell sf-inner-page">
      <Breadcrumbs label="Generate Resource" path="/build/resource" parent={{ label: "Command Builder", path: "/build" }} />
      <header className="sf-page-heading">
        <div>
          <p className="sf-eyebrow">StackForge CLI v{CLI_VERSION}</p>
          <h1 className="sf-page-title mt-3">Configure your resource.</h1>
          <p className="sf-lead">Choose fields and generation options, then copy the command for your existing StackForge project.</p>
        </div>
        <Link href="#resource-command" className="sf-action sf-action-muted sf-jump-output">See command <ArrowDown size={15} aria-hidden /></Link>
      </header>
      <BuilderModeNav active="/build/resource" />
      <ResourceBuilder />
    </main>
  );
}
