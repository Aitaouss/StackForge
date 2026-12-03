"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
};

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  variant = "compact",
  showLegend = true,
}: {
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  variant?: "compact" | "cards";
  showLegend?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={cn("sf-choice-group", className)}>
      <legend className={showLegend ? "sf-field-label" : "sr-only"}>{label}</legend>
      <div className={cn("sf-choices", variant === "cards" && "sf-choice-cards")} data-count={options.length}>
        {options.map((option) => (
          <label key={option.value} className="sf-choice">
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="sf-choice-content">
              <span className="sf-choice-name">{option.icon}{option.label}</span>
              {option.description && <span className="sf-choice-help">{option.description}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
