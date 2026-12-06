/** Browser-side command rules for the published v1.7.0 CLI. */
export type ResourcePreset = "dashboard" | "minimal" | "api";
export type ResourceFieldType = "string" | "int" | "float" | "decimal";

export type ResourceFieldDraft = {
  id: string;
  name: string;
  type: ResourceFieldType;
};

export type ResourceBuilderConfig = {
  preset: ResourcePreset;
  resourceName: string;
  fields: readonly ResourceFieldDraft[];
  withUi: boolean;
  dryRun: boolean;
  cwd: string;
};

export type EffectiveResourceField = Pick<ResourceFieldDraft, "name" | "type"> & {
  required: true;
};

export type ResourceValidationError =
  | { input: "resourceName" | "preset" | "fields" | "withUi" | "cwd"; message: string }
  | { input: "fieldName" | "fieldType"; rowId: string; message: string };

export type ResourceCommandPreview = {
  valid: true;
  /** Use the same POSIX command string for display and clipboard. */
  command: string;
  resourceName: string;
  plural: string;
  effectiveFields: EffectiveResourceField[];
  mode: "backend" | "full-stack";
  dryRun: boolean;
  cwd: string;
  /** Expected stock output. The CLI determines compatibility in the actual workspace. */
  expected: {
    prisma: { model: string; table: string };
    api: { method: "GET" | "POST" | "PATCH" | "DELETE"; path: string }[];
    contracts: { path: string; includesUiWireSchema: boolean };
    dashboardRoute?: string;
  };
};

export type ResourceCommandResult =
  | ResourceCommandPreview
  | { valid: false; errors: ResourceValidationError[] };

const RESOURCE_NAME = /^[a-z][a-z0-9]*$/;
const FIELD_NAME = /^[a-z][a-z0-9_]*$/;
const RESERVED_RESOURCES = new Set(["auth", "user", "users", "health", "prisma", "common", "config", "app"]);
const RESERVED_FIELDS = new Set(["id", "createdAt", "updatedAt"]);
const FIELD_TYPES = new Set<ResourceFieldType>(["string", "int", "float", "decimal"]);

export function pluralizeResource(singular: string): string {
  if (singular.endsWith("s")) return singular + "es";
  if (singular.endsWith("y") && singular.length > 1 && !/[aeiou]y$/.test(singular)) {
    return singular.slice(0, -1) + "ies";
  }
  return singular + "s";
}

/** Quote a literal argument for POSIX shells. PowerShell and CMD need their own serializer. */
export function quoteResourceShellArgument(value: string): string {
  if (/^[a-zA-Z0-9_./:=-]+$/.test(value)) return value;
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

export function buildResourceCommand(config: ResourceBuilderConfig): ResourceCommandResult {
  const { preset, resourceName, fields, withUi, dryRun, cwd } = config;
  const errors: ResourceValidationError[] = [];
  const plural = pluralizeResource(resourceName);

  if (!RESOURCE_NAME.test(resourceName)) {
    errors.push({ input: "resourceName", message: "Start with a lowercase letter and use only lowercase letters and digits." });
  } else if (RESERVED_RESOURCES.has(resourceName) || RESERVED_RESOURCES.has(plural)) {
    errors.push({ input: "resourceName", message: "This name or its plural is reserved by StackForge." });
  }

  if (preset !== "dashboard" && preset !== "minimal" && preset !== "api") {
    errors.push({ input: "preset", message: "Select Dashboard, Minimal, or API-only." });
  }
  if (withUi && preset === "api") {
    errors.push({ input: "withUi", message: "CRUD interface generation requires the Dashboard or Minimal preset." });
  }
  // Match C0 and C1 controls without requiring Unicode regex support in the TS target.
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1F\x7F-\x9F]/.test(cwd)) {
    errors.push({ input: "cwd", message: "The working directory cannot contain control characters." });
  }
  if (fields.length === 0 && resourceName !== "post") {
    errors.push({ input: "fields", message: "Add at least one required field." });
  }

  const counts = new Map<string, number>();
  for (const { name } of fields) counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const { id, name, type } of fields) {
    if (RESERVED_FIELDS.has(name)) {
      errors.push({ input: "fieldName", rowId: id, message: "StackForge generates this field automatically." });
    } else if (!FIELD_NAME.test(name)) {
      errors.push({ input: "fieldName", rowId: id, message: "Start with a lowercase letter and use only lowercase letters, digits, and underscores." });
    }
    if ((counts.get(name) ?? 0) > 1) {
      errors.push({ input: "fieldName", rowId: id, message: "Field names must be unique." });
    }
    if (!FIELD_TYPES.has(type)) {
      errors.push({ input: "fieldType", rowId: id, message: "Select string, int, float, or decimal." });
    }
  }

  if (errors.length) return { valid: false, errors };

  const flags = fields.map(({ name, type }) => "--field " + quoteResourceShellArgument(`${name}:${type}:required`));
  if (withUi) flags.push("--with-ui");
  if (dryRun) flags.push("--dry-run");
  if (cwd !== "") flags.push(quoteResourceShellArgument("--cwd=" + cwd));

  const collection = "/" + plural;
  const item = collection + "/:id";
  return {
    valid: true,
    command: [`pnpm exec stackforge g resource ${resourceName}`, ...flags.map(flag => "  " + flag)].join(" \\" + "\n"),
    resourceName,
    plural,
    effectiveFields: fields.length
      ? fields.map(({ name, type }) => ({ name, type, required: true }))
      : [
          { name: "title", type: "string", required: true },
          { name: "content", type: "string", required: true },
        ],
    mode: withUi ? "full-stack" : "backend",
    dryRun,
    cwd,
    expected: {
      prisma: { model: resourceName[0].toUpperCase() + resourceName.slice(1), table: plural },
      api: [
        { method: "GET", path: collection },
        { method: "POST", path: collection },
        { method: "GET", path: item },
        { method: "PATCH", path: item },
        { method: "DELETE", path: item },
      ],
      contracts: { path: `packages/contracts/src/${plural}.ts`, includesUiWireSchema: withUi },
      ...(withUi ? { dashboardRoute: "/dashboard/" + plural } : {}),
    },
  };
}
