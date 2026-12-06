import { ArrowDown, ArrowUpRight } from "lucide-react";
import { builtinModules } from "node:module";
import Link from "next/link";
import { BuilderModeNav } from "@/components/builder-mode-nav";
import { CommandBuilder } from "@/components/command-builder";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CLI_VERSION } from "@/data/product";
import { fetchLatestCliVersion } from "@/lib/npm-downloads";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/build");

export default async function BuildCommandPage() {
  const latestVersion = await fetchLatestCliVersion();
  return (
    <main id="main-content" className="sf-shell sf-inner-page">
      <Breadcrumbs label="Command Builder" path="/build" />
      <header className="sf-page-heading">
        <div>
          <p className="sf-eyebrow">StackForge CLI v{CLI_VERSION}</p>
          <h1 className="sf-page-title mt-3">Configure your project.</h1>
          <p className="sf-lead">Choose what to scaffold, copy the command, and run it in your terminal.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/docs#cli-flags" className="sf-action sf-action-muted">CLI reference <ArrowUpRight size={15} aria-hidden /></Link>
          <a href="#generated-command" className="sf-action sf-action-muted sf-jump-output">See command <ArrowDown size={15} aria-hidden /></a>
        </div>
      </header>
      <BuilderModeNav active="/build" />
      <p className="sf-doc-related mb-6">Already have a project?{" "}
        <Link href="/docs#resource-generation" className="sf-link">Generate a resource</Link>
      </p>
      <CommandBuilder latestVersion={latestVersion} reservedNames={builtinModules} />
    </main>
  );
}
