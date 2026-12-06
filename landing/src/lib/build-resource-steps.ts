import { quoteResourceShellArgument, type ResourceCommandPreview } from "./build-resource-command";
import type { ScaffoldStep } from "./build-scaffold-steps";

export function buildResourceSteps(preview: ResourceCommandPreview): ScaffoldStep[] {
  if (preview.dryRun) {
    return [
      { title: "Review the plan", description: "Check the CLI’s planned file changes and any workspace errors. A dry run writes no files." },
      { title: "Generate after review", description: "Rerun without --dry-run. Apply the development migration and build the shared contracts only after generation succeeds. For a customized workspace, follow the CLI’s actual output." },
    ];
  }

  const steps: ScaffoldStep[] = [];
  if (preview.cwd !== "") {
    // A relative prefix avoids cd option parsing and CDPATH lookup.
    const workspace = preview.cwd.startsWith("/") ? preview.cwd : "./" + preview.cwd;
    steps.push({
      title: "Enter the generated project",
      command: "cd " + quoteResourceShellArgument(workspace),
      description: "Run the remaining commands inside this workspace. The generator’s --cwd option does not change the terminal’s working directory.",
    });
  }

  steps.push(
    {
      title: "Apply the development migration",
      command: `pnpm --filter './apps/api' exec prisma migrate dev --name add_${preview.resourceName}`,
      description: "From the workspace root, run this after generation succeeds. This example uses the standard development layout. For a customized workspace, follow the CLI’s actual output. Use your reviewed migration process for production.",
    },
    { title: "Build the shared contracts", command: "pnpm --filter ./packages/contracts run build" },
    { title: "Start the development server", command: "pnpm dev" },
  );
  return steps;
}
