import Image from "next/image";
import { PRESET_DETAILS, STACK_GROUPS } from "@/data/tech-stack";
import { SectionHeading } from "./section-heading";

export function TechStack() {
  return (
    <section id="stack" className="sf-section" aria-labelledby="stack-heading">
      <div className="sf-shell">
        <SectionHeading id="stack-heading" label="Technology stack" title="Built on a stack you already know.">
          Choose a full-stack workspace or an API foundation. Both start with the same package conventions.
        </SectionHeading>
        <div className="sf-ecosystem sf-panel">
          {STACK_GROUPS.map((group) => (
            <div key={group.name} className="sf-ecosystem-group">
              <h3>{group.name}</h3>
              <ul>
                {group.tools.map(({ name, slug }) => (
                  <li key={slug}>
                    <Image src={`/stack-icons.svg#${slug}`} alt="" width={21} height={21} unoptimized />
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="sf-preset-strip">
          <h3>Included by preset</h3>
          <dl>
            {Object.values(PRESET_DETAILS).map(({ name, description }) => (
              <div key={name}><dt>{name}</dt><dd>{description}</dd></div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
