import type { ScaffoldStep } from "@/lib/build-scaffold-steps";
import { CommandBlock } from "./command-block";

export function ScaffoldStepList({ steps }: { steps: ScaffoldStep[] }) {
  return (
    <ol className="sf-stepper">
      {steps.map(({ command, title, description }, index) => (
        <li key={title}>
          <span aria-hidden="true" className="sf-step-number">{String(index + 1).padStart(2, "0")}</span>
          <div className="min-w-0">
            <h3>{title}</h3>
            {description && <p>{description}</p>}
            {command && <CommandBlock command={command} compact className="mt-2.5" />}
          </div>
        </li>
      ))}
    </ol>
  );
}
