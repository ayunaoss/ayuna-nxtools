import type { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { load } from 'js-toml';

import { initBufgenGenerator } from './bufgen/bufgen.js';
import { goAppGenerator } from './go-app/go-app.js';
import { goLibGenerator } from './go-lib/go-lib.js';
import { pyAppGenerator } from './py-app/py-app.js';
import { pyLibGenerator } from './py-lib/py-lib.js';
import { tsAppGenerator } from './ts-app/ts-app.js';
import { tsLibGenerator } from './ts-lib/ts-lib.js';
import { initTypegenGenerator } from './typegen/typegen.js';

// Quotes, backslash, `$`, an interpolation, `#`, `%`, `&`, `<`, non-ASCII and a newline.
const hostile = `O'Brien & "Co" \\ $HOME \${x} #1 100% <b> Ünïcode\nsecond line`;
// What every generated file must hold: the same text on one line.
const expected = hostile.replace(/\n/, ' ');
const author = { authorName: hostile, authorEmail: 'a@example.com' };
const common = { repoNamespace: 'acme', name: 'demo', summary: hostile, ...author };
const goCommon = {
  repoNamespace: 'acme',
  name: 'demo',
  summary: hostile,
  modulePrefix: 'github.com/acme/platform',
};

/** Every generated file under `root` with one of the extensions. */
function files(tree: Tree, root: string, extensions: string[]): string[] {
  const found: string[] = [];
  const visit = (dir: string) => {
    for (const child of tree.children(dir)) {
      const path = `${dir}/${child}`;
      if (tree.isFile(path)) {
        if (extensions.some((extension) => path.endsWith(extension))) found.push(path);
      } else {
        visit(path);
      }
    }
  };
  visit(root);
  return found;
}

const generators: [string, (tree: Tree) => Promise<unknown>, string][] = [
  ['ts-lib', (tree) => tsLibGenerator(tree, common), 'libs/ts/acme-demo'],
  ['ts-app', (tree) => tsAppGenerator(tree, common), 'apps/ts/acme-demo'],
  ['py-lib', (tree) => pyLibGenerator(tree, common), 'libs/py/acme-demo'],
  ['py-app', (tree) => pyAppGenerator(tree, common), 'apps/py/acme-demo'],
  ['go-lib', (tree) => goLibGenerator(tree, goCommon), 'libs/go/demo'],
  ['go-app', (tree) => goAppGenerator(tree, goCommon), 'apps/go/demo'],
  [
    'bufgen',
    (tree) => initBufgenGenerator(tree, { repoNamespace: 'acme', license: 'MIT', ...author }),
    'bufgen',
  ],
  [
    'typegen',
    (tree) => initTypegenGenerator(tree, { repoNamespace: 'acme', ...author }),
    'typegen',
  ],
];

describe.each(generators)('%s writes user text verbatim and parseable', (_, generate, root) => {
  let tree: Tree;

  beforeEach(async () => {
    tree = createTreeWithEmptyWorkspace();
    await generate(tree);
  });

  it('never HTML-escapes', () => {
    for (const path of files(tree, root, [
      '.json',
      '.toml',
      '.md',
      '.go',
      '.py',
      '.tsp',
      'Makefile',
    ])) {
      expect([path, tree.read(path, 'utf-8')]).not.toEqual([
        path,
        expect.stringMatching(/&(amp|quot|#\d+|lt|gt);/),
      ]);
    }
  });

  it('writes valid JSON and TOML holding the text on one line', () => {
    for (const path of files(tree, root, ['package.json'])) {
      const pkg = JSON.parse(tree.read(path, 'utf-8') ?? '');
      if (pkg.author) expect(pkg.author.name).toBe(expected);
      if (path.startsWith('libs/') || path.startsWith('apps/'))
        expect(pkg.description).toBe(expected);
    }
    for (const path of files(tree, root, ['pyproject.toml'])) {
      const project = (load(tree.read(path, 'utf-8') ?? '') as { project: Record<string, unknown> })
        .project;
      expect(project.authors).toEqual([{ name: expected, email: 'a@example.com' }]);
      if (!path.startsWith('bufgen')) expect(project.description).toBe(expected);
    }
  });
});
