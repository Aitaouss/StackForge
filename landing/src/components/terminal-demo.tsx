import { Terminal } from "lucide-react";
import { CLI_VERSION, PRIMARY_INSTALL_CMD } from "@/data/product";

const prompts = [
  ["Project name:", "workbench"],
  ["Project description:", "A full-stack workspace"],
  ["Choose a database:", "PostgreSQL"],
  ["Generate Docker support?", "Yes"],
  ["Install dependencies automatically? (requires pnpm)", "Yes"],
];

export function TerminalDemo() {
  return (
    <figure className="sf-panel sf-terminal" aria-label="Example StackForge CLI session">
      <figcaption className="sf-window-bar">
        <span className="sf-window-tab"><Terminal size={14} aria-hidden /> Terminal</span>
        <span className="sf-inline-meta">CLI {CLI_VERSION}</span>
      </figcaption>
      <div className="sf-terminal-body font-mono">
        <p className="sf-terminal-command"><span aria-hidden>$ </span>{PRIMARY_INSTALL_CMD} --preset dashboard</p>
        <div className="mt-4 space-y-1">
          {prompts.map(([question, answer]) => (
            <p key={question}><span className="sf-code-flag" aria-hidden>? </span><span className="text-[var(--secondary)]">{question}</span>{" "}<span>{answer}</span></p>
          ))}
        </div>
        <div className="mt-4 space-y-1">
          <p className="text-[var(--secondary)]"><span aria-hidden>· </span>Installing dependencies...</p>
          <p className="text-[var(--accent-text)]"><span aria-hidden>✓ </span>Successfully created workbench</p>
          <p className="text-[var(--muted)]">Preset: dashboard</p>
        </div>
        <div className="sf-terminal-next">
          <p className="text-[var(--muted)]">Next steps:</p>
          <p>cd workbench</p>
          <p>docker compose up -d postgres</p>
          <p>pnpm run db:setup</p>
          <p>pnpm dev</p>
        </div>
      </div>
    </figure>
  );
}
