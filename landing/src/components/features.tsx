import {
  Activity, ArrowRight, Boxes, Braces, Check, Container, Database, FileCode2,
  Folder, GitPullRequest, KeyRound, Layers3, Package, Terminal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { LOGIN_SCHEMA, PRISMA_MODEL } from "@/data/workspace-examples";
import { CodePreview } from "./code-preview";
import { SectionHeading } from "./section-heading";

function Feature({ title, description, icon: Icon, children, wide = false }: {
  title: string; description: string; icon: LucideIcon; children: ReactNode; wide?: boolean;
}) {
  return (
    <article className={`sf-panel sf-feature ${wide ? "sf-feature-wide" : ""}`}>
      <header>
        <span className="sf-feature-icon"><Icon size={18} aria-hidden /></span>
        <h3>{title}</h3>
        <p>{description}</p>
      </header>
      <div className="sf-feature-visual">{children}</div>
    </article>
  );
}

function VisualRow({ items }: { items: string[] }) {
  return (
    <ol className="sf-mini-flow">
      {items.map((item, index) => (
        <li key={item}>{index > 0 && <ArrowRight size={13} aria-hidden />}<span>{item}</span></li>
      ))}
    </ol>
  );
}

export function Features() {
  return (
    <section id="features" className="sf-section" aria-labelledby="features-heading">
      <div className="sf-shell">
        <SectionHeading id="features-heading" label="What ships" title="Everything you need. Already connected.">
          Start with a generated workspace where authentication, data, contracts, and tooling work together.
        </SectionHeading>
        <div className="sf-bento">
          <Feature wide icon={Layers3} title="A full-stack monorepo" description="Develop your web app, API, and shared packages from one pnpm workspace.">
            <div className="sf-workspace-mini">
              <div className="sf-window-bar"><span className="sf-window-tab"><Folder size={15} aria-hidden /> pnpm workspace</span></div>
              <div className="sf-workspace-apps">
                <div><FileCode2 size={16} aria-hidden /><code>apps/web</code><span>Next.js</span></div>
                <div><Boxes size={16} aria-hidden /><code>apps/api</code><span>NestJS</span></div>
              </div>
              <div className="sf-workspace-shared">
                <p><Package size={14} aria-hidden /><code>packages/contracts</code></p>
                <p><Package size={14} aria-hidden /><code>packages/typescript-config</code></p>
                <p><Package size={14} aria-hidden /><code>packages/eslint-config</code></p>
              </div>
            </div>
          </Feature>
          <Feature wide icon={Braces} title="One contract across both apps" description="The client uses types inferred from the same Zod schema that validates requests in NestJS.">
            <div className="sf-mini-window">
              <div className="sf-window-bar"><span className="sf-window-tab"><FileCode2 size={15} aria-hidden /> contracts/src/auth.ts</span></div>
              <CodePreview source={LOGIN_SCHEMA} label="Generated Zod login schema excerpt" />
              <div className="sf-mini-contract">
                <span><code>LoginInput</code> · web client</span>
                <span><code>LoginDto</code> · NestJS API</span>
              </div>
            </div>
          </Feature>
          <Feature icon={KeyRound} title="Authentication and authorization" description="New Dashboard and API-only projects check the current database role for account management. Public registration creates a USER.">
            <VisualRow items={["JWT", "Database role", "ADMIN access"]} />
          </Feature>
          <Feature icon={Database} title="A database you choose" description="Use Prisma and the included migrations with either PostgreSQL or SQLite.">
            <div className="sf-mini-window sf-database-mini">
              <div className="sf-window-bar"><span className="sf-window-tab">PostgreSQL / SQLite</span></div>
              <CodePreview source={PRISMA_MODEL} label="Generated Prisma User model excerpt" />
            </div>
          </Feature>
          <Feature icon={Activity} title="A production baseline" description="The generated API includes these checks and safeguards.">
            <ul className="sf-check-list">
              {["GET /health", "Zod environment validation", "Rate limiting", "Helmet security headers", "X-Request-ID"].map((item) => (
                <li key={item}><Check size={14} aria-hidden />{item}</li>
              ))}
            </ul>
          </Feature>
          <Feature icon={GitPullRequest} title="Tests and CI" description="GitHub Actions runs lint, type checks, API tests, and builds on pull requests.">
            <VisualRow items={["Install", "Lint", "Types", "Test", "Build"]} />
          </Feature>
          <Feature icon={Container} title="Optional Docker" description="Build images for the generated apps. PostgreSQL configurations also include Postgres and local Prisma Studio.">
            <div className="sf-container-mini">
              <p className="sf-inline-meta">docker-compose.yml</p>
              <div className="sf-compose-flow">
                <span>Web*</span><ArrowRight size={13} aria-hidden /><span>API</span>
                <ArrowRight size={13} aria-hidden /><span>Postgres†</span>
              </div>
              <p className="mb-2"><span>Prisma Studio†</span> connects to Postgres.</p>
              <p>* Web presets &nbsp; † PostgreSQL only</p>
            </div>
          </Feature>
          <Feature icon={Terminal} title="Plan and generate resources" description="Add full-stack CRUD to a web preset or generate the backend alone. Preview changes before writing.">
            <div className="sf-diagnostics-mini font-mono">
              <p><code>--dry-run</code> previews the plan</p>
              <p>Project lock coordinates writes</p>
              <p>Recovery journal helps recover after interruption</p>
            </div>
          </Feature>
        </div>
        <Link href="#architecture" className="sf-link mt-6 inline-flex items-center gap-2 text-sm">
          Explore the generated workspace <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
