import { ArrowRight, Github } from "lucide-react";
import Link from "next/link";
import {
  CHANGELOG_URL,
  CLI_VERSION,
  LICENSE_URL,
  PRIMARY_INSTALL_CMD,
  RELEASE_NOTES_URL,
  SECURITY_ADVISORY_URL,
} from "@/data/product";
import { BrandLogo } from "./brand-logo";
import { CommandBlock } from "./command-block";
import { TrackedGitHubLink } from "./tracked-github-link";
import { TrackedNpmLink } from "./tracked-npm-link";

export function FinalCallToAction() {
  return (
    <section className="sf-cta" aria-labelledby="final-heading">
      <div className="sf-shell sf-cta-content">
        <div>
          <h2 id="final-heading" className="sf-title !mt-0">
            Your next project starts here.
          </h2>
          <p className="sf-lead">
            Start with the defaults or configure a scaffold for your project.
          </p>
        </div>
        <div className="min-w-0">
          <CommandBlock command={PRIMARY_INSTALL_CMD} trackingSource="footer" />{" "}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/build" className="sf-action sf-action-primary">
              Build your command <ArrowRight size={15} aria-hidden />
            </Link>
            <TrackedGitHubLink source="footer" className="sf-action">
              <Github size={16} aria-hidden /> GitHub
            </TrackedGitHubLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="sf-footer">
      <div className="sf-shell">
        <div className="sf-footer-content">
          <div>
            <Link href="/" className="sf-brand">
              <BrandLogo />
            </Link>
            <p className="sf-inline-meta mt-3">
              create-stackforge-app v{CLI_VERSION}
            </p>
          </div>
          <nav aria-label="Footer" className="sf-footer-links">
            <div>
              <p>Build</p>
              <Link href="/docs">Documentation</Link>
              <Link href="/build">Command Builder</Link>
              <Link href="/build/resource">Resource Builder</Link>
              <Link href="/#cli">CLI Reference</Link>
              <Link href="/contributing">Contributing</Link>
            </div>
            <div>
              <p>Project</p>
              <TrackedGitHubLink source="footer">GitHub</TrackedGitHubLink>
              <TrackedNpmLink source="footer">npm package</TrackedNpmLink>
              <TrackedGitHubLink source="footer" href={RELEASE_NOTES_URL}>
                Release Notes
              </TrackedGitHubLink>
              <Link href={CHANGELOG_URL}>Changelog</Link>
              <Link href={SECURITY_ADVISORY_URL}>Security Advisory</Link>
              <TrackedGitHubLink source="footer" href={LICENSE_URL}>
                MIT License
              </TrackedGitHubLink>
            </div>
          </nav>
        </div>
        <div className="sf-footer-bottom">
          <p>
            © 2026 <a href="https://github.com/Aitaouss">Aimen Taoussi</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
