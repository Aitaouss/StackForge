"use client";

import {
  ArrowRight, Braces, ChevronRight, Container, Database, FileCode2, FileJson,
  FileText, Folder, FolderOpen, GitBranch, KeyRound, Layers3, Network, Package,
  Server, Terminal, Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { PRESET_DETAILS } from "@/data/tech-stack";
import { workspaceFiles, type WorkspaceFile } from "@/data/workspace-examples";
import type { Preset } from "@/lib/build-create-command";
import { CodePreview } from "./code-preview";
import { CopyButton } from "./copy-button";
import { SectionHeading } from "./section-heading";
import { SegmentedControl, type SegmentOption } from "./segmented-control";

const presets: SegmentOption<Preset>[] = [
  { value: "dashboard", label: "Dashboard" },
  { value: "minimal", label: "Minimal" },
  { value: "api", label: "API only" },
];

const baselineFile = "stackforge.json";

type ArchitectureNode = { path: string; name: string; detail: string; icon: LucideIcon };
const nodes = {
  cli: { path: baselineFile, name: "StackForge CLI", detail: "stackforge.json", icon: Terminal },
  web: { path: "apps/web/src/services/auth.service.ts", name: "Next.js frontend", detail: "apps/web", icon: Layers3 },
  api: { path: "apps/api/src/health/health.controller.ts", name: "NestJS API", detail: "apps/api", icon: Server },
  auth: { path: "apps/api/src/auth/dto/login.dto.ts", name: "Authentication", detail: "Zod + JWT guard", icon: KeyRound },
  contracts: { path: "packages/contracts/src/auth.ts", name: "Shared contracts", detail: "packages/contracts", icon: Braces },
  prisma: { path: "apps/api/prisma/schema.prisma", name: "Prisma", detail: "apps/api/prisma", icon: Database },
  config: { path: "pnpm-workspace.yaml", name: "Workspace", detail: "pnpm-workspace.yaml", icon: Package },
  docker: { path: "docker-compose.yml", name: "Docker · optional", detail: "docker-compose.yml", icon: Container },
  ci: { path: ".github/workflows/ci.yml", name: "GitHub Actions", detail: ".github/workflows/ci.yml", icon: GitBranch },
} satisfies Record<string, ArchitectureNode>;

type FileTree = { name: string; path: string; children: FileTree[]; file?: WorkspaceFile };

function makeTree(files: WorkspaceFile[]): FileTree[] {
  const root: FileTree[] = [];
  for (const file of files) {
    const names = file.path.split("/");
    let parent = root;
    names.forEach((name, index) => {
      const path = names.slice(0, index + 1).join("/");
      let node = parent.find((entry) => entry.name === name);
      if (!node) {
        node = { name, path, children: [], file: index === names.length - 1 ? file : undefined };
        parent.push(node);
      }
      parent = node.children;
    });
  }
  return root;
}

function FileIcon({ name }: { name: string }) {
  const Icon = name.endsWith(".json") ? FileJson
    : name.endsWith(".md") ? FileText
    : /\.ya?ml$/.test(name) ? Workflow : FileCode2;
  return <Icon size={14} aria-hidden />;
}

function TreeList({ nodes, selected, openPaths, toggle, select }: {
  nodes: FileTree[];
  selected: string;
  openPaths: ReadonlySet<string>;
  toggle: (path: string) => void;
  select: (path: string) => void;
}) {
  return (
    <ul>
      {nodes.map((node) => {
        if (node.file) {
          return (
            <li key={node.path}>
              <button type="button" aria-current={selected === node.path ? "true" : undefined} onClick={() => select(node.path)}>
                <FileIcon name={node.name} /><span>{node.name}</span>
              </button>
            </li>
          );
        }
        const open = openPaths.has(node.path);
        return (
          <li key={node.path}>
            <button type="button" aria-expanded={open} onClick={() => toggle(node.path)}>
              <ChevronRight className={open ? "rotate-90" : ""} size={13} aria-hidden />
              {open ? <FolderOpen size={14} aria-hidden /> : <Folder size={14} aria-hidden />}
              <span>{node.name}</span>
            </button>
            {open && <TreeList nodes={node.children} selected={selected} openPaths={openPaths} toggle={toggle} select={select} />}
          </li>
        );
      })}
    </ul>
  );
}

function ArchitectureNodeButton({ node, selected, select }: {
  node: ArchitectureNode; selected: string; select: (path: string) => void;
}) {
  const Icon = node.icon;
  return (
    <button
      type="button"
      className="sf-arch-node"
      aria-pressed={selected === node.path}
      onClick={() => select(node.path)}
    >
      <span className="sf-arch-icon"><Icon size={17} aria-hidden /></span>
      <span className="min-w-0">
        <span className="sf-arch-name">{node.name}</span>
        <code>{node.detail}</code>
      </span>
    </button>
  );
}

function RuntimeDiagram({ preset, selected, select }: {
  preset: Preset; selected: string; select: (path: string) => void;
}) {
  const hasWeb = preset !== "api";
  const contractsSelected = selected === nodes.contracts.path;
  const diagramId = useId();
  const node = (item: ArchitectureNode) => <ArchitectureNodeButton node={item} selected={selected} select={select} />;
  return (
    <div className="sf-arch-diagram" data-has-web={hasWeb} data-contracts-selected={contractsSelected}>
      <div className="sf-arch-diagram-top">
        {node(nodes.cli)}
        <p>Generates the workspace below</p>
      </div>
      <div className="sf-arch-runtime">
        <h3 className="sf-inline-meta"><Network size={15} aria-hidden /> Application runtime</h3>
        <div className="sf-arch-contracts">
          {node(nodes.contracts)}
          <p>Types consumed by {hasWeb ? "the web client and API" : "the API"}.</p>
        </div>

        {hasWeb && (
          <svg className="sf-arch-contract-lines" viewBox="0 0 1000 50" preserveAspectRatio="none" aria-hidden="true">
            <path d="M500 0 V18 H126 V50 M500 18 V50" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        <div className="sf-arch-runtime-row">
          {hasWeb && (
            <>
              <div className="sf-arch-runtime-column">{node(nodes.web)}</div>
              <div className="sf-arch-connector"><span>REST / Axios</span><ArrowRight size={19} aria-hidden /></div>
            </>
          )}
          <div className="sf-arch-runtime-column">
            {node(nodes.api)}
            <span className="sf-arch-subline" aria-hidden />
            {node(nodes.auth)}
          </div>
          <div className="sf-arch-connector"><span>Prisma Client</span><ArrowRight size={19} aria-hidden /></div>
          <div className="sf-arch-runtime-column">
            {node(nodes.prisma)}
            <span className="sf-arch-subline" aria-hidden />
            <div className="sf-arch-database">
              <Database size={15} aria-hidden />
              <span>PostgreSQL or SQLite</span>
            </div>
          </div>
        </div>
      </div>
      <div className="sf-arch-infra" aria-labelledby={diagramId}>
        <h3 id={diagramId} className="sf-inline-meta">Workspace &amp; infrastructure</h3>
        <div>{node(nodes.config)}{node(nodes.docker)}{node(nodes.ci)}</div>
      </div>
    </div>
  );
}

export function Architecture() {
  const [preset, setPreset] = useState<Preset>("dashboard");
  const [selected, setSelected] = useState(baselineFile);
  const [openPaths, setOpenPaths] = useState(() => new Set(["apps", "apps/api", "packages"]));
  const treeRef = useRef<HTMLElement>(null);
  const files = workspaceFiles(preset);
  const active = files.find(({ path }) => path === selected) ?? files[0];

  useEffect(() => {
    const tree = treeRef.current;
    const button = tree?.querySelector<HTMLElement>('button[aria-current="true"]');
    if (!tree || !button) return;
    const treeRect = tree.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    if (buttonRect.top < treeRect.top || buttonRect.bottom > treeRect.bottom) {
      tree.scrollTop += buttonRect.top - treeRect.top - tree.clientHeight / 2;
    }
  }, [active.path, preset]);

  function select(path: string) {
    setSelected(path);
    const parents = path.split("/").slice(0, -1);
    setOpenPaths((current) => {
      const next = new Set(current);
      parents.forEach((_, index) => next.add(parents.slice(0, index + 1).join("/")));
      return next;
    });
  }

  function toggle(path: string) {
    setOpenPaths((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  return (
    <section id="architecture" className="sf-section sf-architecture" aria-labelledby="architecture-heading">
      <div className="sf-shell">
        <SectionHeading id="architecture-heading" label="Architecture explorer" title="Understand your architecture before you build.">
          Switch presets to see what StackForge generates. Select a node to open a related source file.
        </SectionHeading>
        <div className="sf-arch-preset">
          <SegmentedControl
            label="Architecture preset"
            showLegend={false}
            options={presets}
            value={preset}
            onChange={(value) => {
              setPreset(value);
              if (!workspaceFiles(value).some(({ path }) => path === selected)) select(baselineFile);
            }}
          />
          <p aria-live="polite">{PRESET_DETAILS[preset].description}</p>
          <a href="#project-explorer" className="sf-link sf-arch-jump">Jump to file preview</a>
        </div>
        <div className="sf-panel sf-arch-panel">
          <RuntimeDiagram preset={preset} selected={selected} select={select} />
          <div className="sf-explorer" id="project-explorer">
            <div className="sf-window-bar">
              <h3 className="sf-window-tab"><Folder size={16} aria-hidden /> Project explorer</h3>
              <p className="sf-inline-meta">PostgreSQL + Docker sample</p>
            </div>
            <div className="sf-explorer-layout">
              <nav aria-label="Example project files" className="sf-file-tree myscroll" ref={treeRef}>
                <TreeList nodes={makeTree(files)} selected={active.path} openPaths={openPaths} toggle={toggle} select={select} />
              </nav>
              <div className="sf-file-preview">
                <div className="sf-file-heading">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileIcon name={active.path} />
                    <div className="min-w-0">
                      <p className="font-mono" aria-live="polite">{active.path}</p>
                      {active.excerpt && <p className="sf-inline-meta">Excerpt</p>}
                    </div>
                  </div>
                  <CopyButton text={active.source} label="Copy code" />
                </div>
                <CodePreview key={active.path + preset} source={active.source} label={`Source for ${active.path}`} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
