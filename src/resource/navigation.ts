export function patchNavigation(header: string, href: string, label: string): string {
  if (!/^\/dashboard\/[a-z0-9]+$/.test(href) || !/^[a-z0-9]+$/i.test(label)) {
    throw new Error('Invalid generated dashboard navigation entry.');
  }
  const declarations = [...header.matchAll(/^const NAV = \[\r?\n([\s\S]*?)^\] as const;\r?$/gm)];
  const rows = declarations[0]?.[1] ?? '';
  const entry = /^([ \t]+)\{\s*href:\s*(['"])(\/dashboard(?:\/[a-z0-9-]+)*)\2,\s*label:\s*(['"])[^'"\r\n]*\4(?:,\s*resource:\s*true)?\s*\},[ \t]*\r?\n/gm;
  const entries = [...rows.matchAll(entry)];
  const links = entries.map((match) => match[3]);
  const desktop = [...header.matchAll(/<nav\b[^>]*\baria-label="Dashboard"[^>]*>[\s\S]*?<\/nav>/g)];
  const menus = [...header.matchAll(/^[ \t]*<DropdownMenuSeparator \/>\r?\n(?=(?:[ \t]*\r?\n)*[ \t]*<DropdownMenuItem onClick=\{logout\})/gm)];
  const content = [...header.matchAll(/<DropdownMenuContent\b[^>]*>[\s\S]*?<\/DropdownMenuContent>/g)];
  const mobileStart = '              {/* StackForge resource links */}';
  const mobileEnd = '              {/* End StackForge resource links */}';
  const mobile = [
    mobileStart,
    "              {NAV.filter((item) => 'resource' in item && item.resource).map((item) => (",
    '                <DropdownMenuItem key={item.href} asChild className="md:hidden">',
    '                  <Link href={item.href}>{item.label}</Link>',
    '                </DropdownMenuItem>',
    '              ))}',
    mobileEnd,
  ];
  const newline = header.includes('\r\n') ? '\r\n' : '\n';
  const normalized = header.replace(/\r\n/g, '\n');
  const installed = normalized.includes(mobile.join('\n'));
  if (
    declarations.length !== 1 || rows.replace(entry, '').trim() || !links.includes('/dashboard') ||
    new Set(links).size !== links.length || desktop.length !== 1 ||
    !desktop[0][0].includes('NAV.map((item)') || !desktop[0][0].includes('href={item.href}') ||
    (header.match(/\bNAV\.map\(/g)?.length ?? 0) !== 1 ||
    content.length !== 1 || menus.length !== 1 ||
    menus[0].index! < content[0].index! ||
    menus[0].index! >= content[0].index! + content[0][0].length ||
    (installed ? !content[0][0].replace(/\r\n/g, '\n').includes(mobile.join('\n')) :
      normalized.includes(mobileStart) || normalized.includes(mobileEnd))
  ) {
    throw new Error('Cannot recognize dashboard navigation. Restore the scaffold navigation structure before retrying.');
  }
  if (links.includes(href) || header.includes(`"${href}"`) || header.includes(`'${href}'`)) {
    throw new Error(`Dashboard navigation already contains ${href}.`);
  }
  // Use the existing desktop list and add only resource entries to the account dropdown.
  const mobileBlock = mobile.join(newline);
  const declaration = declarations[0];
  const row = `${entries[0][1]}{ href: '${href}', label: '${label}', resource: true },${newline}`;
  let result = header.replace(declaration[0], () => declaration[0].replace(rows, () => rows + row));
  if (!installed) {
    result = result.replace(menus[0][0], () => mobileBlock + newline + menus[0][0]);
  }
  return result;
}

export function registerResourceNavigation(source: string, href: string, label: string): string {
  let entries: unknown;
  try {
    entries = JSON.parse(source);
  } catch {
    throw new Error('Cannot recognize dashboard navigation registry. Expected a JSON array.');
  }
  if (!Array.isArray(entries)) {
    throw new Error('Cannot recognize dashboard navigation registry. Expected a JSON array.');
  }
  const invalidIndex = entries.findIndex((entry) =>
    !entry || typeof entry.href !== 'string' || !/^\/dashboard\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.href) ||
    typeof entry.label !== 'string' || !entry.label.trim() ||
    (entry.icon !== undefined && (typeof entry.icon !== 'string' || !entry.icon.trim()))
  );
  if (invalidIndex !== -1) {
    throw new Error(`Cannot recognize dashboard navigation registry entry ${invalidIndex + 1}. Expected a dashboard path, non-empty label, and optional icon key.`);
  }

  const links = new Set([href]);
  for (const entry of entries) {
    if (links.has(entry.href)) {
      throw new Error(`Dashboard navigation already contains ${entry.href}. Remove the duplicate route before retrying.`);
    }
    links.add(entry.href);
  }
  return JSON.stringify([...entries, { href, label }], null, 2) + '\n';
}
