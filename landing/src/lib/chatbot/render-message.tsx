import Link from "next/link";
import type { ReactNode } from "react";

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**")) {
      parts.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[var(--foreground)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${i}`}
          className="rounded bg-[var(--background)] px-1 py-0.5 font-mono text-[0.85em] text-[var(--accent-text)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const external = href.startsWith("http");
        parts.push(
          external ? (
            <a
              key={`${keyPrefix}-l-${i}`}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="sf-link"
            >
              {label}
            </a>
          ) : (
            <Link
              key={`${keyPrefix}-l-${i}`}
              href={href}
              className="sf-link"
            >
              {label}
            </Link>
          ),
        );
      }
    }
    lastIndex = match.index + token.length;
    i += 1;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length ? parts : [text];
}

export function RenderBotMessage({ content }: { content: string }) {
  const segments = content.split("```");
  const nodes: ReactNode[] = [];

  segments.forEach((segment, index) => {
    if (index % 2 === 1) {
      nodes.push(
        <pre
          key={`code-${index}`}
          className="sf-code-preview sf-panel myscroll my-2"
          tabIndex={0}
          aria-label="Code example"
        >
          <code>{segment.trim()}</code>
        </pre>,
      );
      return;
    }

    const lines = segment.split("\n");
    let listBuffer: string[] = [];

    const flushList = () => {
      if (!listBuffer.length) return;
      nodes.push(
        <ul key={`ul-${index}-${nodes.length}`} className="my-2 list-disc space-y-1 pl-4 text-sm">
          {listBuffer.map((item, idx) => (
            <li key={idx} className="text-[var(--secondary)]">
              {renderInline(item, `li-${index}-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      listBuffer = [];
    };

    lines.forEach((line, li) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("- ")) {
        listBuffer.push(trimmed.slice(2));
        return;
      }
      flushList();
      if (!trimmed) return;
      nodes.push(
        <p key={`p-${index}-${li}`} className="text-sm leading-relaxed text-[var(--secondary)]">
          {renderInline(line, `p-${index}-${li}`)}
        </p>,
      );
    });
    flushList();
  });

  return <div className="space-y-1">{nodes}</div>;
}
