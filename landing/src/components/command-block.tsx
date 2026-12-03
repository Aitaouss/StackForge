import type { ReactNode } from "react";
import { CopyButton } from "./copy-button";
import { cn } from "@/lib/utils";
import type { InstallCommandSource } from "@/lib/analytics";

type CommandBlockProps = {
  command: string;
  className?: string;
  showShellPrompt?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  variant?: "bar" | "panel";
  compact?: boolean;
  copyDisabled?: boolean;
  trackingSource?: InstallCommandSource;
  onCopy?: () => void;
};

export function CommandBlock({
  command,
  className,
  showShellPrompt = true,
  header,
  footer,
  variant = "bar",
  compact = false,
  copyDisabled = false,
  trackingSource,
  onCopy,
}: CommandBlockProps) {
  const commandLine = (
    <div className={cn("sf-command", variant === "bar" && className)}>
      {showShellPrompt && (
        <span
          aria-hidden
          className="font-mono text-sm text-[var(--accent-text)]"
        >
          $
        </span>
      )}
      <div className="sf-command-output">
        <code>
          {command.split(/(\s+--?[a-z][\w-]*)/gi).map((part, index) =>
            /^\s+--?[a-z]/i.test(part) ? (
              <span className="sf-code-flag" key={index}>
                {part}
              </span>
            ) : (
              part
            ),
          )}
        </code>
      </div>
      <CopyButton
        disabled={copyDisabled}
        text={command}
        label={compact ? "Copy command" : "Copy"}
        iconOnly={compact}
        trackingSource={trackingSource}
        onCopy={onCopy}
      />{" "}
    </div>
  );

  if (variant === "bar") return commandLine;

  return (
    <div className={cn("sf-panel", className)}>
      {header && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-4">
          {header}
        </div>
      )}
      <div className="p-4 sm:p-5">{commandLine}</div>
      {footer && (
        <div className="border-t border-[var(--border)] px-5 py-4">
          {footer}
        </div>
      )}
    </div>
  );
}
