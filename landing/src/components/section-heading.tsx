import type { ReactNode } from "react";

export function SectionHeading({ id, label, title, children }: {
  id: string;
  label: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="sf-section-heading">
      <p className="sf-eyebrow">{label}</p>
      <h2 id={id} className="sf-title">{title}</h2>
      {children && <p className="sf-lead">{children}</p>}
    </header>
  );
}
