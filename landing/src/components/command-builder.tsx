"use client";

import {
  ChevronDown,
  Database,
  Layers3,
  LayoutDashboard,
  RotateCcw,
  Server,
  Terminal,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  trackCommandBuilderOpened,
  trackBuilderCommandCopy,
  trackPresetSelected,
} from "@/lib/analytics";
import { CLI_VERSION } from "@/data/product";
import { PRESET_DETAILS } from "@/data/tech-stack";
import {
  BUILDER_DEFAULTS,
  buildCreateCommand,
  normalizeProjectName,
  type CreateCommandOptions,
  type Database as DatabaseType,
  type Preset,
} from "@/lib/build-create-command";
import { buildScaffoldSteps } from "@/lib/build-scaffold-steps";
import { CommandBlock } from "./command-block";
import { ScaffoldStepList } from "./scaffold-step-list";
import { SegmentedControl, type SegmentOption } from "./segmented-control";

const presets: SegmentOption<Preset>[] = [
  {
    value: "dashboard",
    label: "Dashboard",
    description: "Full web dashboard and ADMIN-only user management.",
    icon: <LayoutDashboard size={16} aria-hidden />,
  },
  {
    value: "minimal",
    label: "Minimal",
    description: "Full stack with a simpler dashboard.",
    icon: <Layers3 size={16} aria-hidden />,
  },
  {
    value: "api",
    label: "API only",
    description: "NestJS backend. No generated web app.",
    icon: <Server size={16} aria-hidden />,
  },
];
const databases: SegmentOption<DatabaseType>[] = [
  {
    value: "postgresql",
    label: "PostgreSQL",
    description: "Use a database server or the generated Compose service.",
    icon: <Database size={16} aria-hidden />,
  },
  {
    value: "sqlite",
    label: "SQLite",
    description: "Use a local file with no separate database service.",
    icon: <Database size={16} aria-hidden />,
  },
];

