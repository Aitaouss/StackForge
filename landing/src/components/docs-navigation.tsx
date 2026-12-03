"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type DocsNavGroup = {
  title: string;
  sections: { id: string; title: string }[];
};

export function DocsNavigation({ groups }: { groups: DocsNavGroup[] }) {
  const [active, setActive] = useState(groups[0]?.sections[0]?.id ?? "");
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const sections = groups.flatMap((group) => group.sections)
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => !!section);
    let frame = 0;
    function update() {
      frame = 0;
      let current: HTMLElement | undefined = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top > 125) break;
        current = section;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = sections.at(-1);
      }
      if (current) setActive(current.id);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("hashchange", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("hashchange", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [groups]);

  function menu() {
    return groups.map(({ title, sections }) => (
      <div key={title} className="sf-doc-nav-group">
        <p>{title}</p>
        <ul>
          {sections.map(({ id, title: label }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={active === id ? "location" : undefined}
                onClick={() => {
                  setActive(id);
                  if (mobileMenu.current) mobileMenu.current.open = false;
                }}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    ));
  }

  return (
    <aside className="sf-doc-aside">
      <nav className="sf-doc-sidebar myscroll" aria-label="Documentation sections">{menu()}</nav>
      <details className="sf-doc-mobile sf-panel" ref={mobileMenu}>
        <summary>On this page <ChevronDown size={16} aria-hidden /></summary>
        <nav aria-label="Mobile documentation sections">{menu()}</nav>
      </details>
    </aside>
  );
}
