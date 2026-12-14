import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger, type TargetConfiguration, type Tree } from '@nx/devkit';
import { dump as jsTomlDump, load } from 'js-toml';
import { parseDocument, YAMLSeq } from 'yaml';

// ===== Constants =====

const GENERATED_OUTPUTS = ['go', 'py', 'ts'] as const;
const SCHEMA_OUTPUTS = ['schema', 'schemas', 'openapi'] as const;
const GENERATED_SUFFIXES = [
  '.pb.go',
  '.connect.go',
  '_pb.py',
  '_pb2.py',
  '_pb2.pyi',
  '_connect.py',
  '_pb.ts',
  '_pb.js',
  '_pb.js.map',
  '_pb.d.ts',
  '_pb.d.ts.map',
];
const SCHEMA_SUFFIXES = ['.json', '.yaml', '.yml'];

const GO_SCAN_DIRS = ['libs/go', 'apps/go'];
const GO_DIRECT_PROJECTS = ['bufgen/go'];
const PY_SCAN_DIRS = ['libs/py', 'apps/py'];
const PY_DIRECT_PROJECTS = ['bufgen/py'];
const TS_SCAN_DIRS = ['libs/ts', 'apps/ts'];
const TS_DIRECT_PROJECTS = ['bufgen/ts', 'typegen'];

const _scriptDir = dirname(fileURLToPath(import.meta.url));

// ===== Internal helpers =====

function* filesIn(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      yield* filesIn(fullPath);
    } else if (entry.isFile()) {
      yield fullPath;
    }
  }
}

function purgeFilesInDir(
  dir: string,
  suffixes: string[],
  shouldDelete?: (name: string) => boolean,
): void {
  if (!existsSync(dir)) return;

  for (const filePath of filesIn(dir)) {
    const name = basename(filePath);

    if (suffixes.some((s) => name.endsWith(s)) && (shouldDelete ? shouldDelete(name) : true)) {
      unlinkSync(filePath);
    }
  }
}

// --- go.work helpers ---

// Collects entries from both `use ./path` and `use ( ... )` forms, deduplicating via Set.
function parseGoWorkEntries(content: string): string[] {
  const entries = new Set<string>();

  for (const m of content.matchAll(/^use\s+(\.\/\S+)/gm)) {
    entries.add(m[1]);
  }

  for (const m of content.matchAll(/^use\s*\(([\s\S]*?)\)/gm)) {
    for (const line of m[1].split('\n')) {
      const t = line.trim();
      if (t.startsWith('./')) entries.add(t);
    }
  }

  return [...entries];
}

