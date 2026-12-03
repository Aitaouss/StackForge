"use client";

import { Anvil, Github, Menu, Star, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CLI_VERSION } from "@/data/product";
import { ThemeToggle } from "./theme-toggle";
import { TrackedGitHubLink } from "./tracked-github-link";
import { TrackedNpmLink } from "./tracked-npm-link";

const NAV = [
  { href: "/#stack", label: "Stack" },
  { href: "/#features", label: "Features" },
  { href: "/#architecture", label: "Architecture" },
  { href: "/build", label: "Command Builder" },
  { href: "/#cli", label: "CLI Reference" },
  { href: "/docs", label: "Docs" },
] as const;

export function Navbar({ stars }: { stars: number | null }) {
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/") return;
    const sections = ["stack", "features", "architecture", "cli", "usage"]
      .map((id) => document.getElementById(id));
    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const current = sections.findLast((section) => section && section.getBoundingClientRect().top <= 130);
        setHash(current?.id && current.id !== "usage" ? "#" + current.id : "");
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  const links = NAV.map(({ href, label }) => {
    const section = href.startsWith("/#");
    const current = section
      ? pathname === "/" && href === "/" + hash
      : pathname === href || (href === "/docs" && pathname === "/contributing");
    return (
      <Link
        key={href}
        href={href}
        className="sf-nav-link"
        aria-current={current ? (section ? "location" : "page") : undefined}
        onClick={() => {
          setHash(section ? href.slice(1) : "");
          setMenuOpen(false);
        }}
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
        <Link href="/" className="sf-brand" onClick={() => { setMenuOpen(false); setHash(""); }}>
          <span className="sf-brand-mark"><Anvil size={18} aria-hidden /></span>
          StackForge <span className="sf-nav-version">v{CLI_VERSION}</span>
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
