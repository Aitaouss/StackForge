const tokens = /(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:import|from|export|extends|const|class|return|async|await|type|model|datasource|generator|true|false|null)\b|@[a-z][\w-]*|\b\d+(?:\.\d+)*\b|\b\w+(?=\())/gi;

export function CodePreview({ source, label, className = "" }: {
  source: string;
  label: string;
  className?: string;
}) {
  return (
    <pre className={`sf-code-preview myscroll ${className}`} tabIndex={0} aria-label={label}>
      <code>{source.split(tokens).map((part, index) => {
        if (index % 2 === 0) return part;
        const kind = part.startsWith("//") || part.startsWith("#")
          ? "comment"
          : /^['"]/.test(part) ? "string"
          : /^\d/.test(part) ? "number"
          : /^(import|from|export|extends|const|class|return|async|await|type|model|datasource|generator|true|false|null)$/.test(part)
            ? "keyword" : "function";
        return <span className={`sf-code-${kind}`} key={index}>{part}</span>;
      })}</code>
    </pre>
  );
}