// Strips ALL use directives (both forms) and writes a single normalised block.
function serializeGoWork(content: string, entries: string[]): string {
  const cleaned = content
    .replace(/^use\s*\([\s\S]*?\)\n?/gm, '')
    .replace(/^use\s+\.\/\S+.*\n?/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();

  if (entries.length === 0) return `${cleaned}\n`;
  return `${cleaned}\n\nuse (\n${entries.map((e) => `\t${e}`).join('\n')}\n)\n`;
}

// --- pyproject.toml helpers ---

interface PyUvData {
  members: string[];
  sources: Record<string, unknown>;
}

interface PyUvWorkspaceData extends PyUvData {
  parsed: Record<string, unknown>;
}

function getPyUvWorkspaceData(parsed: Record<string, unknown>): PyUvData | null {
  const uv = (parsed.tool as Record<string, unknown> | undefined)?.uv as
    | Record<string, unknown>
    | undefined;

  if (!uv) return null;

  const workspace = uv.workspace as Record<string, unknown> | undefined;
  if (!workspace) return null;

  if (!Array.isArray(workspace.members)) workspace.members = [];
  const members = workspace.members as string[];

  if (typeof uv.sources !== 'object' || uv.sources === null) uv.sources = {};

  const sources = uv.sources as Record<string, unknown>;

  return { members, sources };
}

function readPyUvWorkspace(root: string): PyUvWorkspaceData | null {
  const content = readFileSync(join(root, 'pyproject.toml'), 'utf-8');
  const parsed = load(content) as Record<string, unknown>;
  const data = getPyUvWorkspaceData(parsed);

  if (!data) {
    console.log('No [tool.uv.workspace] section found in pyproject.toml, skipping.');
    return null;
  }

  return { parsed, ...data };
}

function writePyProjectToml(root: string, parsed: Record<string, unknown>): void {
  writeFileSync(join(root, 'pyproject.toml'), dumpToml(parsed));
}

function readPyProjectName(projectAbsPath: string): string | null {
  const tomlPath = join(projectAbsPath, 'pyproject.toml');

  if (!existsSync(tomlPath)) return null;

  try {
    const parsed = load(readFileSync(tomlPath, 'utf-8')) as Record<string, unknown>;
    return (
      ((parsed.project as Record<string, unknown> | undefined)?.name as string | undefined) ?? null
    );
  } catch {
    return null;
  }
}

// --- pnpm-workspace.yaml helpers ---

interface PnpmWorkspaceData {
  doc: ReturnType<typeof parseDocument>;
  packages: YAMLSeq;
}

function readPnpmWorkspaceData(root: string): PnpmWorkspaceData | null {
  const content = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf-8');
  const doc = parseDocument(content);
  const packages = doc.get('packages');

  if (!(packages instanceof YAMLSeq)) {
    console.log('No packages array found in pnpm-workspace.yaml, skipping.');
    return null;
  }

  return { doc, packages };
}

function addPnpmPackageEntry(
  doc: ReturnType<typeof parseDocument>,
  packages: YAMLSeq,
  packagePath: string,
): void {
  const entry = doc.createNode(packagePath);
  entry.type = 'QUOTE_SINGLE';
  packages.add(entry);
}

// --- project discovery ---

function discoverProjects(
  root: string,
  scanDirs: string[],
  directPaths: string[],
  marker: string,
): string[] {
  const found: string[] = [];

  for (const scanDir of scanDirs) {
    const scanAbsPath = join(root, scanDir);

    if (!existsSync(scanAbsPath)) continue;

    for (const entry of readdirSync(scanAbsPath, { withFileTypes: true })) {
      if (entry.isDirectory() && existsSync(join(scanAbsPath, entry.name, marker))) {
        found.push(join(scanDir, entry.name));
      }
    }
  }

  for (const directPath of directPaths) {
    if (existsSync(join(root, directPath)) && existsSync(join(root, directPath, marker))) {
      found.push(directPath);
    }
  }

  return found;
}

// ===== Proto operations =====

export function codegenProto(protoDir: string): boolean {
  console.log(`Entering '${protoDir}' folder...`);

  if (!existsSync(protoDir)) {
    console.error(`'${protoDir}' folder does not exist.`);
    return false;
  }

  console.log('Generating protobuf code...');
  execSync('buf dep update', { cwd: protoDir, stdio: 'inherit' });
  execSync('buf generate', { cwd: protoDir, stdio: 'inherit' });

  console.log('Running tidy and build for bufgen/go...');
  const goDir = join(protoDir, 'go');
  execSync('go mod tidy', { cwd: goDir, stdio: 'inherit' });
  execSync('go build -v ./...', { cwd: goDir, stdio: 'inherit' });

  console.log('Running uv-sync for bufgen/py...');
  const pyDir = join(protoDir, 'py');
  execSync('uv sync --active --all-groups --inexact', {
    cwd: pyDir,
    stdio: 'inherit',
  });

  console.log('Running install, build for bufgen/ts...');
  const tsDir = join(protoDir, 'ts');
  execSync('pnpm install', {
    cwd: tsDir,
    stdio: 'inherit',
  });
  execSync('pnpm build', {
    cwd: tsDir,
    stdio: 'inherit',
  });

  return true;
}

export function codepurgeProto(protoDir: string): boolean {
  console.log(`Entering '${protoDir}' folder...`);
  if (!existsSync(protoDir)) {
    console.error(`'${protoDir}' folder does not exist.`);
    return false;
  }

  const prefixes = new Set(
    readdirSync(protoDir)
      .filter((f) => f.endsWith('.proto'))
      .map((f) => f.replace(/\.proto$/, '')),
  );

  for (const output of GENERATED_OUTPUTS) {
    purgeFilesInDir(
      join(protoDir, output),
      GENERATED_SUFFIXES,
      (name) => ![...prefixes].some((p) => name.startsWith(p)),
    );
  }

  for (const output of SCHEMA_OUTPUTS) {
    purgeFilesInDir(join(protoDir, output), SCHEMA_SUFFIXES);
  }

  return true;
}

// ===== Generator tree-based operations =====

export function updateGoWork(tree: Tree, projectRoot: string) {
  const goWorkPath = 'go.work';
  const newEntry = `./${projectRoot}`;

  if (!tree.exists(goWorkPath)) {
    tree.write(goWorkPath, `go 1.27.0\n\nuse (\n\t${newEntry}\n)\n`);
    return;
  }

  const content = tree.read(goWorkPath, 'utf-8');
  if (!content) return;

  const entries = parseGoWorkEntries(content);
  if (entries.includes(newEntry)) return;

  tree.write(goWorkPath, serializeGoWork(content, [...entries, newEntry]));
}

export function updateRootPyProjectToml(tree: Tree, projectRoot: string, projectName: string) {
  const tomlPath = 'pyproject.toml';

  if (!tree.exists(tomlPath)) {
    const skelPath = join(_scriptDir, 'skel', 'pyproject.toml');

    if (existsSync(skelPath)) {
      tree.write(tomlPath, readFileSync(skelPath, 'utf-8'));
    } else {
      throw new Error(`Skeleton pyproject.toml not found at ${skelPath}`);
    }
  }

  const content = tree.read(tomlPath, 'utf-8');
  if (!content) return;

  const parsed = load(content) as Record<string, unknown>;

  if (tree.exists('package.json')) {
    const pkgContent = tree.read('package.json', 'utf-8');

    if (pkgContent) {
      const pkgName = (JSON.parse(pkgContent).name as string | undefined)
        ?.replace('@', '')
        .replace('/', '-');
      const pkgDescription = JSON.parse(pkgContent).description as string | undefined;
      const project = parsed.project as Record<string, unknown> | undefined;

      if (project) {
        if (pkgName) project.name = pkgName;
        if (pkgDescription) project.description = pkgDescription;
      }
    }
  }

  const data = getPyUvWorkspaceData(parsed);
  if (!data) {
    tree.write(tomlPath, dumpToml(parsed));
    console.warn(
      `'[tool.uv.workspace]' not found in ${tomlPath}. You need to manage workspace manually.`,
    );
    return;
  }

  const { members, sources } = data;
  if (!members.includes(projectRoot)) members.push(projectRoot);
  if (!(projectName in sources)) sources[projectName] = { workspace: true };

  tree.write(tomlPath, dumpToml(parsed));
}

export function updatePnpmWorkspace(tree: Tree, projectRoot: string) {
  const workspacePath = 'pnpm-workspace.yaml';
  if (!tree.exists(workspacePath)) return;

  const content = tree.read(workspacePath, 'utf-8');
  if (!content) return;

  const doc = parseDocument(content);
  const packages = doc.get('packages');
  if (!(packages instanceof YAMLSeq)) return;

  if (packages.items.some((item) => item.value === projectRoot)) return;
  addPnpmPackageEntry(doc, packages, projectRoot);

  tree.write(workspacePath, doc.toString());
}

// ===== Go helpers =====

const GO_KEYWORDS = new Set([
  'break',
  'case',
  'chan',
  'const',
  'continue',
  'default',
  'defer',
  'else',
  'fallthrough',
  'for',
  'func',
  'go',
  'goto',
  'if',
  'import',
  'interface',
  'map',
  'package',
  'range',
  'return',
  'select',
  'struct',
  'switch',
  'type',
  'var',
]);

/**
 * A valid Go package identifier from a project file name. A name that already is one is
 * kept as is (as earlier versions wrote it); otherwise it is lowercased with everything but
 * letters and digits removed (`core-lib` -> `corelib`), prefixed when it starts with a digit.
 * Go keywords and `main` get a `pkg` suffix.
 */
export function goPackageName(name: string): string {
  let id = name;

  if (!/^[a-z_][a-z0-9_]*$/.test(id)) {
    id = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!id) throw new Error(`Cannot derive a Go package name from '${name}'.`);
    if (/^[0-9]/.test(id)) id = `pkg${id}`;
  }

  // A Go keyword (e.g. `type`) is not a valid package name, and a library cannot be
  // package `main`.
  return GO_KEYWORDS.has(id) || id === 'main' ? `${id}pkg` : id;
}

