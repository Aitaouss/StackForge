"use client";

import { ChevronDown, RotateCcw, Terminal } from "lucide-react";
import { useId, useState } from "react";
import { buildResourceCommand, pluralizeResource, type ResourceBuilderConfig, type ResourcePreset } from "@/lib/build-resource-command";
import { trackResourceCommandCopy } from "@/lib/analytics";
import { buildResourceSteps } from "@/lib/build-resource-steps";
import { CommandBlock } from "./command-block";
import { CopyButton } from "./copy-button";
import { ResourceFieldEditor } from "./resource-field-editor";
import { ScaffoldStepList } from "./scaffold-step-list";
import { SegmentedControl } from "./segmented-control";

const presets = [
  { value: "dashboard", label: "Dashboard", description: "Generate backend code and an optional CRUD interface." },
  { value: "minimal", label: "Minimal", description: "Generate backend code and an optional CRUD interface for the slim scaffold." },
  { value: "api", label: "API-only", description: "Generate backend code for a workspace without a web app." },
] as const;

const defaults: ResourceBuilderConfig = {
  preset: "dashboard", resourceName: "product",
  fields: [
    { id: "initial-name", name: "name", type: "string" },
    { id: "initial-price", name: "price", type: "decimal" },
  ],
  withUi: true, dryRun: false, cwd: "",
};

