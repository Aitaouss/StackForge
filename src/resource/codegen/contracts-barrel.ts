import path from 'node:path';

type ReadSource = (filename: string) => Promise<{ path: string; content: string }>;

function exportedNames(source: string): string[] {
  const names = [...source.matchAll(/\bexport\s+(?:(?:declare|abstract|async)\s+)*(?:const|let|var|type|interface|class|function|enum|namespace)\s+([\w$]+)/g)]
    .map((match) => match[1]);
  for (const match of source.matchAll(/\bexport\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const item of match[1].split(',')) {
      const name = item.trim().match(/([\w$]+)$/)?.[1];
      if (name) names.push(name);
    }
  }
  for (const match of source.matchAll(/\bexport\s+\*\s+as\s+([\w$]+)/g)) names.push(match[1]);
  return names;
}

export async function patchContractsBarrel(
  source: string,
  filename: string,
  plural: string,
  generated: string,
  readSource: ReadSource,
): Promise<string> {
  const moduleName = new RegExp(`\\bfrom\\s*['"]\\./${plural}(?:\\/index)?(?:\\.[cm]?[jt]sx?)?['"]`, 'i');
  if (moduleName.test(source)) throw new Error(`Shared contracts already export from ./${plural}.`);
  const reserved = new Set(exportedNames(generated));
  const visited = new Set([filename]);
  async function check(text: string, target: string): Promise<void> {
    // Retain quoted strings while stripping comments before recognizing export statements.
    const code = text.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
      (_match, quoted: string | undefined) => quoted ?? '');
    for (const symbol of exportedNames(code)) {
      if (reserved.has(symbol)) throw new Error(`Shared contracts already export ${symbol} from ${target}.`);
    }
    for (const match of code.matchAll(/\bexport\s+(?:type\s+)?\*\s+from\s*['"]([^'"]+)['"]/g)) {
      const specifier = match[1];
      if (!/^\.\.?\//.test(specifier)) throw new Error(`Cannot verify wildcard contract export "${specifier}" in ${target}.`);
      const modulePath = path.posix.join(path.posix.dirname(target), specifier).replace(/\.js$/, '');
      if (!(modulePath.startsWith('packages/contracts/src/'))) {
        throw new Error(`Cannot verify contract export outside the contracts source: ${specifier}.`);
      }
      const resolved = await readSource(modulePath);
      if (visited.has(resolved.path)) continue;
      visited.add(resolved.path);
      await check(resolved.content, resolved.path);
    }
  }
  await check(source, filename);
  return `${source.trimEnd()}\nexport * from './${plural}';\n`;
}
