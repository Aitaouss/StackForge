"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  trackInstallCommandCopy,
  type InstallCommandSource,
} from "@/lib/analytics";

export function CopyButton({
  text,
  className,
  label = "Copy",
  iconOnly = false,
  disabled = false,
  trackingSource,
  onCopy,
}: {
  text: string;
  className?: string;
  label?: string;
  iconOnly?: boolean;
  disabled?: boolean;
  trackingSource?: InstallCommandSource;
  onCopy?: () => void;
}) {
  const [status, setStatus] = useState<"copied" | "error" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    clearTimeout(timer.current);

    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");

      try {
        if (trackingSource) {
          trackInstallCommandCopy(trackingSource);
        }

        onCopy?.();
      } catch {
        // Analytics must not interrupt clipboard functionality.
      }
    } catch {
      setStatus("error");
    }

    timer.current = setTimeout(() => setStatus(null), 2400);
  }

  const feedback =
    status === "copied" ? "Copied" : status === "error" ? "Copy failed" : label;
  return (
    <button
      type="button"
      onClick={copy}
      disabled={disabled}
      title={feedback}
      aria-label={label}
      data-copied={status === "copied"}
      className={cn("sf-copy", className)}
    >
      {status === "copied" ? (
        <Check size={15} aria-hidden />
      ) : (
        <Copy size={14} aria-hidden />
      )}
      {!iconOnly && <span aria-hidden>{feedback}</span>}
      <span className="sr-only" role="status">
        {status ? feedback : ""}
      </span>
    </button>
  );
}
