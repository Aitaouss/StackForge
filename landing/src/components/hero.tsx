import { ArrowRight, ArrowUpRight, Scale } from "lucide-react";
import Link from "next/link";
import {
  CLI_RELEASE_URL,
  CLI_VERSION,
  LICENSE_URL,
  PRIMARY_INSTALL_CMD,
} from "@/data/product";
import { CommandBlock } from "./command-block";
import { NpmDownloadsBadge } from "./npm-downloads-badge";
import { TerminalDemo } from "./terminal-demo";
import { TrackedGitHubLink } from "./tracked-github-link";
import { TrackedNpmLink } from "./tracked-npm-link";

export function Hero({ weeklyDownloads }: { weeklyDownloads: number | null }) {
  return (
    <section className="sf-shell sf-hero" aria-labelledby="hero-heading">
      <div className="min-w-0">
        <TrackedNpmLink
          source="hero"
          href={CLI_RELEASE_URL}
          className="sf-release"
        >
          <span>v{CLI_VERSION}</span> Open source{" "}
          <ArrowUpRight size={13} aria-hidden />
        </TrackedNpmLink>
        <h1 id="hero-heading" className="sf-hero-title">
          From one command to a{" "}
          <span className="whitespace-nowrap">full-stack</span> application.
        </h1>
        <p className="sf-lead">
          Scaffold a type-safe Next.js and NestJS application with
          authentication, a database, shared contracts, and development tooling.
        </p>
        <CommandBlock
          command={PRIMARY_INSTALL_CMD}
          className="sf-hero-command"
          trackingSource="hero"
        />{" "}
        <div className="sf-hero-actions">
          <Link href="/build" className="sf-action sf-action-primary">
            Build your project <ArrowRight size={16} aria-hidden />
          </Link>
          <Link href="/docs" className="sf-action">
            Read the docs
          </Link>
        </div>
        <div className="sf-hero-meta">
          <TrackedGitHubLink source="hero" href={LICENSE_URL}>
            <Scale size={14} aria-hidden /> MIT License
          </TrackedGitHubLink>
          <TrackedNpmLink source="hero">
            {weeklyDownloads == null ? (
              <>
                npm <ArrowUpRight size={13} aria-hidden />
              </>
            ) : (
              <NpmDownloadsBadge downloads={weeklyDownloads} />
            )}
          </TrackedNpmLink>
        </div>
      </div>
      <TerminalDemo />
    </section>
  );
}
