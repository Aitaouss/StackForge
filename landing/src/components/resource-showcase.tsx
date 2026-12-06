import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { PRODUCT_CONTRACT, PRODUCT_MODEL } from "@/data/workspace-examples";
import { CodePreview } from "./code-preview";
import { CommandBlock } from "./command-block";
import { SectionHeading } from "./section-heading";

const resourceCommand = [
  "pnpm exec stackforge g resource product",
  "  --field name:string:required",
  "  --field price:decimal:required",
  "  --with-ui",
].join(" \\" + "\n");

export function ResourceShowcase() {
  return (
    <section id="resource-showcase" className="sf-section" aria-labelledby="resource-showcase-heading">
      <div className="sf-shell">
        <SectionHeading id="resource-showcase-heading" label="Resource generation" title="One command. An entire CRUD feature.">
          Add a database model, API endpoints, shared contracts and a dashboard interface to your existing StackForge project.
        </SectionHeading>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <div>
              <h3 className="mb-2 font-semibold">Generate the feature</h3>
              <CommandBlock command={resourceCommand} />
            </div>
            <div>
              <h3 className="mb-2 font-semibold">Preview without writing</h3>
              <CommandBlock command={resourceCommand + " --dry-run"} />
            </div>
            <article className="sf-panel p-4">
              <p className="sf-inline-meta">Representative interface preview · Static example</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">Products</h3>
                  <p className="mt-1 text-sm text-[var(--secondary)]"><code>/dashboard/products</code> · authenticated</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-text)]">
                  <Plus size={14} aria-hidden="true" /> Add product
                </span>
              </div>
              <table className="mt-3 w-full border-y border-[var(--border)] text-left text-xs sm:text-sm">
                <caption className="sr-only">Example products and available actions in the generated interface</caption>
                <thead className="text-[var(--secondary)]">
                  <tr>
                    <th scope="col" className="py-2 pr-2">Name</th>
                    <th scope="col" className="pr-2">Price</th>
                    <th scope="col" className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-[var(--border)]">
                    <td className="py-2 pr-2">Desk lamp</td>
                    <td className="pr-2 tabular-nums">49.90</td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-1.5 py-1"><Pencil size={12} aria-hidden="true" /> Edit</span>
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-1.5 py-1"><Trash2 size={12} aria-hidden="true" /> Delete</span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-3 text-sm text-[var(--secondary)]">Create, edit, and delete products. The generator adds a link to desktop and mobile dashboard navigation.</p>
            </article>
          </div>
          <div className="min-w-0 space-y-4">
            <article className="sf-panel overflow-hidden">
              <h3 className="sf-window-bar">Prisma Product model</h3>
              <CodePreview source={PRODUCT_MODEL} label="Generated v1.7.0 Prisma Product model" />
            </article>
            <article className="sf-panel overflow-hidden">
              <h3 className="sf-window-bar">Shared Zod contract</h3>
              <CodePreview source={PRODUCT_CONTRACT} label="Generated v1.7.0 product creation schema" />
            </article>
            <article className="sf-panel p-4">
              <h3 className="font-semibold">NestJS CRUD API</h3>
              <p className="mt-2 text-sm text-[var(--secondary)]">
                <code>GET</code> and <code>POST /products</code> · <code>GET</code>, <code>PATCH</code>, and <code>DELETE /products/:id</code>
              </p>
            </article>
          </div>
        </div>
        <div className="mt-5 space-y-2 text-sm text-[var(--secondary)]">
          <p>Dashboard and Minimal support backend and UI generation. API-only supports backend generation. Both SQLite and PostgreSQL are supported.</p>
          <p>Resource generation writes project files. Apply the database migration and build the shared contracts separately.</p>
          <Link href="/build/resource" className="sf-action sf-action-primary mr-3">Open Resource Builder</Link>
          <Link href="/docs#resource-generation" className="sf-link inline-block">Migration and contracts-build instructions</Link>
        </div>
      </div>
    </section>
  );
}
