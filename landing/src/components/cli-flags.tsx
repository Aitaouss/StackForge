import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { CommandBlock } from "./command-block";
import { SectionHeading } from "./section-heading";

const flags = [
  ["-y, --yes", "Skip interactive prompts", "Off"],
  ["-p, --preset <name>", "Select dashboard, minimal, or api", "dashboard"],
  ["-d, --database <type>", "Select postgresql or sqlite", "postgresql"],
  ["--docker / --no-docker", "Include or skip Docker files", "Include"],
  ["--install / --no-install", "Install workspace dependencies automatically", "Install"],
  ["-c, --cwd <path>", "Set the parent directory of generated output", "Current directory"],
  ["-h, --help", "Show usage and available flags", "—"],
  ["-V, --version", "Show the CLI version (top-level flag)", "—"],
];

const examples = [
  ["Dashboard defaults", "Create the full dashboard with the default PostgreSQL and Docker setup.", "npx create-stackforge-app@latest my-app -y"],
  ["API only", "Generate a NestJS API and shared packages without a Next.js app.", "npx create-stackforge-app@latest my-api -y --preset api"],
  ["Minimal with SQLite", "Start with a simpler web app and a local database file.", "npx create-stackforge-app@latest my-app -y --preset minimal --database sqlite"],
  ["Without Docker", "Use SQLite and omit Dockerfiles and Compose.", "npx create-stackforge-app@latest my-app -y --database sqlite --no-docker"],
  ["Scaffold in automation", "Write into an existing workspace directory and install dependencies later.", "npx create-stackforge-app@latest my-app -y --cwd ./projects --no-install"],
];

export function CliFlags() {
  return (
    <section id="cli" className="sf-section" aria-labelledby="cli-heading">
      <div className="sf-shell">
        <SectionHeading id="cli-heading" label="CLI reference" title="Built for automation.">
          Use these flags to scaffold a project. <Link href="/docs#resource-generation" className="sf-link">See resource generation flags</Link> for an existing workspace. Run the interactive wizard for a guided setup, or pass flags with <code>-y</code> for a repeatable scaffold in scripts and CI.
        </SectionHeading>
        <div className="sf-cli-grid">
          <div className="sf-panel sf-table-panel">
            <table className="sf-table">
              <caption className="sr-only">StackForge CLI options and defaults</caption>
              <thead><tr><th>Flag</th><th>Purpose</th><th>Default with -y</th></tr></thead>
              <tbody>
                {flags.map(([flag, purpose, fallback]) => (
                  <tr key={flag}><th scope="row"><code>{flag}</code></th><td>{purpose}</td><td>{fallback}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="sf-table-note">
              Run <code>pnpm run doctor</code> and <code>pnpm run info</code> from a generated project’s root.
            </p>
          </div>
          <div className="sf-cli-examples">
            <h3>Scaffold recipes</h3>
            {examples.map(([title, note, command]) => (
              <article key={title}>
                <h4>{title}</h4><p>{note}</p>
                <CommandBlock command={command} compact />
              </article>
            ))}
            <Link href="/build" className="sf-link inline-flex items-center gap-2 text-sm">Build your own command <ArrowRight size={15} aria-hidden /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