/** A summary as one doc-comment sentence, ending in `.` unless it already ends in `.!?`. */
export function goDocSummary(summary: string): string {
  const sentence = summary.replace(/\s+/g, ' ').trim();
  return !sentence || /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

// ===== Python project targets =====

/**
 * Nx targets for a uv workspace member. All projects share the workspace root venv, so
 * `build` syncs with `--inexact`: it installs and updates this project's dependencies but
 * never uninstalls packages it does not know about, which an exact sync would do to the
 * dependencies of sibling projects (and does, when `run-many` builds them in parallel).
 * `uv run` is inexact by default.
 */
export function pythonProjectTargets(projectRoot: string): Record<string, TargetConfiguration> {
  const command = (cmd: string): TargetConfiguration => ({
    executor: 'nx:run-commands',
    options: { command: cmd, cwd: projectRoot },
  });

  return {
    build: command('uv sync --active --all-groups --inexact'),
    lint: command('uv run --active ruff check .'),
    typecheck: command('uv run --active ty check'),
    test: command('uv run --active --group test pytest'),
  };
}

// ===== License helpers =====

export const DEFAULT_LICENSE = 'MIT';

/** Throws unless `prefix` can start a Go module path (e.g. `github.com/acme/platform`). */
export function assertGoModulePrefix(prefix: string): string {
  if (!/^[a-z0-9][a-z0-9.-]*(\/[A-Za-z0-9._~-]+)*$/.test(prefix)) {
    throw new Error(
      `'${prefix}' is not a Go module path prefix (for example github.com/acme/platform).`,
    );
  }
  return prefix;
}

const _require = createRequire(import.meta.url);
const byLowerCase = (ids: string[]) => new Map(ids.map((id) => [id.toLowerCase(), id]));
// Deprecated identifiers (e.g. `GPL-2.0`) are still valid SPDX and accepted by npm and PEP 639.
const SPDX_LICENSES = byLowerCase([
  ...(_require('spdx-license-ids/index.json') as string[]),
  ...(_require('spdx-license-ids/deprecated.json') as string[]),
]);
const SPDX_EXCEPTIONS = byLowerCase(_require('spdx-exceptions/index.json') as string[]);
const LICENSE_REF = /^(DocumentRef-[A-Za-z0-9.-]+:)?LicenseRef-[A-Za-z0-9.-]+$/;

function canonicalSpdxLicense(token: string): string | null {
  if (LICENSE_REF.test(token)) return token;

  const plus = token.endsWith('+');
  const id = SPDX_LICENSES.get((plus ? token.slice(0, -1) : token).toLowerCase());
  return id ? `${id}${plus ? '+' : ''}` : null;
}

/**
 * The canonical form of an SPDX license expression (`mit or apache-2.0` -> `MIT OR
 * Apache-2.0`), or null when it is not one: every license must be on the SPDX license list
 * (or a `LicenseRef-`), so `UNLICENSED`, `Proprietary` or free text are rejected.
 */
export function canonicalSpdxExpression(expression: string): string | null {
  const tokens = expression
    .replace(/([()])/g, ' $1 ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  let depth = 0;
  let expectOperand = true;
  let afterWith = false;

  for (const token of tokens) {
    if (expectOperand) {
      if (token === '(' && !afterWith) {
        depth++;
        out.push(token);
        continue;
      }

      const id = afterWith ? SPDX_EXCEPTIONS.get(token.toLowerCase()) : canonicalSpdxLicense(token);
      if (!id) return null;

      out.push(id);
      expectOperand = false;
      afterWith = false;
    } else if (token === ')') {
      if (depth === 0) return null;
      depth--;
      out.push(token);
    } else {
      const operator = token.toUpperCase();
      if (!['AND', 'OR', 'WITH'].includes(operator)) return null;
      // WITH only follows a single license: not `(...) WITH`, not `X WITH Y WITH Z`.
      if (operator === 'WITH' && (out.at(-1) === ')' || out.at(-2) === 'WITH')) return null;

      out.push(operator);
      expectOperand = true;
      afterWith = operator === 'WITH';
    }
  }

  if (expectOperand || depth !== 0) return null;
  return out.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')');
}

/**
 * The license to write into a `package.json`: the canonical SPDX expression when it is one
 * (`mit` -> `MIT`), otherwise the text as given (npm accepts e.g. `UNLICENSED` or
 * `SEE LICENSE IN <file>`).
 */
export function packageJsonLicense(license: string): string {
  return canonicalSpdxExpression(license) ?? license.trim();
}

export function isSpdxExpression(license: string): boolean {
  return canonicalSpdxExpression(license) !== null;
}

function sameLicense(a: string, b: string): boolean {
  const canonical = (license: string) =>
    (canonicalSpdxExpression(license) ?? license.trim()).toLowerCase();
  return canonical(a) === canonical(b);
}

/**
 * Copies the monorepo root `LICENSE` file into the project, so that manifests referring
 * to `LICENSE` (npm `files`, Python `license-files`) ship it. The root LICENSE is taken to
 * hold the license of the root `package.json`; it is not copied for a project with another
 * license, whose LICENSE text would then contradict its metadata. Returns whether the
 * project has a LICENSE file afterwards.
 */
export function copyRootLicense(tree: Tree, projectRoot: string, license: string): boolean {
  const target = `${projectRoot}/LICENSE`;
  if (tree.exists(target)) return true;

  const content = tree.read('LICENSE');
  if (!content) return false;

  const rootLicense = tree.exists('package.json')
    ? (JSON.parse(tree.read('package.json', 'utf-8') ?? '{}').license as unknown)
    : undefined;

  if (typeof rootLicense === 'string' && !sameLicense(rootLicense, license)) {
    logger.warn(
      `Not copying the root LICENSE (${rootLicense}) into ${projectRoot}, whose license is ` +
        `${license}: add a LICENSE file for ${license} there.`,
    );
    return false;
  }

  tree.write(target, content);
  return true;
}

/**
 * The PEP 639 license lines for a pyproject.toml `[project]` table, each ending in a newline:
 * `license` only for an SPDX expression (build backends reject anything else), in its
 * canonical form, and `license-files` only when the project has a LICENSE file.
 */
export function pyProjectLicenseLines(license: string, hasLicenseFile: boolean): string {
  const lines: string[] = [];
  const expression = canonicalSpdxExpression(license);

  if (expression) lines.push(`license = "${expression}"`);
  else
    logger.warn(
      `'${license}' is not an SPDX expression, so pyproject.toml gets no license field ` +
        '(Python build tools reject other text); use LicenseRef-<name> for a custom license.',
    );
  if (hasLicenseFile) lines.push('license-files = ["LICENSE"]');

  return lines.map((line) => `${line}\n`).join('');
}

// ===== TOML output =====

/** Splits the items of a TOML inline array body at top-level commas. */
function tomlArrayItems(body: string): string[] | null {
  const items: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;

  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (quote) {
      if (char === '\\' && quote === '"') i++;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '[' || char === '{') depth++;
    else if (char === ']' || char === '}') depth--;
    else if (char === ',' && depth === 0) {
      items.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }

  if (quote || depth !== 0) return null;
  const last = body.slice(start).trim();
  if (last) items.push(last);
  return items;
}

/**
 * Serialises TOML like js-toml, but writes an array that would not fit on one line
 * (88 characters, as ruff formats) with one item per line and a trailing comma, the way
 * pyproject.toml files are usually written. A file written in this layout stays unchanged
 * apart from the workspace entries; comments, inline tables and dotted keys are not
 * preserved (js-toml parses them away).
 */
export function dumpToml(data: Record<string, unknown>): string {
  return jsTomlDump(data)
    .split('\n')
    .map((line) => {
      const match = /^(\s*)([^=\s][^=]*?) = \[(.*)\]$/.exec(line);
      if (!match || line.length <= 88) return line;

      const [, indent, key, body] = match;
      const items = tomlArrayItems(body);
      if (!items || items.length === 0) return line;

      return [
        `${indent}${key} = [`,
        ...items.map((item) => `${indent}    ${item},`),
        `${indent}]`,
      ].join('\n');
    })
    .join('\n');
}

// ===== Template text helpers =====

/**
 * Escapers for user text (author name and email, summary) in generated files. Nx renders
 * templates with EJS, whose `<%= %>` HTML-escapes (`O'Brien` -> `O&#39;Brien`), so templates
 * print user text with `<%- %>` through the escaper for the file's syntax.
 */
/**
 * User text as one line: every run of whitespace and control characters becomes one space.
 * Names, emails and summaries are single-line metadata (Python's Summary must be), and with
 * no control characters left, each escaper below only has quotes, backslashes and `$` to
 * handle.
 */
function oneLine(text: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are the target.
  return text.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
}

export const textHelpers = {
  /** Contents of a double-quoted JSON or TOML basic string. */
  quoted: (text: string): string => JSON.stringify(oneLine(text)).slice(1, -1),
  /** Contents of a double-quoted TypeSpec string, where `${` starts an interpolation. */
  typespec: (text: string): string =>
    JSON.stringify(oneLine(text)).slice(1, -1).replace(/\$\{/g, '\\${'),
  /** A single-quoted shell word inside a Makefile recipe (`$` doubled for make). */
  shell: (text: string): string =>
    `'${oneLine(text).replace(/'/g, `'\\''`)}'`.replace(/\$/g, '$$$$'),
  /** Contents of a Python triple-quoted docstring. */
  docstring: (text: string): string => oneLine(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"'),
  /** One line of Markdown or comment text (not Markdown-escaped). */
  line: oneLine,
};

// ===== Workspace purge operations =====

export function purgeGoWork(root: string): boolean {
  const goWorkPath = join(root, 'go.work');
  if (!existsSync(goWorkPath)) {
    console.log('go.work not found, skipping.');
    return true;
  }

  const content = readFileSync(goWorkPath, 'utf-8');
  const entries = parseGoWorkEntries(content);
  const presentEntries = entries.filter((e) => existsSync(join(root, e.replace(/^\.\//, ''))));

  const normalized = serializeGoWork(content, presentEntries);
  if (normalized === content) {
    console.log('All go.work entries are valid, no cleanup needed.');
    return true;
  }

  writeFileSync(goWorkPath, normalized);
  const removedCount = entries.length - presentEntries.length;
  if (removedCount > 0) {
    console.log(`Removed ${removedCount} stale entries from go.work.`);
  } else {
    console.log('Normalised go.work use directives.');
  }
  return true;
}

export function purgePyProjectToml(root: string): boolean {
  if (!existsSync(join(root, 'pyproject.toml'))) {
    console.log('pyproject.toml not found, skipping.');
    return true;
  }

  const data = readPyUvWorkspace(root);
  if (!data) return true;

  const { parsed, members, sources } = data;
  const presentMembers = members.filter((m) => existsSync(join(root, m)));
  const removedCount = members.length - presentMembers.length;

  if (removedCount === 0) {
    console.log('All pyproject.toml workspace members are valid, no cleanup needed.');
    return true;
  }

  members.splice(0, members.length, ...presentMembers);

  const presentNames = new Set(
    presentMembers
      .map((m) => readPyProjectName(join(root, m)))
      .filter((n): n is string => n !== null),
  );

  for (const [key, value] of Object.entries(sources)) {
    if (
      typeof value === 'object' &&
      value !== null &&
      (value as Record<string, unknown>).workspace === true &&
      !presentNames.has(key)
    ) {
      delete sources[key];
    }
  }

  writePyProjectToml(root, parsed);
  console.log(`Removed ${removedCount} stale entries from pyproject.toml.`);
  return true;
}

export function purgePnpmWorkspace(root: string): boolean {
  if (!existsSync(join(root, 'pnpm-workspace.yaml'))) {
    console.log('pnpm-workspace.yaml not found, skipping.');
    return true;
  }

  const data = readPnpmWorkspaceData(root);
  if (!data) return true;

  const { doc, packages } = data;
  const originalCount = packages.items.length;

  packages.items = packages.items.filter((item) => {
    const pkgPath = (item as { value: string }).value;
    if (/[*?{[]/.test(pkgPath)) return true;
    return existsSync(join(root, pkgPath));
  });

  const removedCount = originalCount - packages.items.length;
  if (removedCount === 0) {
    console.log('All pnpm-workspace.yaml packages are valid, no cleanup needed.');
    return true;
  }

  writeFileSync(join(root, 'pnpm-workspace.yaml'), doc.toString());
  console.log(`Removed ${removedCount} stale entries from pnpm-workspace.yaml.`);
  return true;
}

// ===== Workspace sync operations =====

export function syncGoWork(root: string): boolean {
  const goWorkPath = join(root, 'go.work');
  if (!existsSync(goWorkPath)) {
    console.log('go.work not found, skipping.');
    return true;
  }

  const content = readFileSync(goWorkPath, 'utf-8');
  const currentEntries = parseGoWorkEntries(content);
  const currentPaths = new Set(currentEntries.map((e) => e.replace(/^\.\//, '')));

  const discovered = discoverProjects(root, GO_SCAN_DIRS, GO_DIRECT_PROJECTS, 'go.mod');
  const missing = discovered.filter((p) => !currentPaths.has(p));

  const allEntries = [...currentEntries, ...missing.map((p) => `./${p}`)];
  const normalized = serializeGoWork(content, allEntries);

  if (normalized === content) {
    console.log('go.work is up to date, no sync needed.');
    return true;
  }

  writeFileSync(goWorkPath, normalized);
  if (missing.length > 0) {
    console.log(`Added ${missing.length} new entries to go.work.`);
  } else {
    console.log('Normalised go.work use directives.');
  }
  return true;
}

export function syncPyProjectToml(root: string): boolean {
  if (!existsSync(join(root, 'pyproject.toml'))) {
    console.log('pyproject.toml not found, skipping.');
    return true;
  }

  const data = readPyUvWorkspace(root);
  if (!data) return true;

  const { parsed, members, sources } = data;
  const currentSet = new Set(members);

  const discovered = discoverProjects(root, PY_SCAN_DIRS, PY_DIRECT_PROJECTS, 'pyproject.toml');
  let addedCount = 0;

  for (const projectPath of discovered) {
    if (currentSet.has(projectPath)) continue;
    members.push(projectPath);
    currentSet.add(projectPath);
    addedCount++;

    const projectName = readPyProjectName(join(root, projectPath));

    if (projectName && !(projectName in sources)) {
      sources[projectName] = { workspace: true };
    }
  }

  if (addedCount === 0) {
    console.log('pyproject.toml workspace is up to date, no sync needed.');
    return true;
  }

  writePyProjectToml(root, parsed);
  console.log(`Added ${addedCount} new entries to pyproject.toml.`);

  return true;
}

export function syncPnpmWorkspace(root: string): boolean {
  if (!existsSync(join(root, 'pnpm-workspace.yaml'))) {
    console.log('pnpm-workspace.yaml not found, skipping.');
    return true;
  }

  const data = readPnpmWorkspaceData(root);
  if (!data) return true;

  const { doc, packages } = data;
  const currentSet = new Set(packages.items.map((item) => (item as { value: string }).value));

  const discovered = discoverProjects(root, TS_SCAN_DIRS, TS_DIRECT_PROJECTS, 'package.json');
  let addedCount = 0;

  for (const projectPath of discovered) {
    if (currentSet.has(projectPath)) continue;
    addPnpmPackageEntry(doc, packages, projectPath);
    addedCount++;
  }

  if (addedCount === 0) {
    console.log('pnpm-workspace.yaml is up to date, no sync needed.');
    return true;
  }

  writeFileSync(join(root, 'pnpm-workspace.yaml'), doc.toString());
  console.log(`Added ${addedCount} new entries to pnpm-workspace.yaml.`);

  return true;
}

// --- bufgen ---

export type CommandRunner = (command: string, cwd: string) => void;

const runCommand: CommandRunner = (command, cwd) => {
  execSync(command, { cwd, stdio: 'inherit' });
};

// Folders under bufgen/ that hold generated code or packages, not .proto sources.
const BUFGEN_NON_SOURCE_DIRS = new Set([
  ...GENERATED_OUTPUTS,
  ...SCHEMA_OUTPUTS,
  'node_modules',
  '.venv',
]);

function hasProtoFiles(dir: string, top = true): boolean {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (top && BUFGEN_NON_SOURCE_DIRS.has(entry.name)) continue;
      if (entry.name.startsWith('.')) continue;
      if (hasProtoFiles(join(dir, entry.name), false)) return true;
    } else if (entry.isFile() && entry.name.endsWith('.proto')) {
      return true;
    }
  }

  return false;
}

function hasGeneratedGoCode(goDir: string): boolean {
  if (!existsSync(goDir)) return false;

  for (const filePath of filesIn(goDir)) {
    if (filePath.endsWith('.pb.go')) return true;
  }

  return false;
}

/**
 * Prepares the bufgen code generation, so that the install and build steps that follow
 * find the generated bindings. When bufgen has .proto sources, it resolves the buf
 * dependencies into `buf.lock` if that is missing (an existing lock is kept, so dependency
 * versions stay pinned), generates the Go, Python and TypeScript code, and tidies
 * `bufgen/go`. Skipped without `bufgen/buf.yaml` or .proto sources.
 *
 * Generation needs buf, the plugins of `bufgen/buf.gen.yaml` and network access to the
 * Buf Schema Registry. When it fails, earlier generated code is kept and the sync goes on
 * (returns true); without earlier generated code, it returns false.
 */
export function syncBufgen(root: string, run: CommandRunner = runCommand): boolean {
  const bufgenDir = join(root, 'bufgen');
  const lockPath = join(bufgenDir, 'buf.lock');

  if (!existsSync(join(bufgenDir, 'buf.yaml'))) {
    console.log('bufgen/buf.yaml not found, skipping bufgen code generation.');
    return true;
  }

  if (!hasProtoFiles(bufgenDir)) {
    console.log('No .proto files found under bufgen, skipping bufgen code generation.');
    return true;
  }

  const goDir = join(bufgenDir, 'go');
  const hadLock = existsSync(lockPath);
  const hadGeneratedCode = hasGeneratedGoCode(goDir);

  let resolvingLock = false;

  try {
    if (!hadLock) {
      console.log('bufgen/buf.lock not found, resolving buf dependencies...');
      resolvingLock = true;
      run('buf dep update', bufgenDir);
      resolvingLock = false;
    }

    console.log('Generating bufgen code...');
    run('buf generate', bufgenDir);

    if (existsSync(join(goDir, 'go.mod'))) {
      run('go mod tidy', goDir);
    }

    return true;
  } catch {
    // A failed `buf dep update` can leave an incomplete lock, which later runs would keep.
    if (resolvingLock && existsSync(lockPath)) unlinkSync(lockPath);

    const help =
      'It needs buf (the @bufbuild/buf dev dependency), the plugins in bufgen/buf.gen.yaml ' +
      '(such as protoc-gen-openapi on PATH) and network access to buf.build. Fix that, ' +
      'then rerun workspace-sync or the bufgen codegen target.';

    if (hadGeneratedCode) {
      console.warn(`bufgen code generation failed; keeping the existing generated code. ${help}`);
      return true;
    }

    console.error(`bufgen code generation failed and there is no generated code. ${help}`);
    return false;
  }
}

export function syncRoot(root: string): boolean {
  // A bufgen failure does not stop the steps below: they still install and build the
  // other projects, and the sync reports the failure at the end.
  const bufgenOk = syncBufgen(root);

  try {
    if (existsSync(join(root, 'go.work'))) {
      execSync('go work sync', { cwd: root, stdio: 'inherit' });
    }

    if (existsSync(join(root, 'pnpm-workspace.yaml'))) {
      execSync('pnpm clean && pnpm install', { cwd: root, stdio: 'inherit' });
    }

    if (existsSync(join(root, 'pyproject.toml'))) {
      execSync('uv sync --refresh --all-groups --all-packages', {
        cwd: root,
        stdio: 'inherit',
      });
    }

    execSync(' pnpm nx run-many -t build', { cwd: root, stdio: 'inherit' });

    return bufgenOk;
  } catch {
    return false;
  }
}
