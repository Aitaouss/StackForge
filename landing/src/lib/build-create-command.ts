export type Preset = "dashboard" | "minimal" | "api";
export type Database = "postgresql" | "sqlite";
export type Runner = "npx" | "pnpm";

export type CreateCommandOptions = {
  runner: Runner;
  pinVersion: boolean;
  projectName: string;
  skipPrompts: boolean;
  preset: Preset;
  database: Database;
  docker: boolean;
  install: boolean;
  cwd: string;
};

/** Matches `create-stackforge-app -y` defaults. */
export const YES_MODE_DEFAULTS = {
  preset: "dashboard" as Preset,
  database: "postgresql" as Database,
  docker: true,
  install: true,
};

export function normalizeProjectName(name: string): string {
  return name.trim().toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_.]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_.]+|[-_.]+$/g, "");
}

export function quoteShellArgument(value: string): string {
  if (value.startsWith("~/")) return "~/" + quoteShellArgument(value.slice(2));
  if (/^[a-zA-Z0-9_./-]+$/.test(value)) return value;
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

export function buildCreateCommand(
  options: CreateCommandOptions,
  cliVersion: string,
): string {
  const projectName = normalizeProjectName(options.projectName) || BUILDER_DEFAULTS.projectName;
  const packageSpec = options.pinVersion
    ? `create-stackforge-app@${cliVersion}`
    : "create-stackforge-app@latest";
  const prefix = options.runner === "npx" ? "npx" : "pnpm dlx";
  const parts: string[] = [prefix, packageSpec, projectName];

  if (!options.skipPrompts) {
    return parts.join(" ");
  }

  parts.push("-y");

  if (options.preset !== YES_MODE_DEFAULTS.preset) {
    parts.push("-p", options.preset);
  }
  if (options.database !== YES_MODE_DEFAULTS.database) {
    parts.push("-d", options.database);
  }
  if (options.docker !== YES_MODE_DEFAULTS.docker) {
    parts.push(options.docker ? "--docker" : "--no-docker");
  }
  if (options.install !== YES_MODE_DEFAULTS.install) {
    parts.push(options.install ? "--install" : "--no-install");
  }

  const cwd = options.cwd.trim();
  if (cwd) {
    parts.push("-c", quoteShellArgument(cwd));
  }

  return parts.join(" ");
}

export const BUILDER_DEFAULTS: CreateCommandOptions = {
  runner: "npx",
  pinVersion: true,
  projectName: "my-app",
  skipPrompts: true,
  preset: YES_MODE_DEFAULTS.preset,
  database: YES_MODE_DEFAULTS.database,
  docker: YES_MODE_DEFAULTS.docker,
  install: YES_MODE_DEFAULTS.install,
  cwd: "",
};