export function CommandBuilder({
  latestVersion,
  reservedNames,
}: {
  latestVersion: string | null;
  reservedNames: readonly string[];
}) {
  const [options, setOptions] = useState(BUILDER_DEFAULTS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const hasTrackedOpen = useRef(false);

  useEffect(() => {
    if (hasTrackedOpen.current) return;

    // The root layout's afterInteractive analytics script runs after this effect.
    const timer = window.setTimeout(() => {
      hasTrackedOpen.current = true;
      trackCommandBuilderOpened();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const nameHelpId = useId();
  const nameInputId = useId();
  const advancedId = useId();

  function setOption<Key extends keyof CreateCommandOptions>(
    key: Key,
    value: CreateCommandOptions[Key],
  ) {
    setOptions((current) => ({ ...current, [key]: value }));
  }

  const {
    skipPrompts,
    projectName,
    docker,
    install,
    database,
    preset,
    runner,
    pinVersion,
    cwd,
  } = options;
  const normalizedName = normalizeProjectName(projectName);
  const nameError =
    projectName.trim() && !normalizedName
      ? "Enter a project name containing at least one letter or number."
      : normalizedName.length > 214
        ? "The generated package name must be 214 characters or fewer."
        : ["node_modules", "favicon.ico"].includes(normalizedName)
          ? "Choose a different name. npm reserves this package name."
          : reservedNames.includes(normalizedName)
            ? "Choose a name that differs from a built-in Node.js module."
            : "";
  const nameHint =
    nameError ||
    (!projectName.trim()
      ? "Uses my-app if left blank."
      : normalizedName !== projectName
        ? `StackForge will use ${normalizedName} as the folder and package name.`
        : "The generated folder and package use this name.");
  const summary = [
    ["Scaffold mode", skipPrompts ? "Fast flags" : "Interactive wizard"],
    ["Preset", skipPrompts ? PRESET_DETAILS[preset].name : "Dashboard"],
    [
      "Database",
      skipPrompts
        ? database === "postgresql"
          ? "PostgreSQL"
          : "SQLite"
        : "Choose in wizard",
    ],
    [
      "Docker files",
      skipPrompts ? (docker ? "Included" : "Skipped") : "Choose in wizard",
    ],
    [
      "Dependencies",
      skipPrompts
        ? install
          ? "Install automatically"
          : "Install manually"
        : "Choose in wizard",
    ],
    [
      "CLI version",
      pinVersion
        ? CLI_VERSION
        : latestVersion
          ? `Latest · v${latestVersion}`
          : "Latest release",
    ],
    ...(skipPrompts && cwd.trim() ? [["Output directory", cwd.trim()]] : []),
  ];

  return (
    <div className="sf-builder" id="command-builder">
      <section
        className="sf-panel sf-builder-config"
        aria-labelledby="builder-config-heading"
      >
        <div className="sf-builder-panel-header">
          <h2 id="builder-config-heading">Configuration</h2>
          <button
            type="button"
            className="sf-reset"
            onClick={() => {
              setOptions(BUILDER_DEFAULTS);
              setAdvancedOpen(false);
            }}
          >
            <RotateCcw size={14} aria-hidden /> Reset to defaults
          </button>
        </div>
        <div className="sf-config-content">
          <SegmentedControl
            label="Scaffold mode"
            variant="cards"
            value={skipPrompts ? "flags" : "wizard"}
            onChange={(value) => setOption("skipPrompts", value === "flags")}
            options={[
              {
                value: "flags",
                label: "Fast flags",
                description: "Pass the configuration as CLI flags and skip prompts.",
              },
              {
                value: "wizard",
                label: "Interactive wizard",
                description: "Answer project questions in your terminal.",
              },
            ]}
          />

          <div className="sf-field">
            <label className="sf-field-label" htmlFor={nameInputId}>
              Project name
            </label>
            <input
              id={nameInputId}
              className="sf-input"
              value={projectName}
              onChange={(event) => setOption("projectName", event.target.value)}
              placeholder="my-app"
              autoComplete="off"
              spellCheck={false}
              aria-describedby={nameHelpId}
              aria-invalid={!!nameError}
            />
            <span
              id={nameHelpId}
              className="sf-field-help"
              data-error={!!nameError}
            >
              {nameHint}
            </span>
          </div>

          {skipPrompts ? (
            <>
              <SegmentedControl
                label="Preset"
                value={preset}
                onChange={(value) => {
                  if (value === preset) return;

                  setOption("preset", value);
                  trackPresetSelected(value);
                }}
                options={presets}
                variant="cards"
              />
              <SegmentedControl
                label="Database"
                value={database}
                onChange={(value) => setOption("database", value)}
                options={databases}
                variant="cards"
              />

              <fieldset className="sf-field">
                <legend className="sf-field-label">Development tooling</legend>
                <div className="sf-toggle-list">
                  <label>
                    <span>
                      <strong>Include Docker files</strong>
                      <small>
                        Generate Dockerfiles and a Compose configuration.
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      checked={docker}
                      onChange={(event) =>
                        setOption("docker", event.target.checked)
                      }
                    />
                  </label>
                  <label>
                    <span>
                      <strong>Install dependencies automatically</strong>
                      <small>Requires pnpm on your machine.</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={install}
                      onChange={(event) =>
                        setOption("install", event.target.checked)
                      }
                    />
                  </label>
                </div>
              </fieldset>
            </>
          ) : (
            <p className="sf-builder-note">
              The wizard uses the Dashboard preset. It asks for a project
              description, database, Docker support, and dependency
              installation.
            </p>
          )}

          <div className="sf-field">
            <h3 className="sf-field-label">Execution</h3>
            <div className="sf-execution">
              <SegmentedControl
                label="Runner"
                value={runner}
                onChange={(value) => setOption("runner", value)}
                options={[
                  { value: "npx", label: "npx" },
                  { value: "pnpm", label: "pnpm dlx" },
                ]}
              />
              <SegmentedControl
                label="CLI version"
                value={pinVersion ? "pinned" : "latest"}
                onChange={(value) =>
                  setOption("pinVersion", value === "pinned")
                }
                options={[
                  { value: "pinned", label: `v${CLI_VERSION}` },
                  { value: "latest", label: "Latest" },
                ]}
              />
            </div>
          </div>

          {skipPrompts && (
            <div className="sf-advanced">
              <button
                type="button"
                onClick={() => setAdvancedOpen(!advancedOpen)}
                aria-expanded={advancedOpen}
                aria-controls={advancedId}
              >
                Advanced options{" "}
                <ChevronDown
                  size={17}
                  className={advancedOpen ? "rotate-180" : ""}
                  aria-hidden
                />
              </button>
              <div id={advancedId} hidden={!advancedOpen}>
                <label className="sf-field">
                  <span className="sf-field-label">
                    Output directory{" "}
                    <code className="sf-inline-meta">-c, --cwd</code>
                  </span>
                  <input
                    className="sf-input"
                    value={cwd}
                    onChange={(event) => setOption("cwd", event.target.value)}
                    placeholder="./projects"
                  />
                  <span className="sf-field-help">
                    The CLI creates the project inside this folder. Leave blank
                    to use your current directory.
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="sf-builder-output">
        <section id="generated-command" aria-label="Generated command">
          <CommandBlock
            variant="panel"
            command={buildCreateCommand(options, CLI_VERSION)}
            className="sf-output-command"
            copyDisabled={!!nameError}
            onCopy={() => {
              trackBuilderCommandCopy({
                mode: skipPrompts ? "flags" : "wizard",
                preset: skipPrompts ? preset : "dashboard",
                runner,
                version_type: pinVersion ? "pinned" : "latest",
                ...(skipPrompts
                  ? {
                      database,
                      docker,
                      install,
                    }
                  : {}),
              });
            }}
            header={
              <>
                <h2>
                  <Terminal size={17} aria-hidden /> Generated command
                </h2>
                <span className="sf-live-status">Live preview</span>
              </>
            }
            footer={
              <dl className="sf-config-summary">
                {summary.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            }
          />
        </section>

        <section
          className="sf-panel sf-builder-steps"
          aria-labelledby="after-scaffold-heading"
        >
          <div className="sf-builder-panel-header">
            <h2 id="after-scaffold-heading">After scaffolding</h2>
          </div>
          <ScaffoldStepList steps={buildScaffoldSteps(options)} />
        </section>
      </div>
    </div>
  );
}
