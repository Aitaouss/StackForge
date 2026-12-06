"use client";

import { sendGAEvent } from "@next/third-parties/google";

export type NpmClickSource = "navbar" | "hero" | "footer";
export type GitHubClickSource = "navbar" | "footer" | "hero";

export type InstallCommandSource = "hero" | "footer" | "quick_start";
export type ProjectPreset = "dashboard" | "minimal" | "api";
export type DatabaseType = "postgresql" | "sqlite";

type AnalyticsEvent =
  | "click_npm"
  | "click_github"
  | "install_command_copied"
  | "resource_builder_opened"
  | "resource_command_copied"
  | "builder_command_copied"
  | "command_builder_opened"
  | "preset_selected"
  | "docs_opened"
  | "architecture_viewed"
  | "chat_opened";

type AnalyticsParams = Record<string, string | number | boolean>;

function trackEvent(event: AnalyticsEvent, params: AnalyticsParams = {}): void {
  if (typeof window === "undefined") return;
  if (!process.env.NEXT_PUBLIC_GA_ID) return;

  try {
    sendGAEvent("event", event, params);
  } catch {
    // Optional telemetry must not interrupt the interaction that triggered it.
  }
}

// Existing events

export function trackNpmClick(source: NpmClickSource) {
  trackEvent("click_npm", { link_source: source });
}

export function trackGitHubClick(source: GitHubClickSource) {
  trackEvent("click_github", { link_source: source });
}

// Installation intent

export function trackInstallCommandCopy(source: InstallCommandSource) {
  trackEvent("install_command_copied", {
    source,
  });
}

// Command builder

export function trackCommandBuilderOpened() {
  trackEvent("command_builder_opened");
}

export function trackBuilderCommandCopy(config: {
  mode: "flags" | "wizard";
  preset: ProjectPreset;
  database?: DatabaseType;
  docker?: boolean;
  install?: boolean;
  runner: "npx" | "pnpm";
  version_type: "pinned" | "latest";
}) {
  trackEvent("builder_command_copied", config);
}
export function trackPresetSelected(preset: ProjectPreset) {
  trackEvent("preset_selected", { preset });
}

// Documentation and engagement

export function trackDocsOpened() {
  trackEvent("docs_opened");
}

export function trackArchitectureViewed() {
  trackEvent("architecture_viewed");
}

export function trackChatOpened() {
  trackEvent("chat_opened");
}

export function trackResourceBuilderOpened() {
  trackEvent("resource_builder_opened");
}

export function trackResourceCommandCopy(
  preset: ProjectPreset,
  withUi: boolean,
  dryRun: boolean,
  fieldCount: number,
) {
  const bucket = fieldCount >= 5 ? "5+" : fieldCount >= 2 ? "2-4" : fieldCount === 1 ? "1" : "0";
  trackEvent("resource_command_copied", {
    preset, with_ui: withUi, dry_run: dryRun, field_count_bucket: bucket,
  });
}
