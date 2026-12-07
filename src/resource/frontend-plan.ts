import fs from 'node:fs/promises';
import ejs from 'ejs';
import { getTemplatePath } from '../utils/file.js';
import type { preflightResourceUi } from './preflight-ui.js';
import { inspectPath } from './paths.js';
import type { FileChange } from './plan.js';
import type { ResourceField, ResourceNaming } from './types.js';

const templates = ['page.tsx', 'resource-crud.tsx', 'resource-form.tsx', 'hooks.ts', 'service.ts'];
const titleCase = (value: string) => value[0].toUpperCase() + value.slice(1);

async function renderFrontend(destinations: string[], naming: ResourceNaming, fields: ResourceField[], contracts: string) {
  const data = {
    ...naming,
    title: titleCase(naming.plural),
    singularTitle: titleCase(naming.singular),
    contractsImport: JSON.stringify(contracts),
    apiRoute: JSON.stringify('/' + naming.plural),
    fieldDefinitions: JSON.stringify(fields.map(({ name, type }) => ({
      name, type, label: titleCase(name.replace(/_/g, ' ')),
    }))),
  };
  return Promise.all(templates.map(async (template, index) => ({
    path: destinations[index],
    content: ejs.render(await fs.readFile(getTemplatePath('resource', 'web', template + '.ejs'), 'utf8'), data),
  })));
}

export function frontendDestinations(src: string, plural: string): string[] {
  return [
    `${src}/app/(dashboard)/dashboard/${plural}/page.tsx`,
    `${src}/components/resources/${plural}/resource-crud.tsx`,
    `${src}/components/resources/${plural}/resource-form.tsx`,
    `${src}/hooks/use-${plural}.ts`,
    `${src}/services/${plural}.service.ts`,
  ];
}

export async function frontendChanges(root: string, web: Awaited<ReturnType<typeof preflightResourceUi>>, naming: ResourceNaming, fields: ResourceField[]) {
  const { src, contractsName, navigationFile, updateNavigation } = web;
  const destinations = frontendDestinations(src, naming.plural);
  const changes: FileChange[] = await renderFrontend(destinations, naming, fields, contractsName);
  for (const primitive of ['table', 'skeleton']) {
    const filename = `${primitive}.tsx`;
    const destination = `${src}/components/ui/${filename}`;
    if (!(await inspectPath(root, destination))) {
      const template = getTemplatePath('web', 'src', 'components', 'ui', `${filename}.ejs`);
      changes.push({ path: destination, content: ejs.render(await fs.readFile(template, 'utf8')) });
    }
  }
  changes.push({
    path: `${src}/${navigationFile}`,
    content: (original) => updateNavigation(original.toString(), `/dashboard/${naming.plural}`,
      naming.plural[0].toUpperCase() + naming.plural.slice(1)),
  });
  return changes;
}
