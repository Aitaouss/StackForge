import { BUILDER_DEFAULTS, normalizeProjectName, quoteShellArgument } from "./build-create-command";
import type { CreateCommandOptions } from "./build-create-command";

export type ScaffoldStep = {
  command?: string;
  title: string;
  description?: string;
};

type SetupOptions = Pick<CreateCommandOptions, "skipPrompts" | "install" | "database" | "docker" | "cwd" | "projectName" | "preset">;

export function buildScaffoldSteps(options: SetupOptions): ScaffoldStep[] {
  const wizard = !options.skipPrompts;
  const name = normalizeProjectName(options.projectName) || BUILDER_DEFAULTS.projectName;
  const parent = options.cwd.trim().replace(/\/$/, "");
  const path = !wizard && options.cwd.trim() ? (parent || "") + "/" + name : name;
  const steps: ScaffoldStep[] = [
    {
      title: "Enter the new project",
      command: `cd ${quoteShellArgument(path.startsWith("-") ? "./" + path : path)}`,
      description: wizard ? "Use the folder name you confirmed in the wizard." : "Run the remaining steps from this folder.",
    },
  ];

  if (wizard || !options.install) {
    steps.push({
      command: "pnpm install",
      title: "Install dependencies",
      description: wizard ? "Only needed if you skipped auto-install in the wizard." : undefined,
    });
  }

  if (wizard) {
    steps.push({
      title: "Prepare your database service",
      description: "If you chose PostgreSQL, start your database and check DATABASE_URL in apps/api/.env. SQLite uses a local file.",
    });
  } else if (options.database === "postgresql") {
    steps.push(options.docker
      ? { command: "docker compose up -d postgres", title: "Start PostgreSQL" }
      : { title: "Connect to PostgreSQL", description: "Start a PostgreSQL server and set DATABASE_URL in apps/api/.env." });
  }

  steps.push(
    { command: "pnpm run db:setup", title: "Prepare the database", description: "Generate Prisma Client and apply development migrations." },
    {
      command: "pnpm dev",
      title: "Start development",
      description: !wizard && options.preset === "api"
        ? "Starts the NestJS API and watches shared contracts."
        : "Starts the generated apps and watches shared contracts.",
    },
    { command: "pnpm run doctor", title: "Check your environment", description: "Optional. Verify Node, pnpm, project files, and environment settings." },
  );

  return steps;
}
