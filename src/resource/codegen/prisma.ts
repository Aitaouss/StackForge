import { prismaScalarType } from "../field-types.js";
import type { GenerateResourceContext } from "../types.js";

export function renderPrismaModelBlock(ctx: GenerateResourceContext): string {
  const { naming, fields } = ctx;
  const { pascal, table } = naming;

  const scalarLines = fields
    .map((f) => `  ${f.name}     ${prismaScalarType(f.type)}`)
    .join("\n");

  return `
model ${pascal} {
  id        String   @id @default(uuid())
${scalarLines}
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("${table}")
}
`.trimStart();
}