export function ResourceBuilder() {
  const [config, setConfig] = useState(defaults);
  const [advanced, setAdvanced] = useState(false);
  const id = useId();
  const result = buildResourceCommand(config);
  const errors = result.valid ? [] : result.errors;
  const nameError = errors.find(error => error.input === "resourceName");
  const cwdError = errors.find(error => error.input === "cwd");

  function patch(value: Partial<ResourceBuilderConfig>) {
    setConfig(current => ({ ...current, ...value }));
  }

  function selectPreset(preset: ResourcePreset) {
    setConfig(current => ({ ...current, preset, withUi: preset === "api" ? false : current.withUi }));
  }

  const summary = result.valid ? [
    ["Preset", presets.find(preset => preset.value === config.preset)?.label],
    ["Resource model", result.expected.prisma.model],
    ["Effective fields", result.effectiveFields.length],
    ["Generation mode", result.mode === "full-stack" ? "Full stack" : "Backend only"],
    ["API route", result.expected.api[0].path],
    ...(result.expected.dashboardRoute ? [["Dashboard route", result.expected.dashboardRoute]] : []),
    ["Dry run", result.dryRun ? "Enabled" : "Disabled"],
  ] : [];
  const commandHeading = (
    <>
      <h2 id={`${id}-command`}><Terminal size={17} aria-hidden /> Generated command</h2>
      {result.valid && <span className="sf-live-status">Live preview</span>}
    </>
  );

  return (
    <div className="sf-builder">
      <section className="sf-panel sf-builder-config" aria-labelledby={`${id}-config`}>
        <div className="sf-builder-panel-header">
          <h2 id={`${id}-config`}>Configuration</h2>
          <button type="button" className="sf-reset" onClick={() => { setConfig(defaults); setAdvanced(false); }}>
            <RotateCcw size={14} aria-hidden /> Reset to defaults
          </button>
        </div>
        <div className="sf-config-content">
          <div>
            <SegmentedControl label="Project preset" variant="cards" options={presets} value={config.preset} onChange={selectPreset} />
            <p className="sf-field-help">Match your existing workspace. This selection is used for compatibility, not as a CLI flag.</p>
          </div>
          <div className="sf-field">
            <label htmlFor={`${id}-name`} className="sf-field-label">Resource name</label>
            <input id={`${id}-name`} className="sf-input" value={config.resourceName} aria-invalid={!!nameError}
              aria-describedby={`${id}-name-help`} autoCapitalize="none" autoComplete="off" spellCheck={false}
              onChange={event => patch({ resourceName: event.target.value })} />
            <p id={`${id}-name-help`} className="sf-field-help break-words" data-error={!!nameError}>
              {nameError ? nameError.message : <>Use a singular name. Plural: <code>{pluralizeResource(config.resourceName)}</code>.</>}
            </p>
          </div>
          <ResourceFieldEditor fields={config.fields} errors={errors}
            defaults={result.valid && !config.fields.length ? result.effectiveFields : undefined}
            onChange={fields => patch({ fields })} />
          <fieldset className="sf-field">
            <legend className="sf-field-label">Generation options</legend>
            <div className="sf-toggle-list">
              <label>
                <span><strong id={`${id}-ui-label`}>Generate CRUD interface</strong>
                  <small id={`${id}-ui-help`}>{config.preset === "api" ? "API-only workspaces do not include a dashboard." : "Add an authenticated dashboard interface and navigation."}</small></span>
                <input type="checkbox" aria-labelledby={`${id}-ui-label`} aria-describedby={`${id}-ui-help`}
                  checked={config.withUi} disabled={config.preset === "api"} onChange={event => patch({ withUi: event.target.checked })} />
              </label>
              <label>
                <span><strong id={`${id}-dry-label`}>Preview without writing</strong>
                  <small id={`${id}-dry-help`}>Use --dry-run to validate and print the CLI’s plan without writing files.</small></span>
                <input type="checkbox" aria-labelledby={`${id}-dry-label`} aria-describedby={`${id}-dry-help`}
                  checked={config.dryRun} onChange={event => patch({ dryRun: event.target.checked })} />
              </label>
            </div>
          </fieldset>
          <div className="sf-advanced">
            <button type="button" aria-expanded={advanced} aria-controls={`${id}-advanced`} onClick={() => setAdvanced(!advanced)}>
              Advanced options <ChevronDown size={17} aria-hidden />
            </button>
            <div id={`${id}-advanced`} hidden={!advanced}>
              <label htmlFor={`${id}-cwd`} className="sf-field-label">Working directory</label>
              <input id={`${id}-cwd`} className="sf-input" value={config.cwd} placeholder="./my-project"
                aria-invalid={!!cwdError} aria-describedby={`${id}-cwd-help`} onChange={event => patch({ cwd: event.target.value })} />
              <p id={`${id}-cwd-help`} className="sf-field-help" data-error={!!cwdError}>
                {cwdError?.message ?? "Use a literal filesystem path or leave this blank for the current directory. Commands target POSIX shells and do not expand variables or tilde shorthand. PowerShell and Windows CMD are unverified."}
              </p>
            </div>
          </div>
        </div>
      </section>
      <div className="sf-builder-output">
        <section id="resource-command" tabIndex={-1} aria-labelledby={`${id}-command`}>
          {result.valid ? (
            <CommandBlock key={result.command} variant="panel" compact className="sf-output-command" command={result.command} header={commandHeading}
              onCopy={() => trackResourceCommandCopy(config.preset, config.withUi, config.dryRun, config.fields.length)}
              footer={<dl className="sf-config-summary">{summary.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>} />
          ) : (
            <div className="sf-panel sf-output-command">
              <div className="sf-builder-panel-header">{commandHeading}</div>
              <div className="flex items-center justify-between gap-3 p-4 sm:p-5">
                <p className="sf-field-help" data-error="true">Fix {errors.length} {errors.length === 1 ? "validation issue" : "validation issues"} to generate a command.</p>
                <CopyButton text="" label="Copy command" iconOnly disabled />
              </div>
            </div>
          )}
        </section>
        {result.valid && (
          <>
            <section className="sf-panel" aria-labelledby={`${id}-expected`}>
              <div className="sf-builder-panel-header"><h2 id={`${id}-expected`}>Expected outputs</h2></div>
              <div className="space-y-2 p-4 text-sm sm:p-5">
                <ul className="space-y-2 [overflow-wrap:anywhere]">
                  <li>Prisma model <code>{result.expected.prisma.model}</code></li>
                  <li>NestJS CRUD API <code>{result.expected.api[0].path}</code></li>
                  <li>Shared Zod contracts <code>{result.expected.contracts.path}</code></li>
                  {result.expected.dashboardRoute && <li>Dashboard CRUD interface <code>{result.expected.dashboardRoute}</code></li>}
                </ul>
                <p className="sf-field-help">The CLI checks actual workspace compatibility and collisions. Use a dry run to inspect the plan.</p>
              </div>
            </section>
            <section className="sf-panel sf-builder-steps" aria-labelledby={`${id}-steps`}>
              <div className="sf-builder-panel-header"><h2 id={`${id}-steps`}>{result.dryRun ? "After previewing" : "After generation"}</h2></div>
              <ScaffoldStepList steps={buildResourceSteps(result)} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
