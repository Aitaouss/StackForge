import type { DocSection } from "@/data/documentation";
import { CommandBlock } from "./command-block";
import { DocsNavigation, type DocsNavGroup } from "./docs-navigation";

export function DocsContent({ sections, groups }: { sections: DocSection[]; groups: DocsNavGroup[] }) {
  return (
    <div className="sf-doc-layout">
      <DocsNavigation groups={groups} />
      <div className="sf-doc-content">
        {sections.map((section) => (
          <section key={section.id} id={section.id} tabIndex={-1} className="sf-doc-section">
            <h2>{section.title}</h2>
            {section.notice && <p className="sf-panel p-4"><strong>{section.notice}</strong></p>}
            {section.paragraphs?.map((p) => <p key={p}>{p}</p>)}
            {section.list && <ul>{section.list.map((item) => <li key={item}>{item}</li>)}</ul>}
            {section.commands?.map((cmd) => (
              <div key={cmd} className="mt-3">
                {cmd.includes("\n") && !cmd.startsWith("pnpm ") ? (
                  <pre className="sf-code-preview sf-panel myscroll" tabIndex={0} aria-label="Generated project structure"><code>{cmd}</code></pre>
                ) : <CommandBlock command={cmd} showShellPrompt={!cmd.startsWith("NEXT_PUBLIC_")} />}
              </div>
            ))}
            {section.links && <ul>{section.links.map(({ label, href }) => <li key={href}><a className="sf-link" href={href}>{label}</a></li>)}</ul>}
            {section.table && (
              <div className="sf-panel sf-table-panel mt-4">
                <table className="sf-table sf-doc-table">
                  <caption className="sr-only">{section.title}</caption>
                  <thead><tr><th>Flag</th><th>Description</th></tr></thead>
                  <tbody>
                    {section.table.map(({ flag, description }) => (
                      <tr key={flag}><th scope="row"><code>{flag}</code></th><td>{description}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
