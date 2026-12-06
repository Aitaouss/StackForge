"use client";

import { Github, Menu, Star, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CLI_VERSION } from "@/data/product";
import { BrandLogo } from "./brand-logo";
import { ThemeToggle } from "./theme-toggle";
import { TrackedGitHubLink } from "./tracked-github-link";
import { TrackedNpmLink } from "./tracked-npm-link";

const NAV = [
  { href: "/#stack", label: "Stack" },
  { href: "/#features", label: "Features" },
  { href: "/#architecture", label: "Architecture" },
  { href: "/build", label: "Command Builder" },
  { href: "/build/resource", label: "Resource Builder" },
  { href: "/#cli", label: "CLI Reference" },
  { href: "/docs", label: "Docs" },
] as const;

export function Navbar({ stars }: { stars: number | null }) {
  const pathname = usePathname();
  const [activeSection, setActiveSection] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (pathname !== "/") return;

    const sections = ["stack", "features", "resource-showcase", "architecture", "cli", "usage"]
      .map((id) => document.getElementById(id));
    const header = document.querySelector(".sf-header");
    let frame = 0;

    function updateActiveSection() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const activationLine = (header?.getBoundingClientRect().bottom ?? 0) + 24;
        const section = sections.findLast((item) => item && item.getBoundingClientRect().top <= activationLine);
        setActiveSection(section?.id ?? "");
      });
    }

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    window.addEventListener("hashchange", updateActiveSection);
    window.addEventListener("pageshow", updateActiveSection);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      window.removeEventListener("hashchange", updateActiveSection);
      window.removeEventListener("pageshow", updateActiveSection);
    };
  }, [pathname]);

  const links = NAV.map(({ href, label }) => {
    const section = href.startsWith("/#");
    const current = section
      ? pathname === "/" && href === "/#" + activeSection
      : pathname === href || (href === "/docs" && pathname === "/contributing");
    return (
      <Link
        key={href}
        href={href}
        className="sf-nav-link"
        aria-current={current ? (section ? "location" : "page") : undefined}
        onClick={() => setMenuOpen(false)}
      >
        {label}
      </Link>
    );
  });

  const projectLinks = (
    <>
      <TrackedGitHubLink source="navbar" className="sf-nav-tool">
        <Github size={17} aria-hidden />
        GitHub
        {stars != null && (
          <span className="sf-inline-meta inline-flex items-center gap-1" aria-label={`${stars} stars`}>
            <Star size={12} aria-hidden />{stars.toLocaleString("en-US")}
          </span>
        )}
      </TrackedGitHubLink>
      <TrackedNpmLink source="navbar" className="sf-nav-tool font-mono">npm</TrackedNpmLink>
    </>
  );

  return (
    <header
      className="sf-header"
      onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="sf-shell sf-navbar">
        <Link href="/" className="sf-brand" onClick={() => setMenuOpen(false)}>
          <BrandLogo />
          <span className="sf-nav-version">v{CLI_VERSION}</span>
        </Link>
        <nav className="sf-nav-main" aria-label="Main navigation">{links}</nav>
        <div className="sf-nav-actions">
          <div className="sf-nav-tools">{projectLinks}</div>
          <ThemeToggle />
          <button
            ref={menuButton}
            type="button"
            className="sf-action sf-action-muted sf-header-button sf-menu-toggle"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
          </button>
        </div>
      </div>
      <div id="mobile-navigation" className="sf-mobile-menu" hidden={!menuOpen}>
        <div className="sf-shell py-3">
          <nav className="grid" aria-label="Mobile navigation">{links}</nav>
          <div className="mt-2 flex gap-5 border-t border-[var(--border)] px-3 pt-2">{projectLinks}</div>
        </div>
      </div>
    </header>
  );
}
