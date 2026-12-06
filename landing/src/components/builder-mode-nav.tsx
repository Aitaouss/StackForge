import Link from "next/link";

const modes = [
  { href: "/build", label: "Scaffold Project" },
  { href: "/build/resource", label: "Generate Resource" },
] as const;

export function BuilderModeNav({ active }: { active: (typeof modes)[number]["href"] }) {
  return (
    <nav aria-label="Builder mode" className="sf-builder-mode mb-5 flex flex-wrap gap-2">
      {modes.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={active === href ? "page" : undefined}
          className="sf-action sf-action-muted"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
