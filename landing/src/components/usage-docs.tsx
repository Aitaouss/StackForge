import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { CommandBlock } from "./command-block";
import { SectionHeading } from "./section-heading";

const steps = [
  { title: "Create your project", body: "Run the wizard to choose a name, database, and tooling.", command: "npx create-stackforge-app@latest" },
  { title: "Enter and install", body: "Enter the new folder. Install dependencies if you skipped automatic installation.", command: "cd my-app && pnpm install" },
  { title: "Prepare the database", body: "Start PostgreSQL first if you chose it. Then generate Prisma Client and apply migrations.", command: "pnpm run db:setup" },
  { title: "Start development", body: "Run from the project root to build and watch shared contracts alongside your apps.", command: "pnpm dev" },
];

export function UsageDocs() {
  return (
    <section id="usage" className="sf-section" aria-labelledby="usage-heading">
      <div className="sf-shell">
        <SectionHeading id="usage-heading" label="Quick start" title="From zero to running.">
          Follow these steps for local development. Use your chosen project name in place of <code>my-app</code>.
        </SectionHeading>
        <ol className="sf-quicksteps">
          {steps.map(({ title, body, command }, index) => (
            <li key={title}>
              <span className="sf-step-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0">
                <h3>{title}</h3>
                <p>{body}</p>
                <CommandBlock compact command={command} />
              </div>
            </li>
          ))}
        </ol>
        <div className="sf-quicklinks">
          <Link href="/docs#run-local" className="sf-link">Full setup instructions <ArrowRight size={15} aria-hidden /></Link>
          <Link href="/docs#run-docker" className="sf-link">Run with Docker</Link>
          <Link href="/docs#stackforge-cli" className="sf-link">Check your environment</Link>
        </div>
      </div>
    </section>
  );
}
